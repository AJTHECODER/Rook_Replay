// "It's your move" alerts. The test stands in for the browser maker's server that passes notifications on.
import { createServer } from 'node:http';
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { test, crowdTest, expect, newAccount, post, tap, PASSWORD } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const u = b => Buffer.from(b).toString('base64url');
// A browser that can be sent notifications: got() is what has arrived, decrypted as a browser does it (RFC 8291).
async function pushServer() {
  const got = [];
  const server = createServer(async (req, res) => { const parts = []; for await (const p of req) parts.push(p); got.push({ path: req.url, headers: req.headers, body: Buffer.concat(parts) }); res.writeHead(201).end(); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    close: () => server.close(),
    device() {
      const ecdh = createECDH('prime256v1'), pub = ecdh.generateKeys(), auth = randomBytes(16), path = '/push/' + u(randomBytes(12));
      const open = ({ body, headers }) => {
        const salt = body.subarray(0, 16), key = body.subarray(21, 21 + body[20]), sealed = body.subarray(21 + body[20]);
        const secret = hkdfSync('sha256', ecdh.computeSecret(key), auth, Buffer.concat([Buffer.from('WebPush: info\0'), pub, key]), 32);
        const d = createDecipheriv('aes-128-gcm', Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: aes128gcm\0', 16)), Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: nonce\0', 12)));
        d.setAuthTag(sealed.subarray(-16));
        const text = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]);
        return { headers, text: text.subarray(0, -1).toString() };
      };
      return { sub: { endpoint: base + path, keys: { p256dh: u(pub), auth: u(auth) } }, got: () => got.filter(m => m.path === path).map(open) };
    },
  };
}
// A game without a clock (unless said) that `white` made and `black` joined.
async function start(white, black, minutes = 0) {
  const { id } = await post(white, '/api/online', { minutes, increment: 0, variant: 'standard', color: 'white' });
  let ver = (await post(black, `/api/online/${id}/join`)).ver;
  return { id, move: async (who, uci) => { ({ ver } = await post(who, `/api/online/${id}/move`, { uci, ver })); } };
}

test('what is sent is encrypted as the standard’s own example', async () => {
  const { encryptPush, unb64u, b64u } = await loadSrc('web-push.js'), P = { name: 'ECDH', namedCurve: 'P-256' };
  const pub = unb64u('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  const jwk = { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)) };
  const pair = { publicKey: await crypto.subtle.importKey('jwk', jwk, P, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, P, true, ['deriveBits']) };
  const sent = await encryptPush('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', { salt: unb64u('DGv6ra1nlYgDCS1FRnbzlw'), pair });
  expect(b64u(sent)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

crowdTest('an alert goes to a player who is away, and to nobody who is looking, quick, logged out or has blocked the other', async ({ crowd }) => {
  crowdTest.setTimeout(120_000);
  const server = await pushServer(), [host, away, looking, quick, out, blocker, off, joiner] = await crowd(8);
  const on = async p => { const d = server.device(); await post(p, '/api/push/turns-on', d.sub); return d; };
  const dev = {};
  for (const [name, p] of Object.entries({ host, away, looking, quick, out, blocker, off })) dev[name] = await on(p);
  await post(off, '/api/push/turns-off', { endpoint: dev.off.sub.endpoint });
  const g = {};
  for (const [name, p] of Object.entries({ away, looking, quick, out, blocker, off })) g[name] = await start(host, p);
  await post(out, '/api/logout');
  await post(blocker, '/api/friends', { name: host.name, action: 'block' });
  // The host's link is used while the host is away: with White, the host goes first.
  const link = await start(host, joiner);
  const see = (p, id, now = '&s=1') => p.request.get(`/api/online/${id}?ver=-1${now}`);
  // `away` had the game open until just now, and closing the page said so.
  await see(away, g.away.id); await post(away, `/api/online/${g.away.id}/away`);
  await see(looking, g.looking.id);
  for (const x of Object.values(g)) await x.move(host, 'e2e4');
  await g.quick.move(quick, 'e7e5'); await g.quick.move(host, 'g1f3'); await g.quick.move(quick, 'b8c6');
  await host.waitForTimeout(8000); await see(looking, g.looking.id);
  expect(dev.away.got(), 'not straight away').toHaveLength(0);
  await expect.poll(() => dev.away.got().length, { timeout: 25_000 }).toBe(1);
  await host.waitForTimeout(3000);
  const [m] = dev.away.got();
  expect(JSON.parse(m.text)).toEqual({ kind: 'turn', game: g.away.id, start: false }); // no name and no move
  expect(m.headers).toMatchObject({ 'content-encoding': 'aes128gcm', urgency: 'high', topic: g.away.id, ttl: '86400', authorization: expect.stringMatching(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/) });
  for (const name of ['looking', 'quick', 'out', 'blocker', 'off']) expect(dev[name].got(), name).toHaveLength(0);
  const toHost = dev.host.got().map(x => JSON.parse(x.text));
  expect(toHost).toContainEqual({ kind: 'turn', game: link.id, start: true });
  expect(toHost).toContainEqual({ kind: 'turn', game: g.quick.id, start: false }); // the host didn't come back to that one
  // Logging in again on the same device brings the alerts back; for someone else on it they stay off.
  const state = p => post(p, '/api/push/state', { endpoint: dev.out.sub.endpoint });
  await post(out, '/api/login', { username: out.name, password: PASSWORD });
  expect(await state(out)).toEqual({ daily: false, turns: true, other: false });
  expect(await state(host)).toEqual({ daily: false, turns: false, other: true });
  server.close();
});

crowdTest('a rematch tells the player who goes first, and a second move in a game with a clock gets its own alert', async ({ crowd, browserName }) => {
  crowdTest.skip(browserName !== 'chromium', 'only about the server');
  crowdTest.setTimeout(120_000);
  const server = await pushServer(), [host, away] = await crowd(2), dev = server.device();
  await post(away, '/api/push/turns-on', dev.sub);
  const sent = game => dev.got().map(x => JSON.parse(x.text)).filter(x => x.game === game), soon = { timeout: 25_000 };
  const old = await start(host, away), clock = await start(host, away, 10);
  await old.move(host, 'e2e4'); await old.move(away, 'e7e5'); await post(host, `/api/online/${old.id}/resign`);
  const { id } = await post(host, `/api/online/${old.id}/rematch`); // the colours change: `away` has White
  await clock.move(host, 'e2e4');
  await expect.poll(() => sent(id), soon).toEqual([{ kind: 'turn', game: id, start: true }]);
  await expect.poll(() => sent(clock.id).length, soon).toBe(1);
  await clock.move(away, 'e7e5'); await clock.move(host, 'g1f3');
  await expect.poll(() => sent(clock.id).length, soon).toBe(2);
  server.close();
});

// The browser's part of notifications, which test browsers don't have.
const fakeBrowser = ({ sub, answer }) => {
  let has = JSON.parse(localStorage.getItem('test-sub') || 'null'), permission = localStorage.getItem('test-permission') || 'default';
  const wrap = s => s && { endpoint: s.endpoint, toJSON: () => s, unsubscribe: async () => { has = null; localStorage.removeItem('test-sub'); return true; } };
  const reg = { getNotifications: async () => [], pushManager: { getSubscription: async () => wrap(has), subscribe: async () => { has = sub; localStorage.setItem('test-sub', JSON.stringify(sub)); return wrap(sub); } } };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg, controller: null, addEventListener() {} } });
  window.PushManager = window.PushManager || function () {};
  window.Notification = { get permission() { return permission; }, requestPermission: async () => { permission = answer; localStorage.setItem('test-permission', answer); return answer; } };
};
test('a waiting player is asked, turns alerts on, and turns them off in Settings', async ({ page, friend }) => {
  const server = await pushServer(), { sub } = server.device();
  await page.addInitScript(fakeBrowser, { sub, answer: 'granted' });
  await newAccount(page); await newAccount(friend);
  const g = await start(page, friend);
  await page.goto('/play/' + g.id);
  await expect(page.locator('#status-text')).toHaveText('Your move');
  await expect(page.locator('#alerts')).toBeHidden(); // not on your own move
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#alerts')).toContainText('Get an alert when it’s your move?');
  await page.locator('#alerts-yes').click();
  await expect(page.locator('#alerts')).toContainText('Alerts are on');
  await post(friend, `/api/online/${g.id}/move`, { uci: 'e7e5', ver: (await (await friend.request.get('/api/online/' + g.id)).json()).ver });
  await expect(page.locator('#status-text')).toHaveText('Your move');
  await expect(page.locator('#alerts')).toBeHidden();
  await tap(page, 'g1', 'f3');
  await expect(page.locator('#status-text')).toContainText('Waiting for');
  await page.goto('/settings');
  const card = page.locator('#alerts');
  await expect(card.locator('.now')).toHaveText('On for this device.');
  await card.locator('.go').click();
  await expect(card.locator('.now')).toHaveText('Off for this device.');
  expect(await page.evaluate(() => localStorage.getItem('test-sub')), 'the browser’s address is given up').toBeNull();
  // The daily reminder has its own switch.
  await page.goto('/puzzles?mode=daily');
  await expect(page.locator('#remind-btn')).toHaveText('🔔 Remind me every day');
  await page.locator('#remind-btn').click();
  await expect(page.locator('#remind-btn')).toHaveText('🔕 Stop daily reminders');
  await page.goto('/settings');
  await expect(card.locator('.now')).toHaveText('Off for this device.');
  server.close();
});

test('alerts that were turned on in Settings come back after logging in again, also after an earlier “Not now”', async ({ page }) => {
  const server = await pushServer(), { sub } = server.device();
  await page.addInitScript(fakeBrowser, { sub, answer: 'granted' });
  const name = await newAccount(page);
  await page.goto('/settings');
  await page.evaluate(() => localStorage.setItem('cb-turn-alerts', 'no'));
  await page.locator('#alerts .go').click();
  await expect(page.locator('#alerts .now')).toHaveText('On for this device.');
  await post(page, '/api/logout');
  await page.goto('/login?login=1');
  await page.locator('#l-user').fill(name); await page.locator('#l-pass').fill(PASSWORD);
  const told = [];
  await page.route('**/api/push/state', async route => { const r = await route.fetch(); told.push(await r.json()); await route.fulfill({ response: r }); });
  await page.locator('#f-login button[type=submit]').click();
  await expect.poll(() => told[0]).toEqual({ daily: false, turns: true, other: false });
  server.close();
});

test('“Not now” is remembered, and a blocked browser is told what to do', async ({ page, friend }) => {
  const server = await pushServer();
  await page.addInitScript(fakeBrowser, { sub: server.device().sub, answer: 'denied' });
  await newAccount(page); await newAccount(friend);
  const { id } = await start(page, friend);
  await page.goto('/play/' + id);
  await tap(page, 'e2', 'e4');
  await page.locator('#alerts-no').click();
  await expect(page.locator('#alerts')).toBeHidden();
  const looked = page.waitForResponse(r => r.url().includes('/api/online/' + id));
  await page.reload(); await looked;
  await expect(page.locator('#status-text')).toContainText('Waiting for');
  await expect(page.locator('#alerts')).toBeHidden();
  await page.goto('/settings');
  await page.locator('#alerts .go').click();
  await expect(page.locator('#alerts .msg')).toContainText('blocked in this browser');
  server.close();
});

test.describe('on an iPhone, outside the Home Screen', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 844 } });
  test('the player is told to add CheckBlitz there first', async ({ page }) => {
    await page.addInitScript(() => { delete window.PushManager; });
    await newAccount(page);
    const { id } = await post(page, '/api/online', { minutes: 0, increment: 0, variant: 'standard', color: 'white' });
    await page.goto('/play/' + id);
    await expect(page.locator('#alerts')).toContainText('only works from your Home Screen');
    await page.locator('#alerts-yes').click();
    await expect(page.locator('#install-sheet')).toContainText('Add to Home Screen');
    await page.goto('/settings');
    await expect(page.locator('#alerts .now')).toContainText('only works when CheckBlitz is on your Home Screen');
  });
});
