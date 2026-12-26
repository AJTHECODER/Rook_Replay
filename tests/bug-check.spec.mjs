// Bugs found by the check of 25 December 2026 that fit in no other file.
import { test, expect, asGuest, newAccount, post, tap, pickSquare, PASSWORD } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const get = async (page, url) => (await page.request.get(url)).json();
const serverOnly = name => test.skip(name !== 'chromium', 'only about the server');

test('logging in on a computer where a friend is playing you as a guest leaves the game alone', async ({ page, friend, browserName }) => {
  serverOnly(browserName);
  const name = await newAccount(page), { id } = await post(page, '/api/online', { minutes: 0, increment: 0, variant: 'standard', color: 'white' });
  let ver = (await post(friend, `/api/online/${id}/join`)).ver;
  for (const [i, uci] of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'].entries()) ({ ver } = await post(i % 2 ? friend : page, `/api/online/${id}/move`, { uci, ver }));
  await post(friend, '/api/login', { username: name, password: PASSWORD });
  expect(await get(page, '/api/online/' + id)).toMatchObject({ status: 'active', moves: { length: 6 }, you: 'white', black: 'Guest' });
  await post(friend, '/api/logout'); // the friend goes on
  await post(page, `/api/online/${id}/move`, { uci: 'c2c3', ver: (await get(page, '/api/online/' + id)).ver });
  expect((await post(friend, `/api/online/${id}/move`, { uci: 'g8f6', ver: (await get(friend, '/api/online/' + id)).ver })).moves).toHaveLength(8);
});

test('two draw offers make a draw, and nobody plays a rematch against a deleted account', async ({ page, friend, browser, baseURL, browserName }) => {
  serverOnly(browserName);
  await newAccount(page); const name = await newAccount(friend);
  const { id } = await post(page, '/api/online', { minutes: 0, increment: 0, variant: 'standard', color: 'white' });
  let ver = (await post(friend, `/api/online/${id}/join`)).ver;
  ({ ver } = await post(page, `/api/online/${id}/move`, { uci: 'e2e4', ver })); await post(friend, `/api/online/${id}/move`, { uci: 'e7e5', ver });
  await post(friend, `/api/online/${id}/draw`, { action: 'offer' });
  expect(await post(page, `/api/online/${id}/draw`, { action: 'offer' })).toMatchObject({ status: 'finished', result: '1/2-1/2', termination: 'Draw agreed' });
  const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true }), admin = await context.newPage();
  await newAccount(admin, { admin: true });
  const them = (await get(admin, '/api/admin/users')).users.find(u => u.username === name);
  expect((await admin.request.delete('/api/admin/users/' + them.id)).ok()).toBe(true);
  await context.close();
  const r = await page.request.post(`/api/online/${id}/rematch`, { data: {} });
  expect([r.status(), (await r.json()).error]).toEqual([409, 'This player isn’t on CheckBlitz any more.']);
});

test('the training map done before signing up is not lost when another device opens it first', async ({ page, friend, browserName }) => {
  serverOnly(browserName);
  const name = await newAccount(page), today = new Date().toISOString().slice(0, 10), empty = { open: 0, cur: 0, placed: 0, lvl: null, hw: {}, test: {}, miss: [], days: {}, warm: null };
  await post(page, '/api/school', { today, ev: { kind: 'start', lvl: null } }); // the laptop
  await post(friend, '/api/login', { username: name, password: PASSWORD });
  await friend.goto('/privacy');
  await friend.evaluate(state => localStorage.setItem('cb-school', JSON.stringify({ state, lessons: [] })), { ...empty, hw: { 'free-pieces': [1, 1, 1, 1, 1] } });
  await friend.goto('/school');
  await expect.poll(async () => Object.keys((await get(page, '/api/school')).state.hw)).toHaveLength(1);
});

test('a Bughouse game goes on after a refresh, and after a look at another page', async ({ page }) => {
  await newAccount(page);
  await page.goto('/bughouse');
  const ready = () => page.waitForFunction(() => window.__bug.engine.ready, null, { timeout: 45_000 }); // Safari reports an engine that is left while it loads
  await ready();
  await page.locator('#b-color').selectOption('white'); await page.locator('#b-time').selectOption('5'); await page.locator('#b-pace').selectOption('fast');
  await page.locator('#b-new').click();
  for (const [a, b] of [['e2', 'e4'], ['d2', 'd3']]) {
    await expect(page.locator('#b-status')).toContainText('Your move on board A');
    for (const s of [a, b]) await page.locator(`#board-a .sq[data-sq="${s}"]`).click();
  }
  const game = () => page.evaluate(() => ({ you: __bug.G.you, a: __bug.G.boards[0].ucis, b: __bug.G.boards[1].ucis, ms: __bug.G.boards[0].clock.white }));
  await page.reload();
  const one = await game();
  expect(one.a.slice(0, 1)).toEqual(['e2e4']); expect(one.a).toContain('d2d3'); expect(one.ms).toBeLessThan(300_000);
  await ready(); await page.goto('/quests'); await page.goBack();
  const two = await game();
  await ready();
  expect(two.a.slice(0, one.a.length)).toEqual(one.a); expect(two.b.slice(0, one.b.length)).toEqual(one.b);
  await expect(page.locator('#b-status')).toContainText('Your move on board A'); // and the bots go on
  page.on('dialog', d => d.accept());
  await page.locator('#b-resign').click();
  await page.reload();
  expect((await game()).a).toHaveLength(0);
  await ready();
});

test('looking at another game from a page keeps the unfinished bot game', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await tap(page, 'e2', 'e4');
  await page.waitForFunction(() => window.__chessApp.state.moves.length === 2);
  const { gid, moves } = await page.evaluate(() => __chessApp.state);
  await page.evaluate(() => localStorage.setItem('rook-replay-import-pgn', '[White "You"]\n[Black "Stockfish"]\n\n1. d4 d5 2. c4 *'));
  await page.goto('/board?import=1');
  await expect.poll(() => page.evaluate(() => window.__chessApp && __chessApp.state.mode)).toBe('explore');
  await expect(page.locator('#other-game')).toBeVisible();
  await page.locator('#other-go').click();
  // the question can come while the board is opening again
  await expect.poll(() => page.evaluate(() => window.__chessApp && [__chessApp.state.gid, __chessApp.state.moves]).catch(() => null)).toEqual([gid, moves]);
});

test('any checkmate is the best move in a review, and a lost bishop taking a pawn is not brilliant', async ({ page }) => {
  test.setTimeout(150_000);
  await newAccount(page);
  const review = async (moves, result) => {
    const { id } = await post(page, '/api/games', { variant: 'standard', start_fen: START, moves: moves.split(' '), player_color: 'white', preset: 'e400', result, termination: result === 'win' && moves.endsWith('f7') ? 'Checkmate' : 'Resignation' });
    await page.goto('/board?review=' + id);
    await page.waitForFunction(() => window.__chessApp.review && window.__chessApp.review.done, null, { timeout: 60_000 });
    return page.evaluate(() => __chessApp.review.moves.map(m => [m.cls, m.bestSan]));
  };
  expect((await review('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7', 'win')).at(-1).join()).toMatch(/^(best|great),$/); // not "book"
  expect((await review('e2e4 a7a6 d1h5 a6a5 f1c4 a5a4 c4f7', 'win')).at(-1).join()).toMatch(/^(best|great),$/); // Qxf7 was mate too
  const trapped = await review('e2e4 e7e6 d2d3 d7d6 c1e3 b8c6 g1f3 g8e7 f1e2 e7f5 e4f5 e6f5 e1g1 c6e7 c2c3 a8b8 e3a7 b8a8 h2h3 b7b6 a7b6 c7b6 b1d2', 'win');
  expect(trapped[20][0]).not.toBe('brilliant');
});

test('a pawn is promoted with the keyboard: arrows choose the piece and the game behind stays put', async ({ page }) => {
  await page.goto('/analysis?fen=' + encodeURIComponent('8/P6k/8/8/8/8/8/K7 w - - 0 1'));
  await page.waitForFunction(() => window.__an);
  for (const s of ['a1', 'b1', 'h7', 'h6', 'a7', 'a8']) await pickSquare(page, '#board', s);
  await expect(page.locator('#promo')).toBeVisible();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await expect(page.locator('#promo')).toBeHidden();
  await expect(page.locator('#fen')).toHaveValue(/^R7\//);
});

test('a player using the keyboard stays at the board when the pressed button goes away', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzles');
  await expect(page.locator('#board .pc').first()).toBeVisible();
  const button = page.locator('#b-solution');
  await button.focus(); await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => document.activeElement !== document.body && !!document.activeElement.offsetParent)).toBe(true);
});

test('on an upright tablet the panel goes under the board', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const url of ['/puzzle-maker', '/won-game']) {
    await page.goto(url);
    const [board, panel] = await Promise.all(['.board', '.panel'].map(s => page.locator(s).first().boundingBox()));
    expect(panel.width, url).toBeGreaterThan(500);
    expect(panel.y, url).toBeGreaterThan(board.y + board.height - 1);
  }
});

test('a link that leads nowhere shows the way back', async ({ page }) => {
  await page.route('**/no-such-page', async route => { const r = await route.fetch(); await route.fulfill({ response: r, status: 200 }); expect(r.status()).toBe(404); }); // a 404 fails every test here
  await page.goto('/no-such-page');
  await page.getByRole('link', { name: 'Go to CheckBlitz' }).click();
  await expect(page).toHaveURL('/');
});

test('the lesson and the endgame ladder on small screens: a whole board, and what to do in sight', async ({ page }) => {
  await asGuest(page);
  for (const [width, height] of [[768, 1024], [390, 664]]) {
    await page.setViewportSize({ width, height });
    for (const url of ['/two-minute-lesson', '/endgames/ladder']) {
      await page.goto(url);
      await expect(page.locator('#board img').first()).toBeVisible();
      const at = `${url} at ${width}`, box = await page.locator('#board').boundingBox(), say = await page.locator('#st').boundingBox();
      expect(box.width, at).toBeGreaterThan(300); expect(box.width, at).toBeLessThanOrEqual(width);
      expect(say.y + say.height, at).toBeLessThanOrEqual(box.y + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), at).toBe(true);
    }
  }
});

test('Two players by keyboard: Resign goes on to its question, and Escape is safe after a pause', async ({ page }) => {
  await page.goto('/two-players');
  await page.locator('#start').click();
  await page.locator('#board [data-sq="e2"]').click(); await page.locator('#board [data-sq="e4"]').click();
  await page.waitForTimeout(600); // the board goes round to the other player
  const low = page.locator('#seat-bottom');
  await low.locator('[data-act="resign"]').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('[data-act="resign-yes"]')).toBeFocused();
  await page.waitForTimeout(500); // the board doesn't take the focus later either
  await expect(page.locator('[data-act="resign-yes"]')).toBeFocused();
  await page.locator('[data-act="no"]').press('Enter');
  await low.locator('[data-act="pause"]').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('[data-act="resume"]').first()).toBeFocused();
  await page.keyboard.press('Enter');
  // The question which piece a pawn becomes goes away with the pause, and so do its keys.
  for (const m of ['b7b5', 'e4e5', 'b5b4', 'e5e6', 'b4b3', 'e6f7', 'e8f7', 'a2b3', 'a7a5', 'b3b4', 'a5b4', 'h2h4', 'b4b3', 'h4h5', 'b3c2', 'h5h6']) { await tap(page, m.slice(0, 2), m.slice(2)); await page.waitForTimeout(550); }
  await tap(page, 'c2', 'b1');
  await expect(page.locator('[data-promo]').first()).toBeVisible();
  await page.locator('[data-act="pause"]:enabled').first().click();
  await expect(page.locator('[data-promo]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-act="resume"]').first()).toBeVisible();
});

test('lessons read before signing up are kept when the account already has a training map', async ({ page, friend, browserName }) => {
  serverOnly(browserName);
  const name = await newAccount(page), today = new Date().toISOString().slice(0, 10), empty = { open: 0, cur: 0, placed: 0, lvl: null, hw: {}, test: {}, miss: [], days: {}, warm: null };
  await post(page, '/api/school', { today, ev: { kind: 'start', lvl: null } });
  await post(friend, '/api/login', { username: name, password: PASSWORD });
  await post(friend, '/api/school', { today, ev: { kind: 'adopt', state: empty, lessons: ['board-king'] } });
  expect((await get(page, '/api/school')).lessons).toContain('board-king');
});

test('a saved game against a named bot carries its name in the film maker', async ({ page, browserName }) => {
  serverOnly(browserName);
  const { rivalOf } = await loadSrc('bot-name.js');
  expect([rivalOf('e1200', {}), rivalOf('max', null), rivalOf('e900', { find: true }), rivalOf('e600', { story: 0 })]).toEqual(['Stockfish 1200', 'Stockfish Max', 'Echo (900)', expect.stringMatching(/ \(600\)$/)]);
});
