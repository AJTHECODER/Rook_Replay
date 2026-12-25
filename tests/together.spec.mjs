// Where two updates meet on the same screen: Fix my game and the suggestion of a break.
import { test, expect, asGuest } from './helpers.mjs';

const LOST = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const lose = (page, n) => page.evaluate(([moves, n]) => {
  const A = window.__chessApp;
  A.settings.autoReview = false;
  for (let i = 0; i < n; i++) {
    A.startGame('standard', 518, 'white', { tc: 'none', mode: 'engine', odds: 'none' });
    for (const m of moves) A.applyMove(m);
  }
}, [LOST, n]);
const card = page => page.locator('.rest-card');

test('after a third loss the break card and Fix my game stand next to each other on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await asGuest(page);
  await page.goto('/board');
  await expect(page.locator('#status')).toHaveText(/^Your move/);
  await lose(page, 3);
  await expect(card(page)).toBeVisible();
  await expect(page.locator('#fix-btn')).toBeVisible();
  const a = await card(page).boundingBox(), b = await page.locator('#fix-btn').boundingBox();
  expect(b.y + b.height <= a.y || a.y + a.height <= b.y, 'they cover each other').toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  await page.locator('#fix-btn').click();
  await expect(page.locator('#fix-note')).toBeVisible({ timeout: 40_000 });
  await expect(card(page)).toHaveCount(0); // the card goes when the game goes on
});

test('losing again while fixing a game doesn’t count as another loss', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await expect(page.locator('#status')).toHaveText(/^Your move/);
  await lose(page, 2);
  await page.locator('#fix-btn').click();
  await expect(page.locator('#fix-note')).toBeVisible({ timeout: 40_000 });
  const lost = () => page.evaluate(() => JSON.parse(localStorage.getItem('cb-rest')).lost.length);
  expect(await lost()).toBe(2);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => { for (const m of ['g2g4', 'd8h4']) window.__chessApp.applyMove(m); }); // it goes on before 2. g4
  await expect(page.locator('#status')).toContainText('Stockfish wins');
  expect(await lost()).toBe(2);
  await expect(card(page)).toHaveCount(0);
});
