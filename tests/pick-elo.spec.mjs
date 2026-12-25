// "Play a bot": first the bot's Elo, then the board (pickElo in src/app.js).
import { test, expect, asGuest, tap } from './helpers.mjs';

const box = page => page.locator('#pick-elo');
const open = async page => { await page.goto('/playing'); await page.locator('main header .btn').click(); await expect(box(page)).toBeVisible(); };
const now = page => page.evaluate(() => ({ elo: __chessApp.state.preset, moves: __chessApp.state.moves.length }));

for (const [w, h] of [[1366, 641], [390, 760], [360, 640]]) test(`a player picks the Elo, then the board opens, on a ${w} x ${h} screen`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await asGuest(page);
  await open(page);
  await expect(page).toHaveURL('/board'); // a reload doesn't ask again
  expect(await box(page).evaluate(d => d.scrollHeight - d.clientHeight), 'all of it is in view').toBeLessThanOrEqual(1);
  await expect(page.getByRole('button', { name: 'Go on with my game' })).toBeHidden();
  await box(page).getByRole('button', { name: '800', exact: true }).click();
  await expect(box(page)).toBeHidden();
  expect(await now(page)).toEqual({ elo: 'e800', moves: 0 });
  await expect(page.locator('#difficulty')).toHaveValue('e800');
  await expect(page.locator('#board')).toBeInViewport({ ratio: .9 });
  await page.reload();
  await expect(page.locator('#board .sq').first()).toBeVisible();
  await expect(box(page)).toBeHidden();
});

test('a game that is not finished can go on, and any other Elo can be picked', async ({ page }) => {
  await asGuest(page);
  await open(page);
  await box(page).getByRole('button', { name: '400', exact: true }).click();
  await tap(page, 'e2', 'e4');
  await expect.poll(async () => (await now(page)).moves).toBe(2);
  await open(page);
  await expect(box(page).locator('button.on')).toHaveText('400');
  await page.getByRole('button', { name: 'Go on with my game' }).click();
  expect(await now(page)).toEqual({ elo: 'e400', moves: 2 });
  await open(page);
  await page.locator('#pe-elo').selectOption('e1100');
  await box(page).getByRole('button', { name: 'Play', exact: true }).click();
  expect(await now(page)).toEqual({ elo: 'e1100', moves: 0 });
});
