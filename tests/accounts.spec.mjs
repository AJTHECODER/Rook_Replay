// Signing up, logging in, and finished games being saved.
import { test, expect, newAccount, tap, PASSWORD } from './helpers.mjs';
import { onlineGame } from './boards.mjs';

const loggedInAs = async page => (await (await page.request.get('/api/me')).json()).user?.username;

test('sign up on the page, then log in again', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the site allows 3 sign-ups an hour from one network');
  const name = 'new' + Date.now().toString(36);
  await page.goto('/login?signup=1');
  await page.locator('#s-user').fill(name);
  await page.locator('#s-pass').fill(PASSWORD);
  await page.locator('#f-signup button[type=submit]').click();
  await expect(page.locator('#rc-code')).toHaveText(/^[A-Z0-9-]{12,}$/);
  await page.locator('#rc-done').click();
  await expect(page.getByRole('link', { name: 'Start playing' })).toBeVisible();
  expect(await loggedInAs(page)).toBe(name);
});

test('log in with the wrong password, then the right one', async ({ page }) => {
  const name = await newAccount(page);
  await page.context().clearCookies();
  await page.goto('/login?next=/stats');
  await page.locator('#l-user').fill(name);
  await page.locator('#l-pass').fill('not-the-password');
  await page.locator('#f-login button[type=submit]').click();
  await expect(page.locator('#msg')).toContainText('Wrong username or password');
  await page.locator('#l-pass').fill(PASSWORD);
  await page.locator('#f-login button[type=submit]').click();
  await page.waitForURL(url => url.pathname === '/stats');
  expect(await loggedInAs(page)).toBe(name);
});

test('a finished game against a bot is saved', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await page.locator('#color').selectOption('white');
  await page.locator('#new-game').click();
  await tap(page, 'e2', 'e4');
  page.on('dialog', d => d.accept());
  await page.locator('#resign').click();
  await expect.poll(async () => (await (await page.request.get('/api/games')).json()).games?.map(g => g.result)).toEqual(['loss']);
});

test('two friends play to checkmate, and both see it and have it saved', async ({ page, friend }) => {
  const { id } = await onlineGame(page, friend, ['f2f3', 'e7e5']);
  await friend.goto('/play/' + id);
  await tap(page, 'g2', 'g4');
  await expect(friend.locator('#status-text')).toHaveText('Your move');
  await tap(friend, 'd8', 'h4');
  await expect(friend.locator('#over-text')).toContainText('You won');
  await expect(page.locator('#over-text')).toContainText('You lost');
  for (const [who, result] of [[page, 'loss'], [friend, 'win']]) {
    expect((await (await who.request.get('/api/games')).json()).games.map(g => g.result)).toEqual([result]);
  }
});
