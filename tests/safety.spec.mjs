// What reaches other people is checked: names, results, shared games and messages. And limits that never lock out the owner.
import { crowdTest as test, expect, newAccount, post, tap, asGuest, PASSWORD } from './helpers.mjs';

const get = async (p, url) => (await p.request.get(url)).json();
const status = async (p, url, data = {}) => (await p.request.post(url, { data })).status();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'];
const game = (more = {}) => ({ variant: 'standard', start_fen: START, moves: MATE, player_color: 'white', preset: 'e1000', result: 'win', termination: 'Checkmate', extra: '{"rated":true}', ...more });
let n = 0;
const wild = () => Date.now().toString(36).slice(-5) + n++;

test('new usernames and tournament names are kind, safe and don’t sound like staff', async ({ page, friend }) => {
  const sign = (username, code = 'TESTPLAY') => friend.request.post('/api/signup', { data: { username, password: PASSWORD, code } });
  for (const bad of ['fuck' + wild(), 'Admin_' + wild(), 'checkblitz' + wild(), 'p_9876543210_' + n++]) expect((await sign(bad)).status(), bad).toBe(400);
  for (const good of ['Shital' + wild(), 'Cassandra' + wild(), 'chess2015' + wild()]) expect((await sign(good)).ok(), good).toBe(true);
  await newAccount(page);
  expect(await status(page, '/api/tournaments', { name: 'fuck you cup', minutes: 5 })).toBe(400);
  expect(await status(page, '/api/tournaments', { name: 'Sunday cup', minutes: 5 })).toBe(200);
});

test('wrong passwords slow one network down for that name only, and the right one counts for nothing', async ({ page, friend }) => {
  const name = await newAccount(page), other = await newAccount(friend);
  const login = (username, password) => status(friend, '/api/login', { username, password });
  for (let i = 0; i < 12; i++) expect(await login(name, PASSWORD), 'right').toBe(200);
  for (let i = 0; i < 10; i++) expect(await login(name, 'wrong-password')).toBe(401);
  expect(await login(name, 'wrong-password')).toBe(429);
  expect(await login(other, PASSWORD), 'another player on the same network').toBe(200);
  // The player who is logged in isn't locked by it: changes that ask for the password still work.
  expect(await status(page, '/api/recovery', { password: PASSWORD })).toBe(200);
});

test('made-up results are saved but don’t count, and real ones do', async ({ page }) => {
  await newAccount(page);
  const save = more => post(page, '/api/games', game(more));
  expect((await save()).rating.games).toBe(1);
  for (const [why, more] of Object.entries({
    'no mate': { moves: ['e2e4', 'e7e5'] }, 'moves that can’t be played': { moves: ['e2e5'] }, 'no moves': { moves: [] }, 'the other side won': { player_color: 'black' },
    'an easy start': { start_fen: '7k/8/8/8/8/8/8/RRQ1K3 w - - 0 1', moves: ['a1a8'] },
  })) { const j = await save(more); expect(j.id, why).toBeTruthy(); expect(j.rating, why).toBeNull(); }
  expect((await save({ moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3', 'd7d6'], time_control: '3+2', termination: 'Time out' })).rating.games, 'won on time').toBe(2);
  const castled = { variant: 'chess960', start_fen: 'bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w KQkq - 0 1', moves: ['g2g4', 'a7a6', 'h2h3'], result: 'loss', termination: 'Resignation' };
  expect((await save(castled)).rating.games).toBe(3);

  await post(page, '/api/puzzles/rush', { mode: '3', score: 299 });
  expect((await get(page, '/api/puzzles/me')).stats.rush3_best || 0).toBe(0);
  await post(page, '/api/lessons/done', { ids: ['fork', 'made-up-lesson'] });
  await post(page, '/api/lessons/done', { ids: ['only-made-up'] });
  expect((await get(page, '/api/lessons/done')).done).toEqual(['fork']);
});

test('a shared game shows no made-up words and no friend’s name, and can be reported and taken off', async ({ page, friend, crowd }) => {
  const [admin] = await crowd(1), maker = await newAccount(page), rival = 'Zebedee_' + wild();
  await newAccount(friend); await newAccount(admin, { admin: true });
  const { id } = await post(page, '/api/games', game({ preset: null, termination: 'you are ugly', opening: 'write to me', extra: JSON.stringify({ opponent: rival }) }));
  await page.request.put(`/api/games/${id}/name`, { data: { name: 'My $& win $1' } });
  await page.request.put(`/api/games/${id}/notes`, { data: { ply: 1, text: 'A good start' } });
  await page.request.put(`/api/games/${id}/notes`, { data: { ply: 2, text: 'you fucking idiot' } });
  const { token } = await post(page, `/api/games/${id}/share`);
  const j = (await get(friend, '/api/shared/' + token)).game;
  expect([j.opponent, j.termination, j.opening, j.notes.map(x => x.text)]).toEqual(['Friend', null, null, ['A good start']]);
  expect((await get(page, '/api/games/' + id)).game.notes, 'the player’s own notes stay').toHaveLength(2);
  const html = await (await friend.request.get('/g/' + token)).text();
  expect(html).toContain('<title>My $&amp; win $1 · ');
  for (const word of [rival, 'ugly', 'write to me']) expect(html).not.toContain(word);
  // Only the page's own kind of picture is taken.
  const pic = Buffer.alloc(2000); pic.set([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 1, 0, 1, 0]);
  const put = data => page.request.put(`/api/games/${id}/share/image`, { data, headers: { 'content-type': 'image/jpeg' } });
  expect((await put(pic)).status()).toBe(400);
  pic.set([2, 0x76, 4, 0xb0], 7);
  expect((await put(pic)).status()).toBe(200);

  await friend.goto('/g/' + token);
  await expect(friend.locator('#sub')).toContainText('Friend');
  await friend.getByRole('button', { name: 'Report this game' }).click();
  await friend.locator('#d-note').fill('Rude notes');
  await friend.getByRole('button', { name: 'Send report' }).click();
  await expect(friend.getByRole('dialog')).toContainText('Your report was sent.');
  expect(await status(friend, `/api/shared/${token}/report`, { reason: 'other' }), 'once is enough').toBe(409);
  expect(await status(page, `/api/shared/${token}/report`, { reason: 'other' }), 'not your own').toBe(400);

  await admin.goto('/admin');
  const row = admin.locator('#rep-list .msg', { hasText: maker });
  await expect(row).toContainText('About the shared game');
  admin.once('dialog', d => d.accept());
  await row.getByRole('button', { name: 'Take the shared page off the site' }).click();
  await expect(row).toContainText('it isn’t shared any more');
  expect((await friend.request.get('/api/shared/' + token)).status()).toBe(404);
  await page.request.delete(`/api/games/${id}/share`);
  expect(await status(page, `/api/games/${id}/share`), 'it can’t be shared again').toBe(403);
  const mine = (await get(page, '/api/games/' + id)).game;
  expect([mine.share, mine.moves.length], 'the player keeps the game').toEqual([null, 7]);
});

test('a visitor who reports a shared game is sent to the contact page', async ({ page, friend }) => {
  await newAccount(page);
  const { id } = await post(page, '/api/games', game()), { token } = await post(page, `/api/games/${id}/share`);
  await friend.goto('/g/' + token);
  await friend.getByRole('button', { name: 'Report this game' }).click();
  await friend.waitForURL(/\/contact\?topic=other&about=/);
});

test('pages can’t be shown inside other sites, except the daily puzzle', async ({ page }) => {
  for (const url of ['/login', '/privacy', '/api/me']) {
    const h = (await page.request.get(url)).headers();
    expect([h['x-content-type-options'], h['x-frame-options'], h['referrer-policy']], url).toEqual(['nosniff', 'SAMEORIGIN', 'strict-origin-when-cross-origin']);
  }
  const h = (await page.request.get('/embed/daily')).headers();
  expect([h['x-frame-options'], h['content-security-policy']]).toEqual([undefined, 'frame-ancestors *']);
});

test('reminders only go to browsers’ own addresses', async ({ page }) => {
  await newAccount(page);
  const keys = { p256dh: 'x', auth: 'y' };
  for (const bad of ['https://example.com/push/abcdef', 'https://fcm.googleapis.com.example.com/abcdef', 'https://fcm.googleapis.com:8443/abcdef']) expect(await status(page, '/api/push/subscribe', { endpoint: bad, keys }), bad).toBe(400);
  for (const good of ['https://fcm.googleapis.com/fcm/send/abcdef' + wild(), 'https://web.push.apple.com/abcdef' + wild()]) {
    expect(await status(page, '/api/push/subscribe', { endpoint: good, keys }), good).toBe(200);
    await post(page, '/api/push/unsubscribe', { endpoint: good });
  }
});

test('the contact form: the same message sent again is there once, and no internet is said in plain words', async ({ page }) => {
  const name = await newAccount(page, { admin: true });
  const message = 'The board is upside down ' + wild();
  const send = async () => (await (await page.request.post('/api/contact', { data: { topic: 'bug', message } })).json()).reply;
  const reply = await send();
  expect(reply.lines.join(' '), 'the automatic answer').toContain(`logged in as ${name}`);
  expect(await send(), 'the same answer again').toEqual(reply);
  const saved = (await get(page, '/api/admin/messages')).messages.filter(m => m.message === message);
  expect(saved).toHaveLength(1);
  expect(reply.ticket).toMatch(/^CB-[2-9B-DF-HJKMNP-TV-XZ]{6}$/);
  expect([saved[0].ticket, 'ip_hash' in saved[0]], 'the same number on /admin').toEqual([reply.ticket, false]);
  await page.goto('/admin');
  await expect(page.locator('#msg-list .msg', { hasText: message })).toContainText(reply.ticket);
  await page.goto('/contact');
  await page.route('**/api/contact', r => r.abort());
  await page.locator('#cf-msg').fill(message + ' again');
  await page.locator('#cf-send').click();
  await expect(page.locator('#cf-status')).toContainText('check your internet connection');
  await expect(page.locator('#cf-msg')).toHaveValue(message + ' again');
});

test('a chat message whose answer got lost is posted once', async ({ page }) => {
  await newAccount(page);
  const { id } = await post(page, '/api/rooms', { name: 'Lost answers' });
  await page.goto('/rooms/' + id);
  await expect(page.locator('#f-say')).toBeVisible();
  let first = true;
  await page.route('**/say?*', async r => { if (first) { first = false; await r.fetch(); await r.abort(); } else await r.continue(); });
  await page.route(url => /^\/api\/rooms\/[\w-]+$/.test(url.pathname), r => r.abort()); // no news meanwhile
  await page.locator('#say').fill('Hello everyone'); await page.locator('#say').press('Enter');
  await expect(page.locator('#s-msg')).toContainText('No internet connection');
  await page.locator('#say').press('Enter');
  await expect(page.locator('#say')).toHaveValue('');
  await expect(page.locator('#log .m')).toHaveCount(1);
  expect((await get(page, '/api/rooms/' + id)).messages).toHaveLength(1);
  // Saying the same on purpose still works.
  await page.locator('#say').fill('Hello everyone'); await page.locator('#say').press('Enter');
  await expect(page.locator('#log .m')).toHaveCount(2);
});

test('an open room page: a full tournament has no Join, late clocks end, and new names show', async ({ page, crowd }) => {
  await newAccount(page);
  const [ann, bob, cat] = await crowd(3), { id } = await post(page, '/api/rooms', { name: 'Busy room' }), { code } = await get(page, '/api/rooms/' + id);
  for (const p of [ann, bob, cat]) await post(p, '/api/rooms/join', { code });
  await post(ann, `/api/rooms/${id}/tournament`, { name: 'Small cup', minutes: 5, maxPlayers: 3 });
  const t = (await get(ann, '/api/rooms/' + id)).tournament.id;
  await page.goto('/rooms/' + id);
  await expect(page.locator('#r-calls')).toContainText('Join the tournament');
  const joined = (await get(ann, '/api/rooms/' + id)).tournament.joined;
  for (const p of joined ? [bob, cat] : [ann, bob, cat]) await post(p, `/api/tournaments/${t}/join`);
  await expect(page.locator('#tour')).toContainText('3 of 3 players', { timeout: 20_000 });
  await expect(page.locator('#r-calls')).toBeHidden();

  // Bob runs out of time while nobody has the game open.
  await post(ann, `/api/rooms/${id}/challenge`, { minutes: 0.05, color: 'white' });
  const g = (await get(bob, '/api/rooms/' + id)).challenges[0].id;
  await post(bob, `/api/online/${g}/join`);
  for (const [p, uci] of [[ann, 'e2e4'], [bob, 'e7e5'], [ann, 'd2d4']]) await post(p, `/api/online/${g}/move`, { uci, ver: (await get(p, '/api/online/' + g)).ver });
  await expect(page.locator('#games')).toContainText(`${ann.name} won`, { timeout: 30_000 });

  const name = 'New' + wild();
  await post(bob, '/api/username', { username: name, password: PASSWORD });
  await expect(page.locator('#players')).toContainText(name, { timeout: 30_000 });
});

test('"New messages" belongs to each account on a shared browser', async ({ page, friend }) => {
  await newAccount(friend); const one = await newAccount(page);
  await page.goto('/friends');
  const { id } = await post(page, '/api/rooms', { name: 'Shared computer' }), { code } = await get(page, '/api/rooms/' + id);
  await post(friend, '/api/rooms/join', { code }); await post(friend, `/api/rooms/${id}/say`, { text: 'Hi all' });
  await page.goto('/rooms'); await expect(page.locator('#mine')).toContainText('New messages');
  await page.goto('/rooms/' + id); await expect(page.locator('#log .m')).toHaveCount(1);
  await page.goto('/rooms'); await expect(page.locator('#mine')).toContainText('Shared computer'); await expect(page.locator('#mine')).not.toContainText('New messages');
  await page.request.post('/api/logout', { data: {} });
  await newAccount(page); await post(page, '/api/rooms/join', { code });
  await page.goto('/rooms'); await expect(page.locator('#mine'), 'not read by this player yet, though ' + one + ' has').toContainText('New messages');
});

test('what a visitor did goes to the new account straight after sign-up', async ({ page }) => {
  await asGuest(page);
  await page.goto('/login');
  await page.evaluate(() => { localStorage.setItem('cb-guest-puzzles', JSON.stringify({ rating: 1444, survival_best: 7 })); });
  await page.locator('#t-signup').click();
  await page.locator('#s-user').fill('visitor' + wild()); await page.locator('#s-pass').fill(PASSWORD);
  await page.locator('#s-code').evaluate(el => { el.value = 'TESTPLAY'; });
  await page.locator('#f-signup button[type=submit]').click();
  await expect(page.locator('#rc-show')).toBeVisible();
  await expect.poll(async () => Math.round((await get(page, '/api/puzzles/me')).stats.rating)).toBe(1444);
});

test('the weekly report: a solved mistake isn’t waiting, and a day of the streak is a day played', async ({ page }) => {
  await newAccount(page);
  const item = fen => ({ fen, posKey: fen.split(' ').slice(0, 4).join(' '), moves: ['h5f7'], cls: 'blunder', moveNo: 4, color: 'white' });
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  await post(page, '/api/mistakes', { items: [item('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'), item('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/P7/1PPP1PPP/RNB1K1NR w KQkq - 4 4')], today: day(-1) });
  const waiting = async () => ((await get(page, '/api/report')).todo.find(t => t.link === '/puzzles?mode=mistakes') || {}).text;
  expect(await waiting()).toContain('2 mistakes from your games are ready to try again today');
  await post(page, `/api/mistakes/${(await get(page, '/api/mistakes?today=' + day(0))).items[0].id}/result`, { ok: true, today: day(0) });
  expect(await waiting()).toContain('1 mistake from your games is ready to try again today');

  const [id] = (await get(page, '/data/puzzles/r1200.json'))[0];
  await post(page, '/api/puzzles/result', { id, band: 1200, ok: false });
  const r = await get(page, '/api/report');
  expect([r.streak, r.week.activeDays]).toEqual([1, 1]);
});

test('recovery codes: a stranger’s wrong tries end, and the owner can still log in', async ({ page, friend }) => {
  test.skip(test.info().project.name !== 'chrome', 'both browsers come from one network, which has ten tries an hour');
  const name = await newAccount(page), recover = () => status(friend, '/api/recover', { username: name, code: 'WRNG-WRNG-WRNG-WRNG', password: PASSWORD });
  for (let i = 0; i < 5; i++) expect(await recover()).not.toBe(429);
  expect(await recover()).toBe(429);
  expect(await status(friend, '/api/login', { username: name, password: PASSWORD })).toBe(200);
});

test('the same error from two players is one row on the admin page', async ({ page }) => {
  await newAccount(page, { admin: true });
  const message = 'Test error ' + wild();
  for (let i = 0; i < 2; i++) await post(page, '/api/errors', { path: '/test', message });
  expect((await get(page, '/api/admin/errors')).errors.filter(e => e.message === message).map(e => e.count)).toEqual([2]);
});
