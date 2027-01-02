// The smaller finds of the daily check of 2 January 2027 (1106 to 1137 in its list).
import { test, crowdTest, expect, asGuest, newAccount, post, tap, square, PASSWORD } from './helpers.mjs';
import { pgnLetters } from '../src/pgn-letters.js';

const get = async (page, url) => (await page.request.get(url)).json();
// A friend game that both have joined, the page's player with White.
async function friendGame(page, friend) {
  await newAccount(page); await newAccount(friend); const { id } = await post(page, '/api/online', { color: 'white', minutes: 10, increment: 0, variant: 'standard' });
  await post(friend, `/api/online/${id}/join`); return id;
}
const code = async (page, url, data) => (await page.request.post(url, { data })).status();

test.describe('when the server is in trouble', () => {
  test.use({ expectedProblems: [/^500 for /] });
  test('a friend game tries for a while, and says so when a move or Resign doesn’t get through', async ({ page, friend }) => {
    test.setTimeout(90000);
    const id = await friendGame(page, friend); let tries = 0, down = true;
    await page.route(`**/api/online/${id}/move`, r => { tries++; return down ? r.fulfill({ status: 500, json: { error: 'x' } }) : r.continue(); });
    await page.goto('/play/' + id); await square(page, 'e2').waitFor();
    await tap(page, 'e2', 'e4'); await page.waitForTimeout(1200);
    expect(tries, 'not six times at once').toBeLessThan(4); await expect(square(page, 'e4').locator('.pc'), 'the move waits on the board').toHaveCount(1);
    down = false; await expect.poll(async () => (await get(friend, '/api/online/' + id)).moves.length, { timeout: 20000 }).toBe(1);

    await post(friend, `/api/online/${id}/move`, { uci: 'e7e5', ver: (await get(friend, '/api/online/' + id)).ver });
    await expect(page.locator('#status-text')).toHaveText('Your move'); down = true;
    await tap(page, 'g1', 'f3'); await expect(page.locator('#status-text')).toHaveText(/your move wasn’t played/, { timeout: 30000 });
    await page.waitForTimeout(1500); await expect(page.locator('#status-text')).toHaveText(/your move wasn’t played/);
    await expect(square(page, 'g1').locator('.pc')).toHaveCount(1);
  });
});

test('Bughouse: bots lose no time while the device sleeps', async ({ page }) => {
  await newAccount(page); await page.goto('/bughouse'); await page.waitForFunction(() => window.__bug && window.__bug.engine.ready, null, { timeout: 60000 });
  const over = await page.evaluate(async () => {
    const $ = i => document.getElementById(i); $('b-time').value = '3'; $('b-color').value = 'white'; $('b-pace').value = 'slow'; window.__bug.newGame(); const G = window.__bug.G;
    window.__bug.play(0, { from: 12, to: 28 }); // now only bots are to move, or White on the other board
    const real = Date.now.bind(Date); Date.now = () => real() + 200000; await new Promise(r => setTimeout(r, 800)); return G.over;
  });
  expect(over).toBeNull();
});

test('a puzzle duel doesn’t start again as a guest when the login has run out', async ({ page, context }) => {
  const name = await newAccount(page), { id } = await post(page, '/api/duels', { level: 'easy' });
  await page.goto('/duel/' + id); await page.locator('#b-start').click(); await page.locator('#b-giveup').click(); await page.locator('#b-giveup').click(); await page.locator('#b-next').waitFor();
  await context.clearCookies(); await page.locator('#b-next').click();
  await expect(page.locator('#msg')).toContainText('You are logged out'); await expect(page.locator('#msg a')).toHaveAttribute('href', `/login?login=1&next=/duel/${id}`);
  await page.request.post('/api/login', { data: { username: name, password: PASSWORD } }); await page.locator('#b-next').click();
  await expect(page.locator('h1')).toHaveText('Puzzle 2 of 5');
});

test('unanswered questions are kept without phone numbers and mail addresses, also in words', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  for (const q of ['zz my number is 987 654 3210 chess', 'zz write me at asha dot rao at gmail dot com about chess', 'zz why is the bishop so long']) await post(page, '/api/ask-coach/unanswered', { q });
  expect((await get(page, '/api/admin/coach-questions')).questions.map(q => q.q).filter(q => q.startsWith('zz'))).toEqual(['zz why is the bishop so long']);
});

test('the coach warns before a won game is drawn by repetition', async ({ page }) => {
  await newAccount(page); await page.goto('/board'); await page.waitForFunction(() => window.__chessApp && window.__chessApp.engineReady, null, { timeout: 60000 });
  await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); await page.click('#coach-btn');
  await page.selectOption('#color', 'white'); await page.fill('#start-fen', '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1'); await page.click('#new-game'); await page.waitForTimeout(800);
  // Both kings and the queen go there and back; the bot's answers are given to it.
  await page.evaluate(async () => {
    const A = window.__chessApp, moves = ['h2h3', 'g8h8', 'd1d2', 'h8g8', 'd2d1', 'g8h8', 'd1d2', 'h8g8'];
    for (const m of moves) { const n = A.state.moves.length; A.applyMove(m); while (A.state.moves.length === n) await new Promise(r => setTimeout(r, 5)); }
  });
  await expect(page.locator('#status')).toContainText('Your move'); await tap(page, 'd2', 'd1'); await expect(page.locator('#coach')).toContainText('the same position comes for the third time', { timeout: 30000 });
});

test('the review says that the game was drawn by repetition', async ({ page }) => {
  test.setTimeout(240000); await newAccount(page);
  for (const [fen, moves, ply, says] of [
    ['r5k1/5ppp/8/8/8/8/5PPP/R2Q2K1 w - - 0 1', '1. h3 Rb8 2. Qd2 Ra8 3. Qd1 Rb8 4. Qd2 Ra8 5. Qd1 Rb8 6. Qd2 Ra8 7. Qd1', 13, 'The same position comes for the third time here'],
    ['r4rk1/5ppp/8/8/8/8/3Q1PPP/R4RK1 w - - 0 1', '1. Rab1 Rab8 2. Ra1 Ra8 3. Rab1 Rab8 4. Ra1 Ra8', 7, 'bring the same position for the third time']]) {
    await page.goto('/board'); await page.evaluate(([fen, moves]) => localStorage.setItem('rook-replay-import-pgn', `[White "Me"]\n[Black "You"]\n[Result "1/2-1/2"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n${moves} 1/2-1/2`), [fen, moves]);
    await page.goto('/board?import=review'); await page.waitForFunction(() => /good,/.test(document.getElementById('flash').textContent), null, { timeout: 100000 });
    await page.evaluate(i => window.__chessApp.reviewGo(i), ply); await page.getByText('Why was this move bad?').click();
    await expect(page.locator('#rv-explain')).toContainText(says);
  }
});

test('moves on the analysis board come along when a visitor logs in', async ({ page }) => {
  const name = await newAccount(page); await page.goto('/analysis'); await page.waitForFunction(() => window.__an);
  await page.evaluate(() => { for (const u of ['d2d4', 'd7d5']) window.__an.play(u); });
  await page.request.post('/api/logout'); await page.goto('/login'); await page.evaluate(() => window.cbPlayer && window.cbPlayer(null)); await page.evaluate(() => { localStorage.removeItem('cb-owner'); sessionStorage.clear(); });
  await page.goto('/analysis'); await page.waitForFunction(() => window.__an); await page.evaluate(() => { document.getElementById('b-reset').click(); for (const u of ['e2e4', 'c7c5', 'g1f3']) window.__an.play(u); });
  await page.goto('/login?login=1&next=/analysis'); await page.fill('#l-user', name); await page.fill('#l-pass', PASSWORD); await page.click('#f-login .go');
  await page.waitForURL(u => u.pathname === '/analysis'); await page.waitForFunction(() => window.__an);
  expect(await page.evaluate(() => window.__an.A.moves.join(' '))).toBe('e2e4 c7c5 g1f3');
});

test('a game with a clock isn’t thrown away for a PGN without asking', async ({ page }) => {
  await newAccount(page); await page.goto('/board'); await page.waitForFunction(() => window.__chessApp && window.__chessApp.engineReady, null, { timeout: 60000 });
  await page.evaluate(() => window.__chessApp.startGame('standard', 518, 'white', { mode: 'engine', tc: '10+0' })); await tap(page, 'e2', 'e4');
  await page.waitForFunction(() => window.__chessApp.state.moves.length === 2, null, { timeout: 30000 });
  const open = async yes => { page.once('dialog', d => (yes ? d.accept() : d.dismiss())); await page.evaluate(() => window.__chessApp.loadPgnText('1. d4 d5 2. c4 e6 *')); return page.evaluate(() => window.__chessApp.state.mode); };
  expect(await open(false)).toBe('engine'); expect(await open(true)).toBe('explore');
});

test('Puzzle maker: a double tap on Delete only asks', async ({ page }) => {
  await newAccount(page); await post(page, '/api/player-puzzles', { title: 'Mate', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', moves: ['a1a8'], goal: 'mate' });
  await page.goto('/puzzle-maker'); const b = page.locator('#mine [data-del]'); await b.scrollIntoViewIfNeeded(); const at = await b.boundingBox();
  await page.mouse.dblclick(at.x + 10, at.y + 10, { delay: 20 }); await expect(b).toHaveText('Really delete?');
  await page.waitForTimeout(600); await b.click(); await expect(page.locator('#mine')).toBeHidden();
});

test('the passport says that it is loading, and the keyboard keeps its place', async ({ page }) => {
  await newAccount(page); await page.route('**/api/passport', async r => { await new Promise(ok => setTimeout(ok, 1500)); await r.continue(); });
  await page.goto('/passport'); await expect(page.locator('#state')).toHaveText('Looking for your stamps…');
  const stamp = page.locator('#white button').nth(3); await stamp.focus(); await expect(page.locator('#state')).toContainText('stamps'); await expect(page.locator('#state b')).toBeVisible(); await expect(stamp).toBeFocused();
});

test('Rivals: no red line is left beside a challenge that went through after all', async ({ page, friend }) => {
  const me = await newAccount(page), them = await newAccount(friend);
  await post(page, '/api/friends', { action: 'add', name: them }); await post(friend, '/api/friends', { action: 'accept', name: me });
  await page.goto('/rivals?u=' + them); await page.route('**/api/friends/challenge', async r => { await r.fetch(); await r.abort(); });
  await page.locator('#play button').first().click(); await expect(page.locator('#play')).toContainText(/waiting|Waiting|cancel|Cancel|Take/); await expect(page.locator('#msg')).toHaveText('');
});

test('pages don’t glide for somebody who asked for less movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await asGuest(page);
  await page.addInitScript(() => { window.asked = []; const real = window.scrollTo; window.scrollTo = (...a) => { window.asked.push(a[0] && a[0].behavior); return real.apply(window, a); }; });
  await page.goto('/lessons'); await page.locator('#lesson-list .lesson').first().click();
  expect(await page.evaluate(() => window.asked)).toContain('auto'); expect(await page.evaluate(() => window.asked)).not.toContain('smooth');
});

test('a PGN with Dutch letters is read right', () => {
  expect(pgnLetters('1. e4 e5 2. Pf3 Pc6 3. Lb5 a6 4. O-O Pf6 5. Te1 Dd7')).toBe('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. O-O Nf6 5. Re1 Qd7');
  expect(pgnLetters('1. e4 e5 2. Sf3 Sc6 3. Lb5 a6')).toBe('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6');
  expect(pgnLetters('1. Pe4 Pe5 2. Nf3 Nc6 3. Bb5'), 'pawns written out').toBe('1. Pe4 Pe5 2. Nf3 Nc6 3. Bb5');
});

test('Atomic with "Confirm every move" shows what explodes', async ({ page }) => {
  await newAccount(page); await page.goto('/board'); await page.waitForFunction(() => window.__chessApp && window.__chessApp.engineReady, null, { timeout: 60000 });
  await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); await page.check('#confirm-moves');
  await page.evaluate(() => window.__chessApp.setPosition('rnbqkbnr/ppp1pppp/8/3p4/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 1', 'white', 'atomic'));
  await tap(page, 'c3', 'd5'); await expect(page.locator('.cfm-yes')).toBeVisible(); await expect(square(page, 'd5').locator('.pc')).toHaveCount(0); await expect(square(page, 'e4').locator('.pc'), 'pawns beside it stay').toHaveCount(1);
});

test('the chess clock counts White’s first move', async ({ page }) => {
  await page.goto('/clock'); for (const s of [1, 0, 1, 0]) { await page.locator('#side-' + s).click(); await page.waitForTimeout(60); }
  await expect(page.locator('#meta-1')).toContainText('moves: 2'); await expect(page.locator('#meta-0')).toContainText('moves: 2');
});

crowdTest('a team battle keeps its score when both players of a game are deleted', async ({ page, crowd }) => {
  await newAccount(page, { admin: true }); const [a, b, c, d] = await crowd(4), by = Object.fromEntries([a, b, c, d].map(p => [p.name, p]));
  const room = async (p, name) => { const { id } = await post(p, '/api/rooms', { name, expires: Date.now() + 7 * 864e5 }); return { id, code: (await get(p, '/api/rooms/' + id)).code }; };
  const ra = await room(a, 'Alpha'), rb = await room(c, 'Beta'); await post(b, '/api/rooms/join', { code: ra.code }); await post(d, '/api/rooms/join', { code: rb.code });
  const t = (await post(a, `/api/rooms/${ra.id}/battle`, { minutes: 5, games: 2, days: 1 })).battle.id, url = '/api/tournaments/' + t;
  await post(c, url + '/accept', { room: rb.id }); for (const p of [a, b, c, d]) await post(p, url + '/join'); await post(a, url + '/ready'); const { games } = await post(c, url + '/ready');
  for (const g of games) { const loser = [by[g.white], by[g.black]].find(p => p !== b && p !== a); await post(loser, `/api/online/${g.id}/resign`); }
  const score = async () => (await get(c, url)).teams.map(x => x.score), before = await score(); expect(before[0]).toBeGreaterThan(0);
  for (const p of [b, d]) expect((await page.request.delete('/api/admin/users/' + (await get(p, '/api/me')).user.id)).ok()).toBe(true);
  expect(await score()).toEqual(before);
});

crowdTest('a banned player’s open link no longer works', async ({ page, crowd, context }) => {
  await newAccount(page, { admin: true }); const [a, b] = await crowd(2), { id } = await post(a, '/api/online', { color: 'white', minutes: 5 });
  expect((await b.request.get('/api/online/' + id)).status()).toBe(200);
  expect((await page.request.fetch('/api/admin/users/' + (await get(a, '/api/me')).user.id, { method: 'POST', data: { disabled: true } })).ok()).toBe(true);
  expect((await b.request.get('/api/online/' + id)).status()).toBe(409); expect(await code(b, `/api/online/${id}/join`, {})).toBe(409);
});

crowdTest('reports sent all at once don’t pass the daily limit', async ({ page, crowd }) => {
  await newAccount(page); const all = await crowd(9);
  const sent = await Promise.all(all.map(p => code(page, '/api/player-reports', { name: p.name, reason: 'other' }))); expect(sent.filter(s => s === 200)).toHaveLength(5);
});

test.describe('Blitz Echo', () => {
  const ready = async page => { await newAccount(page, { admin: true }); await page.goto('/coach/ask'); await page.locator('#q-form').waitFor(); };
  const ask = async (page, q) => { await page.fill('#q', q); await page.keyboard.press('Enter'); await page.waitForTimeout(300); await expect(page.locator('.it:not([hidden]) .wait')).toHaveCount(0, { timeout: 30000 }); return page.evaluate(() => ['q-no', 'answer', 'l-answer'].map(i => document.getElementById(i)).filter(b => !b.hidden).map(b => b.innerText).join(' ')); };
  test('questions about the site, in other languages, and odd words get a fitting answer', async ({ page }) => {
    await ready(page);
    expect(await ask(page, 'how do I delete my account')).toContain('contact page'); await expect(page.locator('#q'), 'the next question can be typed').toBeFocused();
    expect(await ask(page, 'I forgot my password')).toContain('Settings'); expect(await ask(page, 'is pro free')).toContain('Pro page');
    expect(await ask(page, 'Was ist eine Gabel im Schach?')).toContain('only understand English');
    expect(await ask(page, 'how do I get better at chess')).not.toContain('Not enough games');
    await ask(page, 'constructor'); await ask(page, 'how do I play constructor');
    expect(await ask(page, 'What is a fork?')).toContain('two');
    expect(await ask(page, 'What is the best reply to White’s move e4?')).not.toContain('look again” for White');
  });
  test('the chat is still there after Back, but nothing serious', async ({ page }) => {
    await ready(page); await ask(page, 'I want to die'); await ask(page, 'What is a fork?'); await ask(page, 'What is a pin?');
    await page.goto('/board'); await page.goBack(); await page.locator('#q-form').waitFor();
    await expect(page.locator('#log .me')).toHaveText(['What is a fork?', 'What is a pin?']);
  });
  test('says that the login ran out instead of blaming the internet', async ({ page, context }) => {
    await ready(page); await context.clearCookies(); expect(await ask(page, 'When did Fischer play Spassky?')).toContain('logged out');
  });
  test('a move after other moves needs no counting', async ({ page }) => {
    await ready(page); const asked = []; page.on('request', r => { if (r.url().includes('/ask-coach/search')) asked.push(new URL(r.url()).search); });
    expect(await ask(page, 'How often is d4 played after e4 e5?')).toContain('of the time'); expect(asked.filter(s => s.includes('move='))).toEqual([]);
  });
});
