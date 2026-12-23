// Games with a coach rate each of your moves, on the board, in the coach's words and in the move list.
import { devices } from '@playwright/test';
import { test, expect, tap, square, asGuest } from './helpers.mjs';

const ratings = page => page.evaluate(() => window.__chessApp.state.ratings);
const moves = page => page.evaluate(() => window.__chessApp.state.moves.length);
const ready = page => expect.poll(() => page.evaluate(() => window.__chessApp && window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
const LABELS = /Brilliant|Great|Speculative|Best|Excellent|Good|Book|Forced|Inaccuracy|Mistake|Miss|Blunder/;

// A game against your own coach, as White.
async function coachGame(page, help = {}, extra = '') {
  await asGuest(page);
  await page.goto('/coach');
  await page.evaluate(help => localStorage.setItem('cb-coach', JSON.stringify({ name: 'Coach Rook', elo: 400, help })), help);
  await page.goto('/board?coach=white' + extra);
  await ready(page);
}

test('your own coach rates each move, and a take-back removes the rating', async ({ page }) => {
  await coachGame(page);
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#ct-rate')).toContainText('e4 · Book', { timeout: 30_000 });
  await expect(square(page, 'e4').locator('.sq-rate')).toHaveAttribute('title', 'Book');
  await expect(page.locator('#moves .mv').first().locator('.badge')).toHaveCount(1);
  await expect.poll(() => moves(page), { timeout: 30_000 }).toBe(2);
  await expect(page.locator('#ct-rate'), 'it stays while you think').toContainText('e4 · Book');
  await page.reload();
  await expect(page.locator('#ct-rate'), 'and after a reload').toContainText('e4 · Book');
  await ready(page);
  await page.locator('#undo').click();
  await expect(page.locator('.sq-rate')).toHaveCount(0);
  expect(await ratings(page)).toEqual({});
});

test('the ratings can be turned off on the coach page', async ({ page }) => {
  await coachGame(page);
  await page.goto('/coach');
  await expect(page.locator('#h-rate')).toBeChecked();
  await page.locator('#h-rate').uncheck();
  await page.goto('/board?coach=white');
  await ready(page);
  await tap(page, 'e2', 'e4');
  await expect.poll(() => moves(page), { timeout: 30_000 }).toBe(2);
  await expect(page.locator('#ct-rate')).toBeHidden();
  await expect(page.locator('.sq-rate')).toHaveCount(0);
});

// The 🎓 Coach button switched on, from a position with White to move.
async function coachButton(page, fen) {
  await asGuest(page);
  await page.goto('/board');
  await ready(page);
  await page.locator('#coach-btn').click();
  await page.goto('/board?side=white&fen=' + encodeURIComponent(fen));
  await ready(page);
}

test('a warned move is rated only if you play it anyway', async ({ page }) => {
  await coachButton(page, 'rnbqkbnr/pppp1p1p/6p1/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3');
  await tap(page, 'f3', 'f5'); // the pawn on g6 takes the queen
  await expect(page.locator('#coach-go')).toBeVisible({ timeout: 30_000 });
  expect(await ratings(page)).toEqual({});
  await expect(page.locator('.sq-rate')).toHaveCount(0);
  await page.locator('#coach-go').click();
  await expect.poll(async () => ((await ratings(page))[0] || {}).cls).toBe('blunder');
  await expect(page.locator('#coach')).toContainText('Qf5 · Blunder');
  await expect(page.locator('#coach')).toContainText('Better was');
});

for (const [name, to, label] of [['checkmate', 'c8', 'best'], ['stalemate', 'c7', 'miss']]) test(`${name} is rated “${label}”`, async ({ page }) => {
  await coachButton(page, 'k7/8/1K6/8/8/8/2Q5/8 w - - 0 1');
  await tap(page, 'c2', to);
  if (label === 'miss') await page.locator('#coach-go').click({ timeout: 30_000 });
  await expect.poll(async () => ((await ratings(page))[0] || {}).cls, { timeout: 30_000 }).toBe(label);
});

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 15'];
  test.use({ viewport, userAgent, deviceScaleFactor });
  test('the rating fits next to a long coach name', async ({ page }) => {
    await coachGame(page);
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('cb-coach')); c.name = 'Grandmaster Rookwell'; localStorage.setItem('cb-coach', JSON.stringify(c)); });
    await page.goto('/board?coach=white');
    await ready(page);
    await tap(page, 'g1', 'h3');
    await expect(page.locator('#ct-rate')).toContainText(LABELS, { timeout: 30_000 });
    const box = await page.locator('#ct-rate').boundingBox(), link = await page.locator('.ct-name a').boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(link.x + 1);
    expect(link.x + link.width).toBeLessThanOrEqual(viewport.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
});
