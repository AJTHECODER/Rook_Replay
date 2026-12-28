// A new password by email (src/reset-email.js). Nothing is really sent: tests/server.mjs keeps the emails.
import { test, expect, newAccount, post, PASSWORD } from './helpers.mjs';
import { cleanEmail, hintOf, resetEmails, resetMode } from '../src/reset-email.js';

let count = 0;
const address = () => `p${Date.now().toString(36)}${process.pid}${count++}@example.com`;
const mailsTo = async (page, to) => (await page.request.get(`http://127.0.0.1:${Number(new URL(test.info().project.use.baseURL).port) + 1000}/?to=${to}`)).json();
const lastMail = async (page, to, n = 1) => { await expect.poll(async () => (await mailsTo(page, to)).length).toBe(n); return (await mailsTo(page, to))[n - 1]; };
const codeIn = mail => mail.text.match(/The code is (\d{6})/)[1];
const linksIn = mail => mail.text.match(/https:\/\/\S+\/reset-password#\S+/g);
const send = (page, what, data) => page.request.post('/api/reset-email/' + what, { data });
const status = async (...a) => (await send(...a)).status();
const loggedInAs = async page => (await (await page.request.get('/api/me')).json()).user?.username;
const mine = async page => (await page.request.get('/api/reset-email/mine')).json();
async function withEmail(page, email) {
  const name = await newAccount(page);
  await post(page, '/api/reset-email/add', { email, password: PASSWORD });
  await post(page, '/api/reset-email/confirm', { code: codeIn((await mailsTo(page, email)).at(-1)) });
  return name;
}

test('adding an address in Settings, then a forgotten password and the link', async ({ page, friend }) => {
  const name = await newAccount(page), email = address();
  await page.goto('/settings');
  await page.locator('#e-mail').fill(email);
  await page.locator('#e-pass').fill('not-the-password');
  await page.locator('#f-email button').click();
  await expect(page.locator('#f-email .msg')).toHaveText('That password is not right.');
  await page.locator('#e-pass').fill(PASSWORD);
  await page.locator('#f-email button').click();
  await expect(page.locator('#e-why')).toContainText('We sent an email to ' + hintOf(email));
  const mail = await lastMail(page, email), code = codeIn(mail);
  expect([mail.from, mail.subject]).toEqual(['CheckBlitz <no-reply@checkblitz.com>', 'Your CheckBlitz code']);
  expect(mail.text).toContain(name);
  await page.reload(); // the page still waits for the code
  await page.locator('#e-code').fill(code === '123456' ? '654321' : '123456');
  await page.locator('#f-digits button[type=submit]').click();
  await expect(page.locator('#f-digits .msg')).toHaveText('That is not the right code.');
  await page.locator('#e-code').fill(code);
  await page.locator('#f-digits button[type=submit]').click();
  await expect(page.locator('#e-done')).toHaveText('Your email address is added.');
  await expect(page.locator('#e-why')).toContainText('Added: ' + hintOf(email));

  // On another device, where nobody is logged in.
  await friend.goto('/login');
  await friend.locator('#forgot-link').click();
  await friend.locator('#m-mail').fill(email.toUpperCase());
  await friend.locator('#f-mail button').click();
  await expect(friend.locator('#m-sent')).toBeVisible();
  const [link] = linksIn(await lastMail(page, email, 2));
  await friend.goto(link);
  await expect(friend.locator('#w-name')).toHaveText(name);
  await friend.locator('#w-pass').fill('a-new-password');
  await friend.locator('#f-reset button').click();
  await friend.waitForURL('/');
  expect(await loggedInAs(friend)).toBe(name);
  expect(await loggedInAs(page), 'the other device is logged out').toBeUndefined();
  expect((await page.request.post('/api/login', { data: { username: name, password: PASSWORD } })).status()).toBe(401);
  await post(page, '/api/login', { username: name, password: 'a-new-password' });

  // The link is used up, also on a device where someone is logged in, and the page offers a new one.
  await page.goto(link);
  await expect(page.locator('#msg')).toContainText('This link doesn’t work any more.');
  await expect(page.locator('#f-mail')).toBeVisible();
  // Removing the address.
  await page.goto('/settings');
  await page.locator('#e-off').fill('a-new-password');
  await page.locator('#f-unmail button').click();
  await expect(page.locator('#e-done')).toHaveText('The address is removed.');
  await expect(page.locator('#f-email')).toBeVisible();
});

test('a friend who played without an account keeps the game after a new password by email', async ({ page, friend }) => {
  const email = address(), name = await withEmail(page, email);
  await post(page, '/api/logout');
  await newAccount(friend);
  const { id } = await post(friend, '/api/online', { variant: 'standard', color: 'white', minutes: 5, increment: 0 });
  await page.goto('/play/' + id);
  await page.locator('#b-join').click();
  await expect.poll(async () => (await (await friend.request.get('/api/online/' + id)).json()).status).toBe('active');
  // Wrong tries on this network, too many of them.
  for (let i = 0; i < 11; i++) await page.request.post('/api/login', { data: { username: name, password: 'wrong-' + i } });
  expect((await page.request.post('/api/login', { data: { username: name, password: PASSWORD } })).status()).toBe(429);
  await send(page, 'forgot', { email });
  const [link] = linksIn(await lastMail(page, email, 2));
  // The first request gets lost: the page tries again by itself.
  let lost = 0;
  await page.route('**/api/reset-email/look', r => lost++ ? r.fallback() : r.abort());
  await page.goto(link);
  await expect(page.locator('#w-name')).toHaveText(name);
  await page.locator('#w-pass').fill('a-new-password');
  await page.locator('#f-reset button').click();
  await page.waitForURL('/');
  const g = await (await page.request.get('/api/online/' + id)).json();
  expect([g.you, g.black]).toEqual(['black', name]);
  await post(page, '/api/login', { username: name, password: 'a-new-password' }); // no wait any more
});

test.describe('the server', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chrome', 'the same in every browser'));

  test('the log-in page never tells whether an address has an account', async ({ page }) => {
    const known = address(), unknown = address();
    await withEmail(page, known);
    const answers = [];
    for (const email of [known, unknown]) for (let i = 0; i < 4; i++) { const r = await send(page, 'forgot', { email }); answers.push([r.status(), await r.text()]); }
    expect(answers.slice(0, 4)).toEqual(answers.slice(4));
    expect(answers.map(a => a[0]).slice(0, 4), 'three links an hour').toEqual([200, 200, 200, 429]);
    await lastMail(page, known, 4);
    expect(await mailsTo(page, unknown)).toEqual([]);
  });

  test('a link stops working when it is used or the password or the address changes', async ({ page }) => {
    const email = address(), name = await withEmail(page, email);
    const link = async n => { await send(page, 'forgot', { email }); return linksIn(await lastMail(page, email, n))[0].split('#')[1]; };
    const first = await link(2);
    expect(await status(page, 'look', { token: 'x' })).toBe(410);
    expect(await status(page, 'reset', { token: first, password: 'short' })).toBe(400);
    await post(page, '/api/password', { current: PASSWORD, next: 'password-number-2' });
    expect(await status(page, 'reset', { token: first, password: 'password-number-3' }), 'after a new password').toBe(410);
    const second = await link(3);
    const both = await Promise.all([1, 2].map(i => status(page, 'reset', { token: second, password: 'both-at-once-' + i })));
    expect(both.sort(), 'the same link twice at once').toEqual([200, 410]);
    expect(await loggedInAs(page)).toBe(name);
    const third = await link(4);
    const now = (await page.request.post('/api/login', { data: { username: name, password: 'both-at-once-1' } })).ok() ? 'both-at-once-1' : 'both-at-once-2';
    await post(page, '/api/reset-email/remove', { password: now });
    expect(await status(page, 'reset', { token: third, password: 'password-number-4' }), 'after the address is removed').toBe(410);
    await send(page, 'forgot', { email });
    expect(await mine(page)).toEqual({ on: true, hint: '', waiting: '' });
  });

  test('a code has five tries, and only its own player can use it', async ({ page, friend }) => {
    const email = address();
    await newAccount(page); await newAccount(friend);
    expect(await status(page, 'add', { email, password: 'not-the-password' })).toBe(403);
    expect(await status(page, 'add', { email: 'nonsense', password: PASSWORD })).toBe(400);
    await post(page, '/api/reset-email/add', { email, password: PASSWORD });
    const code = codeIn(await lastMail(page, email)), wrong = code === '000000' ? '000001' : '000000';
    expect(await status(friend, 'confirm', { code })).toBe(410);
    for (const s of [403, 403, 403, 403, 410]) expect(await status(page, 'confirm', { code: wrong })).toBe(s);
    expect(await status(page, 'confirm', { code }), 'the right one, too late').toBe(410);
    expect(await mine(page)).toEqual({ on: true, hint: '', waiting: '' });
    const refused = await send(page, 'add', { email: 'refused' + address(), password: PASSWORD });
    expect([refused.status(), (await refused.json()).error]).toEqual([400, 'We couldn’t send an email to that address. Please check it.']);
    expect((await mine(page)).waiting).toBe('');
    const full = await send(page, 'add', { email: 'full' + address(), password: PASSWORD });
    expect([full.status(), (await full.json()).error]).toEqual([503, 'We can’t send emails right now. Please try again later.']);
    const busy = 'busy' + address();
    expect(await status(page, 'add', { email: busy, password: PASSWORD }), 'a second try after a busy moment').toBe(200);
    expect(await mailsTo(page, busy)).toHaveLength(1);
  });

  test('one player gets five codes a day', async ({ page }) => {
    await newAccount(page);
    const email = address();
    for (const s of [200, 200, 200, 200, 200, 429]) expect(await status(page, 'add', { email, password: PASSWORD })).toBe(s);
    expect(await mailsTo(page, email)).toHaveLength(5);
  });

  test('brothers and sisters can share a parent’s address, and the address itself is not saved', async ({ page, friend }) => {
    const email = address(), names = [await withEmail(page, email), await withEmail(friend, email)];
    await send(page, 'forgot', { email });
    const mail = await lastMail(page, email, 3), links = linksIn(mail);
    expect(links).toHaveLength(2);
    for (const l of links) names.splice(names.indexOf((await (await send(page, 'look', { token: l.split('#')[1] })).json()).username), 1);
    expect(names).toEqual([]);
    // The whole private database, through the site's own backup.
    const admin = page; await newAccount(admin, { admin: true });
    let st; do st = await post(admin, '/api/admin/backups/step'); while (!st.done);
    let all = ''; for (let i = 0; i < st.chunk; i++) all += await (await admin.request.get(`/api/admin/backups/${st.id}/${i}`)).text();
    expect(all).toContain(hintOf(email));
    expect(all).not.toContain(email);
    expect(all).not.toMatch(/"table":"(email_codes|reset_links)"/);
    // Deleting an account takes its address along.
    const id = (await (await friend.request.get('/api/me')).json()).user.id;
    expect((await admin.request.delete('/api/admin/users/' + id)).ok()).toBe(true);
    await send(page, 'forgot', { email });
    expect(linksIn(await lastMail(page, email, 4))).toHaveLength(1);
  });

  test('which addresses are fine, and when it is switched on', () => {
    expect(cleanEmail(' Pat.Smith+chess@Mail.Example.com ')).toBe('pat.smith+chess@mail.example.com');
    for (const bad of ['', 'a', 'a@b', 'a@b.', 'a b@c.com', 'a@b.com,c@d.com', 'a@b.com\nBcc: c@d.com', '<a@b.com>', 'mi\u212Ae@example.com', 'a@ex\u00e4mple.com', 'a'.repeat(120) + '@b.com']) expect(cleanEmail(bad), bad).toBe('');
    expect(hintOf('pat@example.com')).toBe('p•••@example.com');
    const RESEND_API_KEY = 're_x';
    expect(['', 'yes', 'test', 'on'].map(RESET_EMAILS => resetMode({ RESET_EMAILS, RESEND_API_KEY }))).toEqual(['', '', 'test', 'on']);
    expect(resetMode({ RESET_EMAILS: 'on' }), 'no key').toBe('');
  });

  test('when the emails of the day are used up, the log-in page says so', async () => {
    const forgot = async n => {
      const DB = { prepare: () => ({ bind: () => ({ first: async () => ({ n }) }) }) }, later = [];
      const api = resetEmails({ now: Date.now, json: j => j, err: (text, status) => ({ text, status }), readJson: async () => ({ email: 'pat@example.com' }), shortHash: async s => s, countTry: async () => [1], networkOf: () => 'home', logError: async () => {} });
      return [await api({ method: 'POST' }, { RESET_EMAILS: 'on', RESEND_API_KEY: 're_x', DB }, '/api/reset-email/forgot', async () => null, w => later.push(w)), later.length];
    };
    expect(await forgot(94)).toEqual([{ ok: true }, 1]);
    expect(await forgot(95)).toEqual([{ text: 'We can’t send any more emails today. Please use your recovery code, or try again tomorrow.', status: 503 }, 0]);
  });

  test('the privacy policy tells about it', async ({ page }) => {
    const text = await (await page.request.get('/privacy')).text();
    expect(text).toContain('An email address for a forgotten password');
    expect(text).toContain('Resend, a company in the United States');
    expect(text).not.toContain('We don\'t ask for or keep your real name, email address');
    expect(text).not.toContain('<!--mail');
  });
});
