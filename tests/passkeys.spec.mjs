// Logging in with a passkey. In Chrome a stand-in for the fingerprint reader goes through the pages; the answers of a device
// that cheats are made here with keys of our own, and only go to the site's API.
import { createHash, createSign, generateKeyPairSync, randomBytes } from 'node:crypto';
import { test, expect, newAccount, post, PASSWORD } from './helpers.mjs';

const loggedInAs = async page => (await (await page.request.get('/api/me')).json()).user?.username;
const send = (page, what, data = {}) => page.request.post('/api/passkey/' + what, { data });
const mine = async page => (await (await page.request.get('/api/passkey/mine')).json()).keys;
const sha = d => createHash('sha256').update(d).digest();

// ------------------------------------------------------------ a device made here
function device(rsa = false) {
  const { privateKey, publicKey } = rsa ? generateKeyPairSync('rsa', { modulusLength: 2048 }) : generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const id = randomBytes(16), spki = publicKey.export({ format: 'der', type: 'spki' });
  let uses = 0, player;
  const parts = (type, ask, o) => ({
    client: Buffer.from(JSON.stringify({ type, challenge: ask.challenge, origin: 'https://localhost:' + (process.env.TEST_PORT || 8799), crossOrigin: false, ...o.client })),
    head: n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return Buffer.concat([sha(o.host || ask.rpId), Buffer.from([o.flags ?? (type === 'webauthn.create' ? 0x45 : 0x05)]), b]); },
  });
  return {
    id: id.toString('base64url'),
    make(ask, o = {}) {
      player = ask.player;
      const { client, head } = parts('webauthn.create', ask, o);
      const auth = Buffer.concat([head(0), Buffer.alloc(16), Buffer.from([0, id.length]), id, Buffer.from([0xa0])]);
      return { client: client.toString('base64url'), auth: auth.toString('base64url'), key: spki.toString('base64url'), alg: rsa ? -257 : -7, ...o.send };
    },
    use(ask, o = {}) {
      const { client, head } = parts('webauthn.get', ask, o), auth = head(o.uses ?? ++uses);
      const signature = createSign('SHA256').update(Buffer.concat([auth, sha(client)])).sign(privateKey);
      return { id: this.id, client: client.toString('base64url'), auth: auth.toString('base64url'), signature: signature.toString('base64url'), player, ...o.send };
    },
  };
}
const start = async page => (await send(page, 'start')).json();
const startAdding = page => post(page, '/api/passkey/new', { password: PASSWORD });

for (const rsa of [false, true]) test(`a passkey logs its player in (${rsa ? 'RS256, as on Windows' : 'ES256'})`, async ({ page, friend }) => {
  const name = await newAccount(page), d = device(rsa);
  await post(page, '/api/passkey/add', d.make(await startAdding(page)));
  expect(await mine(page)).toHaveLength(1);
  // Signatures differ in length from one to the next, so a few in a row.
  for (let i = 0; i < 4; i++) { const r = await send(friend, 'login', d.use(await start(friend))); expect(r.status(), await r.text()).toBe(200); }
  expect(await loggedInAs(friend)).toBe(name);
});

test('only the right device, asked by this browser just now, gets in', async ({ page, friend }) => {
  const name = await newAccount(page), d = device(), other = device();
  await post(page, '/api/passkey/add', d.make(await startAdding(page)));
  await page.context().clearCookies();
  const first = d.use(await start(page));
  await post(page, '/api/passkey/login', first);
  await page.context().clearCookies();
  const no = async (what, answer, who = page) => { const r = await send(who, 'login', await answer(await start(who))); expect(r.status(), what).toBe(403); expect(await loggedInAs(who), what).toBeUndefined(); };
  await no('an answer used before', () => first);
  await no('another page', a => d.use(a, { client: { origin: 'https://example.com' } }));
  await no('inside another page', a => d.use(a, { client: { crossOrigin: true } }));
  await no('another address', a => d.use(a, { host: 'example.com' }));
  await no('the answer for a new passkey', a => d.use(a, { client: { type: 'webauthn.create' } }));
  await no('nobody checked', a => d.use(a, { flags: 0x01 }));
  await no('another key', a => ({ ...other.use(a), id: d.id, player: undefined }));
  await no('another player', a => d.use(a, { send: { player: 'AAAA' } }));
  await no('a count that went back', a => d.use(a, { uses: 1 }));
  await no('changed after signing', a => { const x = d.use(a), auth = Buffer.from(x.auth, 'base64url'); auth[36] ^= 1; return { ...x, auth: auth.toString('base64url') }; });
  await no('no signature', a => d.use(a, { send: { signature: '' } }));
  await no('nonsense', () => ({ id: 5, client: '{}', auth: null }));
  await no('asked in another browser', async () => d.use(await start(friend)));
  const unknown = await send(page, 'login', other.use(await start(page)));
  expect(await unknown.json()).toMatchObject({ unknown: true });
  // The same question can't be answered twice, not even at the same moment.
  const ask = await start(page), answers = [d.use(ask), d.use(ask), d.use(ask)];
  const statuses = await Promise.all(answers.map(async x => (await send(page, 'login', x)).status()));
  expect(statuses.filter(s => s === 200)).toHaveLength(1);
  expect(await loggedInAs(page)).toBe(name);
});

test('adding and removing one takes the password, and only for your own account', async ({ page, friend }) => {
  const name = await newAccount(page), d = device();
  expect((await send(page, 'new', { password: 'not-the-password' })).status()).toBe(403);
  expect((await send(page, 'add', d.make({ challenge: 'AAAA', rpId: 'localhost' }))).status(), 'never asked').toBe(403);
  for (const o of [{ flags: 0x41 }, { flags: 0x05 }, { host: 'example.com' }, { client: { origin: 'https://example.com' } }, { send: { alg: -8 } }, { send: { key: 'AAAA' } }])
    expect((await send(page, 'add', d.make(await startAdding(page), o))).status(), JSON.stringify(o)).toBe(403);
  await post(page, '/api/passkey/add', d.make(await startAdding(page)));
  expect((await startAdding(page)).have).toEqual([d.id]);
  await newAccount(friend);
  expect((await send(friend, 'add', d.make(await startAdding(friend)))).status(), 'the same passkey for two players').toBe(409);
  await post(friend, '/api/passkey/remove', { id: d.id, password: PASSWORD });
  expect(await mine(page), 'someone else’s stays').toHaveLength(1);
  expect((await send(page, 'remove', { id: d.id, password: 'not-the-password' })).status()).toBe(403);
  await post(page, '/api/passkey/remove', { id: d.id, password: PASSWORD });
  expect(await mine(page)).toHaveLength(0);
  await page.context().clearCookies();
  expect((await send(page, 'login', d.use(await start(page)))).status()).toBe(403);
  for (const what of ['new', 'add', 'remove']) expect((await send(page, what)).status(), what).toBe(401);
  await post(page, '/api/login', { username: name, password: PASSWORD });
});

test('ten passkeys at most', async ({ page }) => {
  await newAccount(page);
  for (let i = 0; i < 10; i++) await post(page, '/api/passkey/add', device().make(await startAdding(page)));
  expect((await send(page, 'new', { password: PASSWORD })).status()).toBe(409);
});

// ------------------------------------------------------------ the pages
test('add one in Settings, log in with it, and remove it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chrome has a stand-in for the fingerprint reader');
  const name = await newAccount(page), cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const addOne = async () => {
    await page.locator('#k-new').click();
    await page.locator('#k-pass').fill(PASSWORD);
    await page.locator('#f-key button[type=submit]').click();
  };
  await page.goto('/settings');
  await page.locator('#k-new').click();
  await page.locator('#k-pass').fill('not-the-password');
  await page.locator('#f-key button[type=submit]').click();
  await expect(page.locator('#f-key .msg')).toHaveText('That password is not right.');
  await page.locator('#k-back').click();
  await addOne();
  await expect(page.locator('#k-done')).toContainText('Done.');
  await expect(page.locator('#k-list li')).toHaveCount(1);
  await expect(page.locator('#k-list')).toContainText('not used yet');
  await addOne();
  await expect(page.locator('#k-done')).toHaveText('This device already has a passkey for your account.');

  await page.context().clearCookies();
  await page.goto('/login?login=1&next=/settings');
  await page.locator('#p-go').click();
  await page.waitForURL('/settings');
  expect(await loggedInAs(page)).toBe(name);
  await expect(page.locator('#k-list')).toContainText('last used');

  await page.locator('#k-list button').click();
  await page.locator('#k-pass').fill(PASSWORD);
  await page.locator('#f-key button[type=submit]').click();
  await expect(page.locator('#k-done')).toContainText('removed');
  await expect(page.locator('#k-list li')).toHaveCount(0);

  // The device still has it, but it opens nothing any more; the password does.
  await page.context().clearCookies();
  await page.goto('/login?login=1&next=/settings');
  await page.locator('#p-go').click();
  await expect(page.locator('#msg')).toContainText('doesn’t belong to a CheckBlitz account any more');
  await cdp.send('WebAuthn.clearCredentials', { authenticatorId });
  await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
  await expect(page.locator('#p-go')).toBeEnabled();
  await page.locator('#l-user').fill(name);
  await page.locator('#l-pass').fill(PASSWORD);
  await page.locator('#f-login button[type=submit]').click();
  await page.waitForURL('/settings');
});

test('without passkeys in the browser, the log-in page is as before', async ({ page }) => {
  await page.addInitScript(() => { delete window.PublicKeyCredential; });
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#p-go')).toBeHidden();
  await expect(page.locator('#f-login button[type=submit]')).toBeVisible();
});
