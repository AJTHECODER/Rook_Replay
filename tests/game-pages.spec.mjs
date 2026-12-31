// The public pages of famous games. Search engines open thousands of them, so a page must not read the whole list of games from the database.
import { test, expect } from './helpers.mjs';
import { readFileSync } from 'node:fs';

test('the list, the sitemap and a game’s page show the games', async ({ page }) => {
  await page.goto('/games');
  const first = page.locator('.list a').first();
  await expect(first).toBeVisible();
  const href = await first.getAttribute('href');
  expect(await (await page.request.get('/sitemap-games.xml')).text()).toContain(`<loc>https://checkblitz.com${href}</loc>`);
  await page.goto(href);
  await expect(page.locator('h1')).toContainText(' vs ');
  await expect(page.locator('#board')).toBeVisible();
});
test('no page reads every public game by itself', () => {
  const src = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
  const part = src.slice(src.indexOf('async function gamePage('), src.indexOf('// ------------------------------------------------------------ weekly "Beat the bot" challenge'));
  expect(part.match(/FROM db_games WHERE id = \?/g)).toHaveLength(1);
  expect(part.match(/FROM db_games/g)).toHaveLength(1);
});
