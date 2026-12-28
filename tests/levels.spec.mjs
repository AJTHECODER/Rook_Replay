// The number on a bot's label is how strong it plays (src/weak-play.js, src/elo-find.js, maybeEngineMove in src/app.js).
import { test, expect, asGuest, tap } from './helpers.mjs';
import { playsAt, estimate, averageLevel, newRecord } from '../src/elo-find.js';
import { loadSrc } from './load-src.mjs';

const { BOTS, asGoodAs } = await loadSrc('bots.js');

const line = (uci, value, type = 'cp') => ({ score: { type, value }, pv: [uci] });

test('every level is harder than the one below it', () => {
  const levels = Array.from({ length: 28 }, (_, i) => playsAt(100 + 100 * i));
  for (let i = 1; i < levels.length; i++) expect(levels[i], `level ${100 + 100 * i}`).toBeGreaterThan(levels[i - 1] + 50);
  expect(playsAt(600)).toBe(850);
  expect(playsAt(2000)).toBe(2000);
});
test('an older game against Echo counts as one against the easier bot it was', () => {
  const old = { ...newRecord(), v: 2, lv: 8500, k: 10 }, now = { ...old, v: 3 };
  expect(averageLevel(old)).toBe(600);
  expect(averageLevel(now)).toBe(850);
  expect(estimate([{ find: old, result: 'win' }]).elo).toBeLessThan(estimate([{ find: now, result: 'win' }]).elo);
});
test('a style never picks a better move than a held back engine answered with', () => {
  const lines = [line('a', 300), line('b', 60), line('c', 40), line('d', -200)];
  expect(asGoodAs(lines, 'c').map(l => l.pv[0])).toEqual(['b', 'c']);
  expect(asGoodAs([line('m', 1, 'mate'), line('c', 40)], 'c').map(l => l.pv[0])).toEqual(['c']);
  expect(asGoodAs(lines, 'z')).toEqual([]);
});

// Stockfish's lines show its best moves; held back to a level, it answers with another one at times. That answer is what must be played.
const answer = async (page, preset, variant = 'standard') => {
  await asGuest(page);
  await page.goto('/board?strength=e1000');
  await expect.poll(() => page.evaluate(() => window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
  await page.evaluate(([p, v]) => { const A = window.__chessApp; A.state.humanOpenings = false; A.state.think = 'instant'; A.state.preset = p; A.startGame(v, 518, 'white', { mode: 'engine' }); }, [preset, variant]);
  await expect.poll(() => page.evaluate(() => window.__chessApp.engineReady), { timeout: 45_000 }).toBe(true);
  await page.evaluate(() => {
    const E = window.__chessApp.engine;
    E.search = async job => { window.__job = job; return { bestmove: 'h7h5', lines: [{ score: { type: 'cp', value: 30 }, pv: ['e7e5'] }, { score: { type: 'cp', value: 25 }, pv: ['d7d5'] }, { score: { type: 'cp', value: -40 }, pv: ['h7h5'] }] }; };
  });
  await tap(page, 'a2', 'a3');
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.moves.length), { timeout: 30_000 }).toBe(2);
  return page.evaluate(() => ({ move: window.__chessApp.state.moves[1], limit: window.__job.limit, elo: window.__job.elo, skill: window.__job.skill }));
};
for (const elo of [2000, 2800]) test(`the ${elo} bot plays the move its level gives it`, async ({ page }) => {
  expect(await answer(page, 'e' + elo)).toEqual({ move: 'h7h5', limit: true, elo, skill: 20 });
});
test('so does a strong bot in a variant', async ({ page }) => {
  const a = await answer(page, 'e2000', 'kingofthehill');
  expect(a.move).toBe('h7h5');
  expect(a.skill).toBeLessThan(20);
});
test('Stockfish Max still plays one of the best moves', async ({ page }) => {
  const a = await answer(page, 'max');
  expect(['e7e5', 'd7d5']).toContain(a.move);
  expect(a.limit).toBe(false);
});
test('every named bot starts at the level on its card', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  for (const [id, b] of Object.entries(BOTS)) {
    await page.locator('#bot').selectOption(id);
    await expect(page.locator('#bot-card')).toContainText(String(b.elo));
    await page.locator('#new-game').click();
    await expect.poll(() => page.evaluate(() => [window.__chessApp.state.bot, window.__chessApp.state.preset])).toEqual([id, 'e' + b.elo]);
  }
});
