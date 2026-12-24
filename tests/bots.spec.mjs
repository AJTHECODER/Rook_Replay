// The bots below 2000 go wrong like people of their rating, so beginners have a chance against the easy ones.
import { test, expect, asGuest, tap } from './helpers.mjs';
import { pickHumanMove } from '../src/weak-play.js';

// The best move takes a piece for nothing, the others lose more and more. 30 legal moves.
const lines = [320, 30, 20, 10, 0, -30, -60, -120, -200, -400].map((value, i) => ({ score: { type: 'cp', value }, pv: ['a' + i] }));
const legal = Array.from({ length: 30 }, (_, i) => 'a' + i);
const often = (elo, obvious = [], like = null, want = u => u === 'a0') => { let n = 0; for (let i = 0; i < 4000; i++) if (want(pickHumanMove(lines, legal, elo, obvious, () => false, like))) n++; return n / 4000; };

test('a weaker bot sees a good move less often, and an easy bot misses free pieces', () => {
  const [r400, r1000, r1600] = [400, 1000, 1600].map(e => often(e));
  expect(r400).toBeLessThan(r1000 - 0.05);
  expect(r1000).toBeLessThan(r1600 - 0.05);
  expect(often(400, ['a0']), 'an obvious move is seen more often').toBeGreaterThan(r400 + 0.05);
  expect(often(400, ['a0'])).toBeLessThan(0.97);
});
test('a taste only chooses between moves of the same kind', () => {
  const like = u => (u === 'a3' ? 200 : 0);
  expect(Math.abs(often(1000, [], like) - often(1000))).toBeLessThan(0.05);
  expect(often(1000, [], like, u => u === 'a3')).toBeGreaterThan(often(1000, [], null, u => u === 'a3') * 2);
});

for (const bot of ['400', '1900']) test(`the ${bot} bot answers on the board`, async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?strength=e' + bot);
  await expect.poll(() => page.evaluate(() => window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
  // A position far from any known opening, so the bot has to choose for itself.
  await page.evaluate(() => { const A = window.__chessApp; A.state.humanOpenings = false; A.startGame('standard', 518, 'white', { mode: 'engine' }); });
  await tap(page, 'a2', 'a3');
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.moves.length), { timeout: 30_000 }).toBe(2);
  await tap(page, 'h2', 'h3');
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.moves.length), { timeout: 30_000 }).toBe(4);
});
