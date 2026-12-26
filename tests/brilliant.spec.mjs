// Clicking the number of brilliant moves lists the games they were played in, and a game opens at the move.
import { test, expect, newAccount, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

// Légal's mate: 5.Nxe5 leaves the queen to be taken, and 5...Bxd1 6.Bxf7+ Ke7 7.Nd5 is mate. Nothing else is as good, so a slow computer finds the same.
const GAME = { moves: 'e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 h7h6 f3e5 g4d1 c4f7 e8e7 c3d5'.split(' '), player_color: 'white' };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const save = (page, change = {}) => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'black', preset: 'e400', result: 'win', termination: 'Checkmate', ...change });
const count = (page, id, brilliant) => post(page, '/api/reviewed', { id, brilliant, great: 0 });
const list = page => page.getByRole('dialog', { name: 'Your brilliant moves' });

test('the number of brilliant moves opens the list of games, on Stats and Profile', async ({ page, friend }) => {
  const me = await newAccount(page);
  await page.goto('/stats');
  await page.locator('#rt-tiles [data-brilliant]').click();
  await expect(list(page)).toContainText('None yet');
  const plain = await save(page), one = await save(page), two = await save(page, { preset: 'max' });
  await count(page, plain.id, 0); await count(page, one.id, 1); await count(page, two.id, 2);
  await page.request.put(`/api/games/${one.id}/name`, { data: { name: 'Queen <i>gone</i>' } });
  await page.goto('/stats');
  await expect(page.locator('#rt-tiles [data-brilliant] b')).toContainText('3');
  await page.locator('#rt-tiles [data-brilliant]').click();
  const rows = list(page).getByRole('link');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Won against Stockfish Max');
  await expect(rows.nth(0).locator('.bg-n')).toContainText('2');
  await expect(rows.nth(1)).toContainText('Queen <i>gone</i>');
  await expect(rows.nth(1)).toHaveAttribute('href', `/board?review=${one.id}&show=brilliant`);
  await list(page).getByRole('button', { name: 'Close' }).click();
  await expect(list(page)).toHaveCount(0);
  await page.goto('/profile');
  for (const place of ['#pf-tiles', '#pf-moves']) {
    await page.locator(place + ' [data-brilliant]').first().click(); // the other one is Speculative
    await expect(list(page).getByRole('link')).toHaveCount(2);
    await page.keyboard.press('Escape');
  }
  // Other players see the number, not the games.
  await newAccount(friend);
  await friend.goto('/profile?u=' + me);
  await expect(friend.locator('#pf-tiles')).toContainText('Brilliant moves');
  await expect(friend.locator('[data-brilliant]')).toHaveCount(0);
  expect((await (await friend.request.get('/api/brilliant-games')).json()).games).toEqual([]);
});

test('a game from the list opens at the brilliant move', async ({ page }) => {
  await newAccount(page);
  const g = await save(page, GAME);
  await count(page, g.id, 1);
  await page.goto('/stats');
  await page.locator('#rt-tiles [data-brilliant]').click();
  await list(page).getByRole('link').click();
  await expect(page.locator('#rv-note')).toContainText('Brilliant', { timeout: 45_000 });
  await expect(page.locator('#rv-note')).toContainText('Nxe5');
});

test('a second review that finds nothing brilliant leaves the game on the list', async ({ page }) => {
  await newAccount(page);
  const g = await save(page);
  await count(page, g.id, 1);
  await page.goto(`/board?review=${g.id}&show=brilliant`);
  await expect(page.locator('#flash')).toContainText('did not call a move brilliant', { timeout: 45_000 });
  expect((await (await page.request.get('/api/brilliant-games')).json()).games.map(x => x.id)).toEqual([g.id]);
});

// Black can only move the rook, and White can never take it: that is stalemate. So Black offers it on every move.
const TRICK = { start_fen: '7k/5Q2/8/8/8/8/4K3/r7 b - - 0 1', moves: 'a1e1 e2d2 e1d1 d2c2 d1c1 c2b2 c1b1 b2a2 b1a1 a2b2 a1b1 b2a2 b1a1 a2a1'.split(' '), player_color: 'black', result: 'draw', termination: 'Stalemate' };

test('sacrificing the same piece again and again in a set-up position adds nothing to the total', async ({ page }) => {
  await newAccount(page);
  const g = await save(page, TRICK);
  await page.goto(`/board?review=${g.id}`);
  await expect(page.locator('#flash')).toContainText('set-up position', { timeout: 50_000 });
  // The first offer is brilliant, the same offer again is not.
  await expect(page.locator('#rv-counts tr', { hasText: 'Brilliant' }).locator('.n').first()).toHaveText('1');
  const { moves } = await (await page.request.get('/api/stats')).json();
  expect([moves.brilliant, moves.counts.brilliant, moves.reviewed]).toEqual([0, 0, 1]);
  expect((await (await page.request.get('/api/brilliant-games')).json()).games).toEqual([]);
});

test('the server leaves out brilliant moves from set-up positions, whatever the page says', async ({ page }) => {
  await newAccount(page);
  const g = await save(page, TRICK), odds = await save(page, { start_fen: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', player_color: 'white' });
  expect(await count(page, g.id, 7)).toMatchObject({ counted: false, totals: { brilliant: 0 } });
  expect(await count(page, odds.id, 1)).toMatchObject({ counted: true, totals: { brilliant: 1 } });
});

test('moves before a take-back from a saved ending are counted once', async ({ page }) => {
  await newAccount(page);
  const g = await save(page, { ...GAME, extra: JSON.stringify({ takebacks: 1, resumedAt: 10 }) });
  const sent = page.waitForRequest('**/api/reviewed', { timeout: 50_000 });
  await page.goto(`/board?review=${g.id}`);
  await expect(page.locator('#rv-counts tr', { hasText: 'Brilliant' }).locator('.n').first()).toHaveText('1', { timeout: 50_000 });
  const told = (await sent).postDataJSON();
  expect(told.brilliant).toBe(0);
  expect(Object.values(told.counts).reduce((a, b) => a + b)).toBe(2);
});

test('going on from a saved ending remembers where', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await expect.poll(() => page.evaluate(() => window.__chessApp && window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
  await page.evaluate(() => { const A = window.__chessApp; A.settings.autoReview = false; A.startGame('standard', 518, 'white', { tc: 'none', mode: 'engine', odds: 'none' }); A.state.moves = 'f2f3 e7e5 a2a3 a7a6 g2g4'.split(' '); A.applyMove('d8h4'); });
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.savedId)).toBeTruthy();
  await page.locator('#undo').click();
  expect(await page.evaluate(() => { const { moves, resumedAt } = window.__chessApp.state; return [moves.length, resumedAt]; })).toEqual([4, 4]);
});

test('which games start as usual', async () => {
  const { usualStart } = await loadSrc('brilliant-count.js');
  const plain = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR', yes = (v, fen, by = 'white') => expect(usualStart(v, fen, by), `${v} ${fen}`).toBe(true), no = (v, fen, by = 'white') => expect(usualStart(v, fen, by), `${v} ${fen}`).toBe(false);
  for (const v of ['standard', 'nocastling', 'kingofthehill', 'atomic', 'antichess']) yes(v, plain + ' w KQkq - 0 1');
  yes('crazyhouse', plain + '[] w KQkq - 0 1'); no('crazyhouse', plain + '[QQ] w KQkq - 0 1');
  yes('threecheck', plain + ' w KQkq - 3+3 0 1');
  yes('chess960', 'bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w KQkq - 0 1'); no('chess960', 'qqqqkqqq/pppppppp/8/8/8/8/PPPPPPPP/QQQQKQQQ w - - 0 1');
  yes('pawnsonly', '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1'); no('standard', '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1');
  yes('standard', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPP1PP/RNBQKBNR w KQkq - 0 1', 'black'); no('standard', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPP1PP/RNBQKBNR w KQkq - 0 1');
  no('standard', plain + ' b KQkq - 0 1'); no('standard', TRICK.start_fen, 'black');
});
