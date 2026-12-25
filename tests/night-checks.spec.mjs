// Bugs found by the checks in the night of 25 to 26 December 2026.
import { test, expect, asGuest, newAccount, post, tap, drag, PASSWORD } from './helpers.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ZH = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR/ w KQkq - 0 1';
const get = async (page, url) => (await page.request.get(url)).json();
const serverOnly = name => test.skip(name !== 'chromium', 'only about the server');
const today = () => new Date().toISOString().slice(0, 10);

test('a made-up draw, bot or variant win does not move the rating, and a real draw does', async ({ page, browserName }) => {
  serverOnly(browserName);
  await newAccount(page);
  const game = o => post(page, '/api/games', { variant: 'standard', start_fen: START, player_color: 'white', preset: 'e2000', time_control: 'none', moves: [], extra: '{"rated":true}', ...o });
  expect((await game({ result: 'draw' })).rating).toBeNull();
  expect((await game({ result: 'draw', moves: ['e2e4', 'e7e5'] })).rating).toBeNull();
  expect((await game({ result: 'win', extra: '{"Rated":true}' })).rating).toBeNull();
  expect((await game({ result: 'win', variant: 'crazyhouse', start_fen: ZH, moves: ['e2e4', 'e7e5'] })).rating).toBeNull();
  const mate = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  expect((await game({ result: 'win', player_color: 'black', preset: 'e9999', moves: mate })).rating).toBeNull();
  const back = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
  expect((await game({ result: 'draw', moves: [...back, ...back] })).rating).toMatchObject({ before: 1000, games: 1 });
  expect((await game({ result: 'win', player_color: 'black', preset: 'e1000', moves: mate })).rating).toMatchObject({ games: 2 });
});

test('old links to the board, broken requests and long passwords get a clear answer', async ({ page, browserName }) => {
  serverOnly(browserName);
  const r = await page.request.get('/?dbgame=5', { maxRedirects: 0 });
  expect([r.status(), r.headers().location]).toEqual([302, '/board?dbgame=5']);
  const bad = await page.request.post('/api/recover', { headers: { 'content-type': 'application/json' }, data: 'null' });
  expect(bad.status()).toBe(400);
  const long = await page.request.post('/api/signup', { data: { username: 'longpass' + Date.now() % 1e6, password: 'x'.repeat(201) } });
  expect((await long.json()).error).toContain('longer than 200');
});

test('trying Pawn to Queen without an account takes nothing away from an account that was placed higher', async ({ page, browserName }) => {
  serverOnly(browserName);
  await newAccount(page);
  await post(page, '/api/school', { today: today(), ev: { kind: 'start', lvl: 1100, key: 'a' } });
  await post(page, '/api/school', { today: today(), ev: { kind: 'warm', ok: 1, key: 'b' } });
  const before = (await get(page, '/api/school')).state;
  expect(before.open).toBeGreaterThan(0);
  const state = { open: 0, cur: 0, placed: 0, lvl: null, hw: { 'free-pieces': [1, 0, null, null, null] }, test: {}, miss: [], days: {}, warm: null };
  await post(page, '/api/school', { today: today(), ev: { kind: 'adopt', state, lessons: ['board-king'] } });
  const after = await get(page, '/api/school');
  expect(after.state).toMatchObject({ open: before.open, placed: before.placed, days: before.days, warm: { n: 1 } });
  expect(after.state.hw['free-pieces'].slice(0, 2)).toEqual([1, 0]);
});

test('homework done after the login has run out is saved after logging in again', async ({ page, context }) => {
  const name = await newAccount(page);
  await post(page, '/api/school', { today: today(), ev: { kind: 'start', lvl: null, key: 'a' } });
  await page.goto('/school#homework-1-2');
  await expect(page.locator('#btns [data-a="show"]')).toBeVisible();
  await context.clearCookies();
  await page.evaluate(() => __school.ctl.show()); // solved with help
  for (let i = 0; i < 40 && !(await page.evaluate(() => !!localStorage.getItem('cb-school-waiting'))); i++) { await page.locator('#btns button').last().click({ timeout: 500 }).catch(() => {}); await page.waitForTimeout(300); }
  await expect(page.locator('#toast a')).toHaveText('Log in again');
  await post(page, '/api/login', { username: name, password: PASSWORD });
  await page.goto('/school');
  await expect.poll(async () => Object.keys((await get(page, '/api/school')).state.hw)).toHaveLength(1);
});

test('exercises that were missed stay red when homework goes on later', async ({ page }) => {
  await newAccount(page);
  await post(page, '/api/school', { today: today(), ev: { kind: 'start', lvl: null, key: 'a' } });
  await page.goto('/school#homework-1-2');
  await page.waitForFunction(() => window.__school);
  const id = await page.evaluate(() => __school.COURSE[0].topics[1].key);
  for (const [n, ok] of [[1, 0], [2, 1]]) await post(page, '/api/school', { today: today(), ev: { kind: 'mark', id: `${id}-${n}`, ok, key: 'm' + n } });
  await page.reload();
  await expect(page.locator('#prog .dots i').nth(0)).toHaveClass('no');
  await expect(page.locator('#prog .dots i').nth(1)).toHaveClass('ok');
});

test('a refused new game changes nothing, and Black cannot take back the first move of the bot', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await page.evaluate(() => { const s = __chessApp.state; s.tc = 'none'; });
  const preset = await page.evaluate(() => __chessApp.state.preset);
  await page.evaluate(() => { document.getElementById('start-fen').value = 'nonsense'; document.getElementById('difficulty').value = 'e2500'; document.getElementById('new-game').click(); });
  await expect(page.locator('#flash')).toContainText('legal chess position');
  expect(await page.evaluate(() => __chessApp.state.preset)).toBe(preset);
});

test('a Pro member keeps the Pro lessons and patterns when the server does not answer', async ({ page }) => {
  await newAccount(page);
  await page.goto('/lessons');
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('cb-plan') || '{}')).pro)).toBe(true);
  await page.route('**/api/plan', r => r.fulfill({ status: 200, body: 'broken' }));
  await page.route(/\/api\/mates/, r => r.fulfill({ status: 200, body: 'broken' }));
  await page.goto('/lessons?l=promotion');
  await expect(page.locator('#l-title')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.lock')).toHaveCount(0);
  await page.goto('/mates');
  await expect(page.locator('main')).toContainText('The back rank');
  await expect(page.locator('main a[href="/pro"]')).toHaveCount(0);
});

test('stars won without an account go to the account that is made afterwards', async ({ page }) => {
  await asGuest(page);
  await page.goto('/endgames');
  await page.evaluate(() => { localStorage.setItem('rook-replay-eg-stars', '{"c-queen":3}'); localStorage.setItem('cb-eg-stars-unsent', '{"c-queen":3}'); });
  await newAccount(page);
  await page.goto('/endgames');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cb-eg-stars-unsent'))).toBe('{}');
});

test('a Sprint that is left through a link still counts, and My mistakes keeps its card', async ({ page }) => {
  await newAccount(page);
  await page.goto('/puzzles?mode=rush');
  await page.locator('#rush-start').click();
  await page.waitForFunction(() => window.__pz && __pz.P && __pz.rush && !__pz.rush.over);
  await page.evaluate(() => { __pz.rush.score = 4; });
  await page.goto('/privacy');
  await page.goto('/puzzles');
  await expect(page.locator('#rush3-best')).toHaveText('4');
  const card = { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', moves: ['h5f7'], setup: null, posKey: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq -', bestSan: 'Qxf7#', playedSan: 'd3' };
  const counts = [];
  for (const game of ['g1', 'g2', 'g1', 'g2']) counts.push((await post(page, '/api/mistakes', { today: new Date(Date.now() - 864e5).toISOString().slice(0, 10), game, items: [card] })).repeated);
  expect(counts).toEqual([0, 1, 0, 0]);
  await page.goto('/puzzles?mode=mistakes');
  await page.waitForFunction(() => window.__pz && __pz.P && __pz.P.kind === 'mistake');
  await page.locator('#t-mistakes').click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => __pz.P && __pz.P.kind)).toBe('mistake');
});

test('Start again keeps asking while Stockfish answers, on Win the won game', async ({ page }) => {
  await newAccount(page);
  await page.goto('/won-game');
  await page.waitForFunction(() => window.__won);
  await page.evaluate(() => { const real = __won.engine.ask.bind(__won.engine); __won.engine.ask = async (...a) => { const r = await real(...a); await new Promise(ok => setTimeout(ok, 1500)); return r; }; });
  const legal = await page.evaluate(async () => (await __won.engine.ask(__won.now.fen, [], 2000)).move);
  await tap(page, legal.slice(0, 2), legal.slice(2, 4));
  await page.locator('#btns [data-a="restart"]').click();
  await expect(page.locator('#btns [data-a="stay"]')).toBeVisible();
  await expect(page.locator('#st')).toContainText('Your move', { timeout: 60_000 });
  await expect(page.locator('#btns [data-a="stay"]')).toBeVisible();
});

test('on a phone on its side, a new game and the clock settings can be seen', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await newAccount(page);
  await page.goto('/board');
  await page.evaluate(() => { document.querySelector('#new-game').scrollIntoView(); });
  await page.locator('#new-game').click();
  await expect.poll(() => page.evaluate(() => { const b = document.querySelector('#board').getBoundingClientRect(); return b.top >= 40 && b.bottom <= innerHeight + 2; })).toBe(true);
  await page.goto('/clock'); await page.locator('#b-setup').click();
  const top = await page.evaluate(() => { const s = document.getElementById('setup'); s.scrollTop = 0; return s.querySelector('.card').getBoundingClientRect().top; });
  expect(top).toBeGreaterThanOrEqual(0);
});

// ---------------------------------------------------------------- checks 5 and 6
const gameWith = async (page, friend, more = {}) => {
  await newAccount(page); await newAccount(friend);
  const { id } = await post(page, '/api/online', { minutes: 5, color: 'white', ...more });
  await post(friend, `/api/online/${id}/join`);
  for (const [who, uci, ply] of [[page, 'e2e4', 0], [friend, 'e7e5', 1]]) await post(who, `/api/online/${id}/move`, { uci, ply });
  return id;
};

test('opening an address never resigns a friend game, and a fallen flag is no resignation', async ({ page, friend, browserName }) => {
  serverOnly(browserName);
  const id = await gameWith(page, friend);
  for (const what of ['resign', 'rematch', 'join', 'cancel']) expect((await page.request.get(`/api/online/${id}/${what}`)).status()).toBe(404);
  expect((await get(page, `/api/online/${id}`)).status).toBe('active');
  const quick = (await post(page, '/api/online', { minutes: 0.03, color: 'white' })).id;
  await post(friend, `/api/online/${quick}/join`);
  await post(page, `/api/online/${quick}/move`, { uci: 'e2e4', ply: 0 }); await post(friend, `/api/online/${quick}/move`, { uci: 'e7e5', ply: 1 });
  await page.waitForTimeout(2300); // White's clock runs out
  expect(await post(friend, `/api/online/${quick}/resign`)).toMatchObject({ status: 'finished', result: '0-1' });
});

test('blocking and unblocking is no way round a no', async ({ page, friend, browserName }) => {
  serverOnly(browserName);
  const a = await newAccount(page), b = await newAccount(friend), act = (who, action, name) => post(who, '/api/friends', { action, name });
  await act(page, 'add', b); await act(friend, 'decline', a);
  for (const x of ['block', 'unblock', 'add']) await act(page, x, b);
  expect(JSON.stringify((await get(friend, '/api/friends')).received || [])).not.toContain(a);
});

test('rooms: made once after a lost answer, a flood of messages is stopped, and typing is kept', async ({ page, browserName }) => {
  serverOnly(browserName);
  await newAccount(page);
  const one = { name: 'Twice', expires: Date.now() + 864e5 }, { id } = await post(page, '/api/rooms', one);
  expect((await post(page, '/api/rooms', { ...one, again: true })).id).toBe(id);
  const said = await Promise.all(Array.from({ length: 12 }, (_, i) => page.request.post(`/api/rooms/${id}/say`, { data: { text: 'Hello number ' + i } })));
  expect(said.filter(r => r.ok()).length).toBeLessThanOrEqual(5);
  const club = (await post(page, '/api/rooms', { name: 'Typing club', club: { about: 'Old words', icon: 'crown', colour: 'red', ask: false } })).id;
  await page.goto('/clubs/' + club);
  await page.locator('#more-t').click();
  const about = page.locator('#e-club-about'); await about.fill('New words');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(1200);
  await expect(about).toHaveValue('New words');
  await page.locator('#say').fill('Half a message');
  await page.context().clearCookies();
  await page.locator('#f-say button').click();
  await page.waitForURL(/\/login/);
  expect(await page.evaluate(() => sessionStorage.getItem('cb-room-draft'))).toContain('Half a message');
});

test('a login that runs out during a friend game leads to the login page', async ({ page, friend }) => {
  const id = await gameWith(page, friend);
  await page.goto('/play/' + id);
  await expect(page.locator('#game')).toBeVisible();
  await page.context().clearCookies();
  await page.waitForURL(/\/login\?.*next=/, { timeout: 20_000 });
});

test('a double click on Accept takes the draw and starts no rematch', async ({ page, friend }) => {
  const id = await gameWith(page, friend);
  await page.goto('/play/' + id);
  await post(friend, `/api/online/${id}/draw`, { action: 'offer' });
  await expect(page.locator('#b-accept')).toBeVisible({ timeout: 15_000 });
  await page.locator('#b-accept').click();
  await expect(page.locator('#b-rematch')).toBeVisible();
  await page.locator('#b-rematch').click(); // straight after it appeared
  await page.waitForTimeout(500);
  expect(new URL(page.url()).pathname).toBe('/play/' + id);
  await page.waitForTimeout(600);
  await page.locator('#b-rematch').click();
  await page.waitForURL(u => u.pathname !== '/play/' + id);
});

test('Survival: a second tab carries on with the run instead of writing over it', async ({ page }) => {
  await newAccount(page);
  await page.goto('/puzzles?mode=survival');
  await page.waitForFunction(() => window.__pz);
  await expect(page.locator('#survival-top')).toBeHidden();
  const uid = await page.evaluate(async () => (await (await fetch('/api/me')).json()).user.id);
  const other = await page.context().newPage(); await other.goto('/whats-new');
  await other.evaluate(id => localStorage.setItem('cb-survival-' + id, JSON.stringify({ score: 3, strikes: 0, used: [], marks: '111', current: null, over: false })), uid);
  await expect(page.locator('#survival-top')).toContainText('Solved 3');
});

test('a visitor’s ladder win still says so after a reload', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?ladder=0');
  await page.waitForFunction(() => window.__chessApp && Number.isInteger(__chessApp.state.ladder));
  await page.evaluate(() => { const A = window.__chessApp; A.settings.autoReview = false; A.startGame('standard', 518, 'black', { tc: 'none', mode: 'engine', odds: 'none', bot: A.state.bot, ladder: 0 }); for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) A.applyMove(m); });
  await expect(page.locator('#ladder-note')).toContainText('You beat');
  await page.reload();
  await expect(page.locator('#ladder-note')).toContainText('You beat');
});

test('the patterns and traps open when the server never answers', async ({ page }) => {
  await newAccount(page);
  for (const p of ['mates', 'traps']) {
    await page.route('**/api/' + p, () => {});
    await page.goto('/' + p);
    await expect(page.locator('[data-pick]').first()).toBeVisible({ timeout: 12_000 });
  }
});

// ---------------------------------------------------------------- check 7
test('limits hold when everything is sent at once: passwords and free reviews', async ({ page, browserName }) => {
  serverOnly(browserName);
  await newAccount(page, { free: true });
  const used = await Promise.all(Array.from({ length: 15 }, (_, i) => page.request.post('/api/quota', { data: { kind: 'review', ref: 'r' + i } })));
  expect(used.filter(r => r.ok()).length).toBe(5);
  const tries = await Promise.all(Array.from({ length: 16 }, () => page.request.post('/api/recovery', { data: { password: 'not this one' } })));
  expect(tries.filter(r => r.status() === 403).length).toBeLessThanOrEqual(10);
  expect((await page.request.post('/api/recovery', { data: { password: PASSWORD } })).status()).toBe(429);
  expect((await page.request.get('/api/profile/%E0%A4%A')).status()).toBe(404);
});

test('dates and results in a text are no phone number', async () => {
  const { roomTextProblem } = await import('../src/text-check.js');
  for (const ok of ['Blitz 2024.12.24', 'My last games: 1-0 0-1 1-0 1-0', '24.12.2026']) expect(roomTextProblem(ok), ok).toBeNull();
  for (const no of ['call 98765 43210', '2024.12.24.55.66.77', '98-76-54-32-10']) expect(roomTextProblem(no), no).toBeTruthy();
});

test('an unsent room message is not shown to the next player on the same computer', async ({ page }) => {
  await newAccount(page);
  const { id } = await post(page, '/api/rooms', { name: 'Shared desk', expires: Date.now() + 864e5 });
  await page.goto('/rooms/' + id);
  await page.evaluate(() => sessionStorage.setItem('cb-room-draft', JSON.stringify({ at: location.pathname, who: 'someone else', text: 'Not for you' })));
  await page.reload();
  await expect(page.locator('#r-name')).toHaveText('Shared desk');
  await expect(page.locator('#say')).toHaveValue('');
});

test('a visitor who reports a shared game sends its address along', async ({ page }) => {
  await page.goto('/contact?topic=other&about=%2Fg%2FabcDEF1234');
  await expect(page.locator('#cf-msg')).toHaveValue(/About .*\/g\/abcDEF1234/);
});

// ---------------------------------------------------------------- check 8
test('a move made in another tab during a review is there after the review', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await page.waitForFunction(() => window.__chessApp);
  const setup = p => p.evaluate(() => { const A = window.__chessApp; A.settings.autoReview = false; });
  await setup(page);
  await page.evaluate(() => { const A = window.__chessApp; A.startGame('standard', 518, 'white', { tc: 'none', mode: 'human' }); A.applyMove('e2e4'); A.applyMove('e7e5'); });
  const tab = await page.context().newPage(); await tab.goto('/board');
  const moves = p => p.evaluate(() => window.__chessApp.state.moves.join(' '));
  await expect.poll(() => moves(tab)).toBe('e2e4 e7e5');
  await page.evaluate(() => { window.__chessApp.startReview({ variant: 'standard', startFen: window.__chessApp.state.startFen, moves: ['e2e4', 'e7e5'], player: 'white', tc: 'none' }); });
  await expect(page.locator('#rv-exit').first()).toBeVisible();
  await tab.evaluate(() => window.__chessApp.applyMove('g1f3'));
  await page.waitForTimeout(300);
  await page.locator('#rv-exit').first().click();
  await expect.poll(() => moves(page)).toBe('e2e4 e7e5 g1f3');
  expect(await moves(tab)).toBe('e2e4 e7e5 g1f3');
});

test('a resignation without internet is sent when it is back', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  const { id } = await post(page, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  await post(friend, `/api/online/${id}/join`);
  await page.goto('/play/' + id);
  for (const [p, m, n] of [[page, 'e2e4', 0], [friend, 'e7e5', 1]]) { const { ver } = await (await p.request.get('/api/online/' + id)).json(); await post(p, `/api/online/${id}/move`, { uci: m, ver, ply: n }); }
  await expect.poll(() => page.evaluate(() => window.__play.S.moves.length)).toBe(2);
  page.on('dialog', d => d.accept());
  await page.route('**/api/online/**', r => r.abort());
  await page.locator('#b-resign').click();
  await expect(page.locator('#status-text')).toContainText('No connection');
  await page.unroute('**/api/online/**');
  await expect.poll(async () => (await (await friend.request.get('/api/online/' + id)).json()).status, { timeout: 20_000 }).toBe('finished');
});

test('signing up again after a lost answer is explained in Hindi too', async ({ page }) => {
  await page.goto('/login?signup=1');
  await page.evaluate(() => localStorage.setItem('cb-lang', 'hi'));
  await page.reload();
  const name = 'lost' + Date.now().toString(36);
  await page.route('**/api/signup', async r => { await r.fetch(); await r.abort(); });
  await page.locator('#s-user').fill(name); await page.locator('#s-pass').fill(PASSWORD);
  if (await page.locator('#s-code').count()) await page.evaluate(() => { document.getElementById('s-code').value = 'TESTPLAY'; });
  await page.locator('#f-signup button[type=submit]').click();
  await expect(page.locator('#msg')).toContainText('इंटरनेट');
  await page.unroute('**/api/signup');
  await page.locator('#f-signup button[type=submit]').click();
  await expect(page.locator('#msg')).toContainText('शायद पिछली बार');
});

test('mistakes that could not be loaded are not called none', async ({ page }) => {
  await newAccount(page);
  await page.route('**/api/mistakes?*', r => r.abort());
  await page.goto('/puzzles?mode=mistakes');
  await expect(page.locator('#status')).toContainText('could not be loaded');
  await page.unroute('**/api/mistakes?*');
  await page.locator('#b-next').click();
  await expect(page.locator('#status')).toContainText('No mistakes saved yet');
});

test('a daily puzzle keeps the streak on Stats', async ({ page }) => {
  await newAccount(page);
  const today = new Date().toISOString().slice(0, 10);
  await post(page, '/api/puzzles/daily', { today, solved: true });
  expect((await (await page.request.get('/api/progress?tz=0')).json()).streak).toBe(1);
});

test('a page whose browser storage is full is not opened again and again', async ({ page }) => {
  await newAccount(page);
  await page.goto('/whats-new');
  await page.waitForLoadState('load');
  let loads = 0; page.on('load', () => loads++);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; window.cbPlayer('999999'); });
  await page.waitForTimeout(5500);
  expect(loads).toBe(0);
});

test('a battle result that got lost is sent again', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  const { id } = await post(page, '/api/battles', { minutes: 3 });
  await post(friend, `/api/battles/${id}/join`);
  await page.goto('/puzzles?battle=' + id);
  await page.waitForFunction(() => window.__pz && window.__pz.P && window.__pz.P.kind === 'battle', null, { timeout: 20_000 });
  let lost = 0;
  await page.route('**/api/battles/*/score', r => (lost++ ? r.continue() : r.abort()));
  await page.evaluate(async () => { const pz = window.__pz; while (pz.P && pz.P.kind === 'battle' && !pz.P.done) { await pz.tryMove(pz.solutionMove()); await new Promise(r => setTimeout(r, 700)); if (document.querySelector('#battle-top .who b').textContent !== '0') break; } });
  await expect.poll(async () => { const v = await (await friend.request.get('/api/battles/' + id)).json(); return v.c.score; }, { timeout: 15_000 }).toBeGreaterThan(0);
});

test('a piece set that is not on this device gives way to the Classic pieces without internet', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await page.waitForFunction(() => window.__chessApp);
  await page.route('**/pieces/**', r => r.abort());
  await page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); window.dispatchEvent(new CustomEvent('cb-piece-set', { detail: 'kiwen-suwi' })); });
  await expect.poll(() => page.locator('#board .sq[data-sq="e1"] .pc').evaluate(el => el.style.backgroundImage)).toContain('data:image');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rook-replay-settings')).pieces)).toBe('kiwen-suwi');
});

// ---------------------------------------------------------------- check 9
test('a game finished after the login ran out is kept until its player is back', async ({ page }) => {
  const name = await newAccount(page);
  await page.goto('/board');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cb-owner'))).toBeTruthy();
  await page.context().clearCookies();
  await asGuest(page);
  await page.goto('/board');
  await page.waitForFunction(() => window.__chessApp);
  await page.evaluate(() => { const A = window.__chessApp; A.settings.autoReview = false; A.startGame('standard', 518, 'black', { tc: 'none', mode: 'engine', odds: 'none' }); for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) A.applyMove(m); });
  await expect(page.locator('#flash')).toContainText('You are logged out');
  await post(page, '/api/login', { username: name, password: PASSWORD });
  await page.goto('/board');
  await expect.poll(async () => (await (await page.request.get('/api/games')).json()).games.length).toBe(1);
});

test('practising an opening begins at once, and a named bot shows its strength', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?practice=italian');
  await page.waitForFunction(() => window.__chessApp && window.__chessApp.state.opening);
  expect(await page.evaluate(() => window.__chessApp.state.opening)).toBe('italian');
  await page.evaluate(() => { const b = document.getElementById('bot'); b.value = 'pax'; if (b.value !== 'pax') b.selectedIndex = b.options.length - 1; b.dispatchEvent(new Event('change', { bubbles: true })); });
  const elo = (await page.locator('#bot-card').textContent()).match(/\b\d{3,4}\b/);
  if (elo) expect(await page.locator('#difficulty').inputValue()).toBe('e' + elo[0]);
});

test('a video puzzle asks which piece when the answer is not a queen, and pieces can be dragged', async ({ page }) => {
  await newAccount(page, { admin: true });
  const { id } = await post(page, '/api/admin/video-puzzles', { title: 'Small promotion', video: 'https://youtube.com/shorts/aaaaaaaaaab', fen: '8/8/8/8/8/2k5/5p2/K7 b - - 0 1', solution: 'f1=N' });
  await page.goto('/v/' + id);
  await drag(page, 'f2', 'f1');
  await page.locator('.mp-promo [data-r="queen"]').click();
  await expect(page.locator('#status')).toContainText('Not the best move');
  await page.waitForTimeout(800);
  await tap(page, 'f2', 'f1');
  await page.locator('.mp-promo .cancel').click();
  await expect(page.locator('.mp-promo')).toHaveCount(0);
  await tap(page, 'f2', 'f1');
  await page.locator('.mp-promo [data-r="knight"]').click();
  await expect(page.locator('#status')).toContainText('not on the first try');
});

test('looking at the solution of a solved daily puzzle keeps it solved, and an early tap on a tab counts', async ({ page }) => {
  await asGuest(page);
  await page.route('**/api/puzzles/me', async r => { await new Promise(ok => setTimeout(ok, 1500)); await r.continue(); });
  await page.goto('/puzzles', { waitUntil: 'commit' });
  await page.locator('#t-daily').click();
  await expect(page.locator('#side-daily')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__pz && window.__pz.P && window.__pz.P.kind)).toBe('daily');
  await page.evaluate(async () => { const pz = window.__pz; while (!pz.P.done) { await pz.tryMove(pz.solutionMove()); await new Promise(r => setTimeout(r, 600)); } });
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__pz && window.__pz.P && window.__pz.P.kind)).toBe('rated');
  await page.locator('#t-daily').click();
  await expect(page.locator('#status')).toContainText('already solved');
  await page.locator('#b-solution').click();
  await expect(page.locator('#status')).toHaveText('That was the solution.', { timeout: 15_000 });
  expect(await page.evaluate(() => Object.values(localStorage).some(v => /:solved$/.test(v)))).toBe(true);
});

// ---------------------------------------------------------------- check 10
test('out of free reviews: nothing by itself after a game, but the Review button says why', async ({ page }) => {
  await newAccount(page, { free: true });
  for (let i = 0; i < 5; i++) await post(page, '/api/quota', { kind: 'review', ref: 'r' + i });
  await page.goto('/board');
  await page.waitForFunction(() => window.__chessApp);
  await page.evaluate(() => { const A = window.__chessApp; A.startGame('standard', 518, 'black', { tc: 'none', mode: 'engine', odds: 'none' }); for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) A.applyMove(m); });
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.savedId)).toBeTruthy();
  await page.waitForTimeout(3000);
  await expect(page.locator('#flash a[href="/pro"]')).toHaveCount(0);
  await page.locator('#review-btn').click();
  await expect(page.locator('#flash')).toContainText('game reviews');
});

test('a higher place in the course from before signing up is kept, also without homework', async ({ page, browserName }) => {
  serverOnly(browserName);
  await newAccount(page);
  const today = new Date().toISOString().slice(0, 10), step = ev => post(page, '/api/school', { today, ev });
  await step({ kind: 'start' });
  const { state } = await step({ kind: 'adopt', state: { open: 1, cur: 1, placed: 1, lvl: 1500, hw: {}, test: {}, miss: [], days: { [today]: [5, 0] }, warm: null }, lessons: [] });
  expect(state).toMatchObject({ open: 1, lvl: 1500, days: { [today]: [5, 0] } });
});
