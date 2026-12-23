// The Speculative label: when it is given, and that a game review shows it.
import { test, expect, newAccount } from './helpers.mjs';
import { classify } from '../src/review.js';

const gamble = { isBest: false, wBest: 45, wAfter: 39, wSecond: 44, sacrifice: false, allowBrilliant: true, sets: { wIfMissed: 65, obvious: false } };
const label = change => classify({ ...gamble, ...change }).cls;

test('only a gamble with one hidden answer is Speculative', () => {
  expect(label({})).toBe('speculative');
  expect(label({ sets: { wIfMissed: 65, obvious: true } }), 'an obvious answer').toBe('inaccuracy');
  expect(label({ sets: { wIfMissed: 42, obvious: false } }), 'other answers are fine too').toBe('inaccuracy');
  expect(label({ sets: { wIfMissed: 49, obvious: false } }), 'not better than the best move, even if missed').toBe('inaccuracy');
  expect(label({ wAfter: 20 }), 'it costs too much').toBe('blunder');
  expect(label({ wAfter: 44.5 }), 'it risks nothing').toBe('excellent');
  expect(label({ wAfter: 44.5, sacrifice: true }), 'material is at risk').toBe('speculative');
  expect(label({ isBest: true, wAfter: 45 }), 'the best move').toBe('best');
  expect(label({ book: true })).toBe('book');
});

test('a game review shows it, with the answer the opponent had to find', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await expect.poll(() => page.evaluate(() => window.__chessApp && window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
  // After 5...Bd7 only 6.Qxe4 is good for White. The gamble is well inside the limits, so a slow computer finds the same.
  await page.evaluate(() => { window.__chessApp.startReview({ variant: 'standard', startFen: 'rn1qkbnr/ppp2ppp/8/4p3/Q3p1b1/2PP1N2/PP3PPP/RNB1KB1R b KQkq - 1 5', moves: ['g4d7'], player: 'black', tc: 'none', notes: [] }); });
  await expect(page.locator('#rv-note')).toContainText('Speculative', { timeout: 45_000 });
  await expect(page.locator('#rv-note')).toContainText('only one good answer, Qxe4');
  await expect(page.locator('#rv-counts tr', { hasText: 'Speculative' }).locator('.n').first()).toHaveText('1');
});
