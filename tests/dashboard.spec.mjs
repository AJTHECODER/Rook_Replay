// The owner's dashboard on /admin: what it counts, what it leaves out, and that only admins can see it.
import { test, expect, newAccount, asGuest, post } from './helpers.mjs';

const GAME = { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4', 'e7e5'], player_color: 'white', result: 'win', extra: '{"rated":false}' };
const numbers = async (admin, extra = '') => {
  const d = await (await admin.request.get('/api/admin/dashboard?days=7' + extra)).json();
  const today = d.series.at(-1), f = Object.fromEntries(d.features.map(x => [x.name, x]));
  return { d, today, f };
};
// Other tests use the same private copy at the same time, so these compare with "at least".
test('counts players, games and features, and leaves admins out', async ({ page, friend, browser, baseURL }) => {
  await newAccount(page, { admin: true });
  const a = await numbers(page), all = await numbers(page, '&admins=1');
  expect(a.d.series).toHaveLength(7);

  // An admin's game only counts when asked for.
  await post(page, '/api/games', GAME);
  const mine = await numbers(page), mineAll = await numbers(page, '&admins=1');
  expect(mine.d.adminGames).toBeGreaterThan(a.d.adminGames);
  expect(mineAll.today.games).toBeGreaterThan(all.today.games);

  await newAccount(friend);
  await post(friend, '/api/games', GAME);
  await friend.goto('/coords');
  await expect.poll(async () => (await numbers(page)).f['Coordinates trainer'].opened).toBeGreaterThan(0);
  const b = await numbers(page);
  expect(b.today.players).toBeGreaterThan(a.today.players);
  expect(b.today.games).toBeGreaterThan(a.today.games);
  expect(b.d.totalPlayers).toBeGreaterThan(a.d.totalPlayers);
  expect(b.f['Play the bots'].done).toBeGreaterThan(a.f['Play the bots'].done);

  // Guests' games are only a total, and only known things are counted.
  const guest = await browser.newContext({ baseURL, ignoreHTTPSErrors: true });
  const count = what => guest.request.post('/api/count', { data: { what } });
  expect((await count('guest-game')).ok()).toBe(true);
  expect((await count('something-else')).status()).toBe(400);
  await guest.close();
  expect((await numbers(page)).today.guestGames).toBeGreaterThan(b.today.guestGames);
});

test('the page shows the numbers and changes with the choices', async ({ page }) => {
  await newAccount(page, { admin: true });
  await page.goto('/admin');
  await expect(page.locator('.d-box')).toHaveCount(3);
  await expect(page.locator('.d-box').first().locator('.d-cols button')).toHaveCount(30);
  await page.locator('[data-days="90"]').click();
  await expect(page.locator('.d-box').first().locator('.d-cols button')).toHaveCount(13);
  await page.locator('#d-admins').check();
  await expect(page.locator('#dash')).not.toHaveClass(/busy/);
  await expect(page.locator('.d-box').nth(1)).not.toContainText('left out');
  await page.locator('.d-box').first().locator('.d-cols button').last().hover();
  await expect(page.locator('#d-tip')).toContainText('new player');
});

test('only admins get the numbers', async ({ page }) => {
  expect((await page.request.get('/api/admin/dashboard')).status()).toBe(401);
  await newAccount(page);
  expect((await page.request.get('/api/admin/dashboard')).status()).toBe(403);
});

test('someone who only practises, without a game or a puzzle, is an active player', async ({ page, friend }) => {
  await newAccount(page, { admin: true }); await newAccount(friend);
  const before = await numbers(page);
  await post(friend, '/api/traps', { ids: ['damiano'] });
  expect((await numbers(page)).d.activePlayers).toBeGreaterThan(before.d.activePlayers);
});
