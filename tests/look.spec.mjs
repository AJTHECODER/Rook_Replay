// The Chess islands look: what a new visitor gets, and that players keep the board, pieces and colours they picked.
import { test, expect, newAccount, asGuest, pieceOn, square } from './helpers.mjs';

const colour = page => square(page, 'a1').evaluate(el => getComputedStyle(el).backgroundColor);
const ISLANDS = 'rgb(79, 176, 191)', GREEN = 'rgb(118, 150, 86)', BLUE = /^(?!rgb\((79, 176, 191|118, 150, 86)\)).+/;
// Settings as an older visit left them. Only written once, so the page can change them afterwards.
const before = (page, settings) => page.addInitScript(s => {
  if (!sessionStorage.getItem('put')) { localStorage.setItem('rook-replay-settings', s); sessionStorage.setItem('put', 1); }
}, JSON.stringify(settings));
const pickBoard = async (page, name) => {
  await page.locator('#nv-colors-btn').click();
  await page.locator(`#cb-nav [data-board="${name}"]`).click();
};

test('a new visitor gets the islands board in the day colours, and can pick the green board for good', async ({ page }) => {
  await asGuest(page);
  await page.goto('/analysis');
  await expect.poll(() => colour(page)).toBe(ISLANDS);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  await pickBoard(page, 'green');
  await expect.poll(() => colour(page)).toBe(GREEN);
  await page.goto('/analysis');
  await expect.poll(() => colour(page), 'still green on the next page').toBe(GREEN);
});

test('the old starting board and pieces move to the islands once', async ({ page }) => {
  await before(page, { theme: 'green', pieces: 'cburnett', sound: false });
  await asGuest(page);
  await page.goto('/analysis');
  await expect.poll(() => colour(page)).toBe(ISLANDS);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rook-replay-settings')))).toMatchObject({ theme: 'islands', pieces: 'islands', sound: false });
  await pickBoard(page, 'green');
  await page.goto('/analysis');
  await expect.poll(() => colour(page)).toBe(GREEN);
});

test('a board and pieces that a player picked themselves stay', async ({ page }) => {
  await before(page, { theme: 'blue', pieces: 'merida' });
  await newAccount(page);
  await page.goto('/analysis');
  await expect.poll(() => colour(page)).toMatch(BLUE);
  expect(await pieceOn(page, 'a1')).toContain('merida');
});

test('the night colours can be turned on, and stay on', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzles');
  const day = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.locator('#nv-colors-btn').click();
  await page.locator('#cb-nav [data-site="dark"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/lessons');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(day);
});

test('every island on the map leads to its place', async ({ page }) => {
  await asGuest(page);
  await page.goto('/islands');
  for (const [name, path] of [['Play', '/'], ['Puzzles', '/puzzles'], ['School', '/school'], ['Endgames', '/endgames'], ['Trophies', '/leagues']])
    await expect(page.locator('.is-wide').getByRole('link', { name, exact: true })).toHaveAttribute('href', path);
  await page.locator('.is-wide').getByRole('link', { name: 'School', exact: true }).click();
  await expect(page).toHaveURL(/\/school$/);
});

for (const width of [390, 905, 1080]) test(`the menu bar fits a ${width} px wide screen`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 });
  await newAccount(page);
  await page.goto('/puzzles');
  await expect(page.locator('#board')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
