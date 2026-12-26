// Signing up, logging in, and finished games being saved.
import { test, expect, newAccount, post, tap, PASSWORD } from './helpers.mjs';
import { onlineGame } from './boards.mjs';

const loggedInAs = async page => (await (await page.request.get('/api/me')).json()).user?.username;

test('sign up on the page, then log in again', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the site allows 10 sign-ups an hour from one network');
  const name = 'new' + Date.now().toString(36);
  await page.goto('/login?signup=1');
  await page.locator('#s-user').fill(name);
  await page.locator('#s-pass').fill(PASSWORD);
  await page.locator('#f-signup button[type=submit]').click();
  await expect(page.locator('#rc-code')).toHaveText(/^[A-Z0-9-]{12,}$/);
  await page.locator('#rc-done').click();
  await expect(page.getByRole('link', { name: 'Play', exact: true })).toBeVisible();
  expect(await loggedInAs(page)).toBe(name);
});

test('ten people on one network can sign up in an hour, the next one has to wait, and other networks don’t', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the server');
  const from = `203.0.113.${Date.now() % 250}`, start = 'wifi' + Date.now().toString(36);
  const signUp = (i, ip) => page.request.post('/api/signup', { headers: { 'cf-connecting-ip': ip }, data: { username: start + i, password: PASSWORD } });
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => signUp(i, from))), status = all.map(r => r.status());
  expect([status.filter(s => s === 200).length, status.filter(s => s === 429).length]).toEqual([10, 2]);
  expect((await all.find(r => r.status() === 429).json()).error).toContain('try again in an hour');
  expect((await signUp('x', '198.51.100.7')).status()).toBe(200);
});

test('log in with the wrong password, then the right one', async ({ page }) => {
  const name = await newAccount(page);
  await page.context().clearCookies();
  await page.goto('/login?next=/stats');
  await page.locator('#t-login').click(); // this browser has not been used to log in, so it starts on "Create account"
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

test('the same game sent twice is saved and rated once', async ({ page }) => {
  await newAccount(page);
  const game = { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'], player_color: 'white', preset: 'e1000', result: 'win', extra: JSON.stringify({ rated: true }) };
  const send = key => post(page, '/api/games', { ...game, key });
  const [a, b] = await Promise.all([send('one-finished-game'), send('one-finished-game')]), again = await send('one-finished-game');
  expect([b.id, again.id, again.rating]).toEqual([a.id, a.id, a.rating]);
  expect(a.rating.games).toBe(1);
  const next = await send('another-finished-game');
  expect(next.id).not.toBe(a.id);
  expect(next.rating.games).toBe(2);
  // Without a key every game is a new one, as before.
  expect((await send()).id).not.toBe((await send()).id);
  expect((await (await page.request.get('/api/games')).json()).games).toHaveLength(4);
});

test('someone sent to log in reads why, starts on the right tab, and can go home or play without an account', async ({ page }) => {
  await page.goto('/play');
  await expect(page).toHaveURL('/login?next=%2Fplay');
  await expect(page.locator('#why')).toHaveText('You need a free account to start a game with a friend. Your friend doesn’t need one.');
  await expect(page.locator('#f-signup')).toBeVisible();
  for (const tab of ['#t-login', '#t-signup']) {
    await page.locator(tab).click();
    await expect(page.getByRole('link', { name: 'Play without an account' })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'CheckBlitz', exact: true })).toHaveAttribute('href', '/');
  await page.goto('/settings');
  await expect(page.locator('#why')).toHaveText('You need a free account to open that page.');
  await page.goto('/login?login=1&next=/gif'); // they pressed "Log in"
  await expect(page.locator('#f-login')).toBeVisible();
  await page.goto('/login');
  await expect(page.locator('#why')).toBeHidden();
  await expect(page.locator('#f-login')).toBeVisible();
  // Someone who has logged in here before gets "Log in".
  await newAccount(page);
  await page.goto('/friends');
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
  await page.context().clearCookies();
  await page.goto('/friends');
  await expect(page.locator('#f-login')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('cb-logged-out', '1')); // the same after "Log out"
  await page.reload();
  await expect(page.locator('#f-login')).toBeVisible();
});

test('whoever makes an account sees the Terms, the privacy policy and the line for under-18s, with Google too', async ({ page }) => {
  await page.goto('/login?signup=1');
  for (const form of ['#f-signup', '#f-google']) {
    if (form === '#f-google') await page.evaluate(() => tab('google')); // where a new Google player picks a username
    const line = page.locator(form + ' .agree');
    await expect(line).toBeVisible();
    await expect(line).toContainText('If you’re under 18, you need a parent’s or legal guardian’s permission.');
    expect(await line.locator('a').evaluateAll(l => l.map(a => a.getAttribute('href')))).toEqual(['/terms', '/privacy']);
  }
  await page.locator('#t-login').click();
  await expect(page.locator('.agree:visible')).toHaveCount(0);
});
