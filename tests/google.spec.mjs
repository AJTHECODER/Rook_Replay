// "Sign in with Google": Google itself can't be reached from here, so the tests put their own button in place of Google's
// and sign its answers with a key made for this run (tests/playwright.config.mjs).
import { createSign, createPrivateKey } from 'node:crypto';
import { test, expect, newAccount, post, PASSWORD } from './helpers.mjs';

const KEY = createPrivateKey({ key: JSON.parse(process.env.TEST_GOOGLE_KEY), format: 'jwk' });
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
let number = 0;
const newGoogle = () => `1${Date.now()}${process.pid}${number++}`; // a Google account's number
function token(sub, nonce, { head = {}, ...change } = {}) {
  const t = Math.floor(Date.now() / 1000);
  const text = b64({ alg: 'RS256', kid: 'test', typ: 'JWT', ...head }) + '.' + b64({ iss: 'https://accounts.google.com', aud: 'test-client', sub, nonce, iat: t, exp: t + 3600, email: 'someone@example.com', name: 'Real Name', ...change });
  return text + '.' + createSign('RSA-SHA256').update(text).sign(KEY).toString('base64url');
}
const info = async page => (await page.request.get('/api/google')).json();
const tokenFor = async (page, sub, change) => token(sub, (await info(page)).nonce, change);
const loggedInAs = async page => (await (await page.request.get('/api/me')).json()).user?.username;
const send = (page, what, data) => page.request.post('/api/google/' + what, { data });
// Google's button, for a browser that is signed in to this Google account.
async function standIn(page, sub) {
  await page.exposeFunction('googleSigns', nonce => token(sub, nonce));
  await page.route('https://accounts.google.com/gsi/client*', route => route.fulfill({ contentType: 'text/javascript', body: `{
    let set; window.google = { accounts: { id: {
      initialize(o) { set = o; },
      renderButton(box, o) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Google: ' + o.text; b.onclick = async () => set.callback({ credential: await googleSigns(set.nonce) }); box.append(b); },
    } } }; }` }));
}
const google = page => page.getByRole('button', { name: /^Google:/ });

test('a new player: Google, a username, and later the same button logs them in', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the site allows 10 sign-ups an hour from one network');
  const sub = newGoogle(), name = 'g' + Date.now().toString(36);
  await standIn(page, sub);
  await page.goto('/login?next=/settings');
  await google(page).click();
  await expect(page.locator('#f-google')).toBeVisible();
  await expect(google(page)).toBeHidden();
  await page.locator('#g-user').fill(name + ' '); // phones add a space after a word
  await page.locator('#f-google button[type=submit]').click();
  await expect(page.locator('#rc-code')).toHaveText(/^[A-Z0-9-]{12,}$/);
  await expect(page.locator('#rc-why')).toContainText('Google account');
  await page.locator('#rc-done').click();
  await page.waitForURL('/settings');
  expect(await loggedInAs(page)).toBe(name);
  // There is no password, and nothing passes for one.
  for (const password of ['none', '', PASSWORD]) expect((await page.request.post('/api/login', { data: { username: name, password } })).status()).toBe(401);
  // Settings: without a password there is nothing to type it in; choosing one brings those forms.
  await expect(page.locator('#g-card')).toContainText('this account has no password');
  await expect(page.locator('#f-name')).toBeHidden();
  expect((await send(page, 'disconnect', { password: 'none' })).status()).toBe(403);
  await google(page).click();
  await page.locator('#g-new').fill(PASSWORD);
  await page.locator('#g-again').fill(PASSWORD);
  await page.locator('#f-first button').click();
  await expect(page.locator('#g-done')).toContainText('Password saved');
  await expect(page.locator('#f-name')).toBeVisible();
  // Again, with nothing kept but the Google account.
  await page.context().clearCookies();
  await page.goto('/login?next=/settings');
  await google(page).click();
  await page.waitForURL('/settings');
  expect(await loggedInAs(page)).toBe(name);
  await page.context().clearCookies();
  await post(page, '/api/login', { username: name, password: PASSWORD });
});

test('someone who already plays here connects Google and keeps the account, then disconnects it', async ({ page }) => {
  const name = await newAccount(page), sub = newGoogle();
  await page.context().clearCookies();
  await standIn(page, sub);
  await page.goto('/login?login=1&next=/settings');
  await google(page).click();
  await page.locator('#g-have').click();
  await page.locator('#k-user').fill(name);
  await page.locator('#k-pass').fill('not-the-password');
  await page.locator('#f-connect button').click();
  await expect(page.locator('#msg')).toHaveText('Wrong username or password.');
  await page.locator('#k-pass').fill(PASSWORD);
  await page.locator('#f-connect button').click();
  await page.waitForURL('/settings');
  expect(await loggedInAs(page)).toBe(name);
  await expect(page.locator('#g-why')).toContainText('Connected.');
  await page.locator('#g-pass').fill(PASSWORD);
  await page.locator('#f-connect button').click();
  await expect(page.locator('#g-done')).toHaveText('Google is disconnected.');
  expect(await (await send(page, 'login', { google: await tokenFor(page, sub) })).json()).toEqual({ ok: true, isNew: true });
  // And connects it again, from Settings.
  await google(page).click();
  await page.locator('#g-pass').fill(PASSWORD);
  await page.locator('#f-connect button').click();
  await expect(page.locator('#g-done')).toHaveText('Google is connected.');
  expect((await (await send(page, 'login', { google: await tokenFor(page, sub) })).json()).user.username).toBe(name);
});

test('only a good token from Google counts, and one Google account has one player', async ({ page, friend }) => {
  const name = await newAccount(page), other = await newAccount(friend), sub = newGoogle();
  const connect = (who, google, password = PASSWORD) => send(who, 'connect', { google, password });
  expect((await connect(page, await tokenFor(page, sub), 'wrong-password')).status()).toBe(403);
  expect((await connect(page, await tokenFor(page, sub))).ok()).toBe(true);
  expect((await connect(friend, await tokenFor(friend, sub))).status()).toBe(409);
  expect((await connect(page, await tokenFor(page, newGoogle()))).status(), 'a second Google account').toBe(409);
  const t = Math.floor(Date.now() / 1000), good = await tokenFor(friend, sub), [head, body, signature] = good.split('.');
  const bad = {
    'for another site': await tokenFor(friend, sub, { aud: 'other-client' }),
    'not from Google': await tokenFor(friend, sub, { iss: 'https://example.com' }),
    'too old': await tokenFor(friend, sub, { iat: t - 7200, exp: t - 3600 }),
    'made for another browser': await tokenFor(page, sub),
    'an unknown key': await tokenFor(friend, sub, { head: { kid: 'other' } }),
    'not signed': `${b64({ alg: 'none' })}.${body}.`,
    'changed after signing': `${head}.${b64({ ...JSON.parse(Buffer.from(body, 'base64url')), sub: newGoogle() })}.${signature}`,
    'nothing': '',
  };
  for (const [what, google] of Object.entries(bad)) expect((await send(friend, 'login', { google })).status(), what).toBe(403);
  expect(await loggedInAs(friend)).toBe(other);
  expect((await send(friend, 'password', { google: good, next: 'another-password' })).status(), 'someone else’s Google account').toBe(403);
  expect((await send(page, 'password', { google: await tokenFor(page, sub), next: 'another-password' })).status(), 'it has a password already').toBe(409);
  expect((await (await send(friend, 'login', { google: good })).json()).user.username).toBe(name);
});

test('the pages with Google’s button let its window answer, and the others stay closed off', async ({ page }) => {
  const headers = async url => (await page.request.get(url)).headers();
  await newAccount(page);
  const settings = await headers('/settings');
  await page.context().clearCookies();
  for (const h of [await headers('/login'), settings]) {
    expect(h['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect(h['cross-origin-embedder-policy']).toBeUndefined();
    expect(h['x-page-version']).toBeUndefined();
  }
  expect((await headers('/board'))['cross-origin-embedder-policy']).toBe('require-corp');
});

test('the log-in page works when Google’s script doesn’t load', async ({ page }) => {
  await page.goto('/login'); // everything outside the private copy is blocked
  await expect(page.locator('#g-box')).toBeHidden();
  await expect(page.locator('#f-login')).toBeVisible();
});
