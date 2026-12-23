// Castling must work the way people do it, by moving the king two squares, on every board.
import { test, expect, tap, drag, pieceOn, asGuest } from './helpers.mjs';
import { boards, CASTLE_BOTH } from './boards.mjs';

async function castles(page, move, kingFrom, target, [kingTo, rookFrom, rookTo]) {
  await expect.poll(() => pieceOn(page, kingFrom)).not.toBe('');
  const king = await pieceOn(page, kingFrom), rook = await pieceOn(page, rookFrom);
  await move(page, kingFrom, target);
  await expect.poll(() => pieceOn(page, kingTo), `king on ${kingTo}`).toBe(king);
  await expect.poll(() => pieceOn(page, rookTo), `rook on ${rookTo}`).toBe(rook);
  expect(await pieceOn(page, kingFrom)).toBe('');
  expect(await pieceOn(page, rookFrom)).toBe('');
}
const KINGSIDE = ['g1', 'h1', 'f1'];

for (const [name, open] of Object.entries(boards)) {
  test.describe(name, () => {
    test('castle by tapping the king, then two squares over', async ({ page, friend }) => {
      await open(page, friend);
      await castles(page, tap, 'e1', 'g1', KINGSIDE);
    });
    test('castle by tapping the king, then the rook', async ({ page, friend }) => {
      await open(page, friend);
      await castles(page, tap, 'e1', 'h1', KINGSIDE);
    });
    // The other small puzzle boards are tap-only.
    if (!/level|daily|video/.test(name)) test('castle by dragging the king two squares', async ({ page, friend }) => {
      await open(page, friend);
      await castles(page, drag, 'e1', 'g1', KINGSIDE);
    });
  });
}

test('both colours castle on both sides', async ({ page }) => {
  await asGuest(page);
  for (const [turn, from, to, rest] of [
    ['w', 'e1', 'c1', ['c1', 'a1', 'd1']],
    ['b', 'e8', 'g8', ['g8', 'h8', 'f8']],
    ['b', 'e8', 'c8', ['c8', 'a8', 'd8']],
  ]) {
    await page.goto('/analysis?fen=' + encodeURIComponent(CASTLE_BOTH.replace(' w ', ` ${turn} `)));
    await castles(page, tap, from, to, rest);
  }
});
