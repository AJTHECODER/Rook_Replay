// Mistake cards: a player's own mistakes come back after a day, a week and a month, three a day at most.
import { test, expect, newAccount, post, square } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const local = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const list = async (page, q = '') => (await page.request.get(`/api/mistakes?today=${local()}${q}`)).json();
// Scholar's mate missed, with the a-pawn, b-pawn... in different places so each is its own card.
const FENS = ['PPPP1PPP/RNB1K1NR', '1PPP1PPP/RNB1K1NR', 'P1PP1PPP/RNB1K1NR', 'PP1P1PPP/RNB1K1NR', 'PPP2PPP/RNB1K1NR', 'PPPP2PP/RNB1K1NR', 'PPPP1P1P/RNB1K1NR', 'PPPP1PP1/RNB1K1NR'].map(x => `r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/${x} w KQkq - 4 4`);
const item = (fen, more = {}) => ({ fen, posKey: fen.split(' ').slice(0, 4).join(' '), moves: ['h5f7'], alts: ['c4f7'], played: 'd2d3', playedSan: 'd3', bestSan: 'Qxf7#', cls: 'blunder', moveNo: 4, color: 'white', label: 'Test game', date: Date.now(), ...more });

test('the rules: which mistakes have a clear answer, and when a card comes back', async () => {
  const { clearAnswer, answered } = await loadSrc('mistake-cards.js');
  const L = (...ws) => ws.map((w, i) => ({ uci: ['e2e4', 'd2d4', 'c2c4'][i], w }));
  expect(clearAnswer(L(70, 50, 48), 'a2a3')).toEqual({ best: 'e2e4', alts: [] });
  expect(clearAnswer(L(70, 68, 48), 'a2a3')).toEqual({ best: 'e2e4', alts: ['d2d4'] }); // two that are as good: both count
  expect(clearAnswer(L(70, 69, 68), 'a2a3')).toBeNull();  // many good moves
  expect(clearAnswer(L(70, 63, 48), 'a2a3')).toBeNull();  // a move only a little worse would be marked wrong
  expect(clearAnswer(L(70, 50, 48), 'e2e4')).toBeNull();  // a longer look says the move from the game was best
  expect(clearAnswer([{ uci: 'h5f7', w: 100, mate: 1 }, ...L(98, 97)], 'a2a3')).toEqual({ best: 'h5f7', alts: [] });
  expect(clearAnswer([], 'a2a3')).toBeNull();
  let c = { box: 0 }; const days = [];
  for (const ok of [true, false, true, true, true]) { c = answered(c.box, ok); days.push(c.days); }
  expect(days).toEqual([7, 1, 7, 30, 0]);
  expect(c.box).toBe(5);
});

test('three a day, first the next day, and only the first answer of a day counts', async ({ page }) => {
  await newAccount(page);
  await post(page, '/api/mistakes', { items: [item(FENS[0])], today: local() });
  expect(await list(page)).toMatchObject({ items: [], counts: { total: 1, today: 0, due: 0, nextDays: 1 } });
  await post(page, '/api/mistakes', { items: FENS.slice(1).map(f => item(f)), today: local(-1) });
  const { items, counts } = await list(page);
  expect(items).toHaveLength(3);
  expect(counts).toMatchObject({ total: 8, today: 3, due: 7 });
  const answer = (m, ok) => post(page, `/api/mistakes/${m.id}/result`, { ok, today: local() });
  expect(await answer(items[0], false)).toMatchObject({ box: 0, days: 1 });
  expect(await answer(items[0], true)).toMatchObject({ box: 0, days: 1 });
  expect(await answer(items[1], true)).toMatchObject({ box: 1, days: 7, learned: false });
  expect((await list(page)).counts).toMatchObject({ today: 1, due: 5 });
  // Today's practice takes what is left of the three.
  expect((await (await page.request.get('/api/training?today=' + local())).json()).mistakes).toHaveLength(1);
  await answer(items[2], true);
  expect(await list(page)).toMatchObject({ items: [], counts: { today: 0, due: 4 } });
  expect((await list(page, '&more=1')).items).toHaveLength(3);
});

test('My mistakes: the question, another good move, a miss, and more for who wants it', async ({ page }) => {
  await newAccount(page);
  await post(page, '/api/mistakes', { items: FENS.slice(0, 5).map(f => item(f)), today: local(-1) });
  await page.goto('/puzzles?mode=mistakes');
  const status = page.locator('#status');
  await expect(page.locator('#mk-tabcount')).toHaveText('3');
  await expect(status).toHaveText('You missed a checkmate in one move here. Find it for White.');
  await square(page, 'c4').click(); await square(page, 'f7').click(); // the other good move
  await expect(status).toHaveText('That works too! (Stockfish\'s top move was Qxf7#.) This one comes back in a week.');
  await page.locator('#b-next').click();
  await square(page, 'd2').click(); await square(page, 'd3').click();
  await square(page, 'h5').click(); await square(page, 'f7').click();
  await expect(status).toContainText('you’ll see it again tomorrow');
  await page.locator('#b-next').click();
  await square(page, 'h5').click(); await square(page, 'f7').click();
  await expect(status).toHaveText('Correct! This one comes back in a week.');
  await page.locator('#b-next').click();
  await expect(status).toContainText('That’s all for today.');
  await expect(page.locator('#mk-tabcount')).toBeHidden();
  await expect(page.locator('#b-next')).toHaveText('2 more →');
  await page.locator('#b-next').click();
  await expect(status).toContainText('Find it for White');
});

test('a game review saves the mistakes with a clear answer, and says when they come back', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await expect.poll(() => page.evaluate(() => window.__chessApp && window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
  // White plays d3 with Qxf7# on the board.
  await page.evaluate(g => { window.__chessApp.startReview(g); }, { variant: 'standard', startFen: START, moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f6h5'], player: 'white', tc: 'none', notes: [] });
  await expect(page.locator('#rv-learn')).toContainText('asks you again tomorrow, then after a week and a month', { timeout: 45_000 });
  await post(page, '/api/mistakes', { items: [] });
  const tomorrow = await (await page.request.get('/api/mistakes?today=' + local(1))).json();
  expect(tomorrow.items.map(m => [m.playedSan, m.bestSan])).toContainEqual(['d3', 'Qxf7#']);
});

test('an imported game is somebody else’s: a report on both players by name, no advice, and nothing in My mistakes', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  // White leaves the queen to be taken twice and Black does not see it, then Black loses one too.
  const pgn = '[White "Spark <b>2.0</b>"]\n[Black "Old Engine"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 g6 3. a3 Nc6 4. Qg5 a6 5. Qxd8+ Kxd8 6. Nf3 h6 7. Nxe5 Nxe5 8. d4 b6 9. dxe5 1-0';
  await page.waitForFunction(() => window.__chessApp);
  await page.evaluate(p => window.__chessApp.loadPgnText(p), pgn);
  await page.locator('#ex-review').click();
  const report = page.locator('#rv-report');
  await expect(report).toBeVisible({ timeout: 50_000 });
  await expect(page.locator('#flash')).toContainText(/Spark <b>2\.0<\/b>: \d+ good.*Old Engine: \d+ good/);
  await expect(report.locator('.rp-who')).toHaveText(['Spark <b>2.0</b> (White)', 'Old Engine (Black)']);
  await expect(report).toContainText('Biggest mistakes');
  await expect(report).toContainText(/\((White|Black) played/);
  await expect(report).not.toContainText(/\byour?\b|practise/i);
  await expect(page.locator('#rv-learn')).toBeHidden();
  expect((await list(page)).counts.total).toBe(0);
  if (process.env.SHOT) await report.screenshot({ path: process.env.SHOT });
});

test('a game played here keeps its advice', async ({ page }) => {
  await newAccount(page);
  const g = await post(page, '/api/games', { variant: 'standard', start_fen: START, moves: 'e2e4 e7e5 d1h5 g7g6 a2a3 b8c6 h5g5 a7a6 g5d8 e8d8'.split(' '), player_color: 'white', preset: 'e400', result: 'loss', termination: 'Resignation' });
  await page.goto('/board?review=' + g.id);
  const report = page.locator('#rv-report');
  await expect(report).toContainText('What to practise', { timeout: 50_000 });
  await expect(report.locator('.rp-who')).toHaveCount(0);
  await expect(report.locator('.rp-phases')).toHaveCount(1);
});
