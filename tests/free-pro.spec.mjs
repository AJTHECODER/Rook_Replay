// Pro free for everyone, for now (PRO_FREE in wrangler.jsonc). The other tests run with payments on, which ends it, so these
// have a private copy of their own: as the live site is while Pro is free.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, newAccount, post, asGuest } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const DAY = 86400000, PORT = (Number(process.env.TEST_PORT) || 8799) + 50, URL_ = `https://localhost:${PORT}`;
test.skip(() => test.info().project.name !== 'chrome', 'once is enough: nothing here depends on the browser');

test('days of their own are kept while Pro is free, and move on once when that ends', async () => {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite'), db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE pro_free (id INTEGER PRIMARY KEY, since INTEGER NOT NULL); CREATE TABLE pro_plans (user_id INTEGER PRIMARY KEY, pro_until INTEGER);
    CREATE TABLE pro_trials (user_id INTEGER PRIMARY KEY, started_at INTEGER, ends_at INTEGER); CREATE TABLE pro_payments (payment_id TEXT, until_at INTEGER);
    CREATE TABLE notices (id INTEGER PRIMARY KEY, user_id INTEGER, kind TEXT, title TEXT, body TEXT, created_at INTEGER, seen_at INTEGER)`);
  const stmt = (sql, a = []) => { const go = () => db.prepare(sql).all(Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v]))); return { bind: (...b) => stmt(sql, b), first: async () => go()[0] || null, run: async () => go(), go }; };
  const env = { DB: { prepare: sql => stmt(sql), batch: async list => list.map(s => s.go()) } };
  const { proClock, freeNotice } = await loadSrc('free-pro.js'), T = 1000 * DAY, until = () => db.prepare('SELECT pro_until AS u FROM pro_plans ORDER BY user_id').all().map(r => r.u / DAY);
  // 1: a week that began yesterday. 2: long over. 3: a code for ten years.
  db.exec(`INSERT INTO pro_plans VALUES (1, ${T + 6 * DAY}), (2, ${T - 5 * DAY}), (3, ${T + 3650 * DAY}); INSERT INTO pro_trials VALUES (1, ${T - DAY}, ${T + 6 * DAY}), (2, ${T - 12 * DAY}, ${T - 5 * DAY})`);
  expect(await proClock(env, false, T)).toBe(null);
  expect(await proClock(env, true, T)).toBe(T);
  expect(await proClock(env, true, T + 40 * DAY)).toBe(T); // it stands still
  await freeNotice(env, 1, T);
  await Promise.all([proClock(env, false, T + 60 * DAY), proClock(env, false, T + 60 * DAY)]);
  expect(await proClock(env, false, T + 90 * DAY)).toBe(null);
  expect(until()).toEqual([1066, 995, 4710]);
  expect(db.prepare('SELECT started_at, ends_at FROM pro_trials ORDER BY user_id').all().map(r => [r.started_at / DAY, r.ends_at / DAY])).toEqual([[1059, 1066], [988, 995]]);
  expect(db.prepare('SELECT COUNT(*) AS n FROM notices WHERE seen_at IS NULL').get().n).toBe(0); // no longer true
});

test.describe('on the site', () => {
  test.use({ baseURL: URL_ });
  let server;
  test.beforeAll(async () => {
    test.setTimeout(120_000);
    server = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url)), String(PORT)], { env: { ...process.env, TEST_NO_PAYMENTS: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
    const { request } = await import('@playwright/test'), ask = await request.newContext({ ignoreHTTPSErrors: true });
    await expect.poll(() => ask.get(URL_ + '/').then(r => r.status(), () => 0), { timeout: 90_000 }).toBe(200);
    await ask.dispose();
  });
  test.afterAll(async () => { server.kill('SIGTERM'); await new Promise(ok => server.once('exit', ok)); });

  test('the switch is on in wrangler.jsonc, and a player whose week is over has all of Pro', async ({ page }) => {
    expect(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')).toContain('"PRO_FREE": "on"');
    await newAccount(page, { free: true });
    for (let i = 0; i < 17; i++) await post(page, '/api/quota', { kind: 'puzzle', ref: 'p' + i }); // Free has 15 a day
    expect((await post(page, '/api/mates', { ids: ['bishop-knight'] })).done).toEqual(['bishop-knight']); // only for Pro
    expect(await (await page.request.get('/api/plan')).json()).toMatchObject({ pro: true, free: true, trial: false, pro_until: null, saved: 0, payments: null });

    await page.goto('/other');
    const bar = page.locator('#cb-notice');
    await expect(bar).toContainText('⭐ Pro is free for everyone for now');
    await expect(bar).toContainText('Later on, Pro will cost money');
    await expect(page.locator('#ub-pro-d')).toHaveText('Free for everyone for now');
    await expect(page.locator('#ub-probadge')).toHaveText('⭐ PRO');
    await bar.getByRole('link', { name: 'See what Pro gives' }).click();
    await page.waitForURL('**/pro');
    await expect.poll(async () => (await (await page.request.get('/api/me')).json()).user.notice).toBe(null);
    await expect(page.locator('#me-status')).toContainText('Free for everyone for now.');
    await expect(page.locator('.now')).toContainText('Pro is free for everyone for now');
    await expect(page.locator('#price-card')).toContainText('You pay nothing now.');
    await expect(page.locator('body')).not.toContainText('7 days of Pro free');
    await expect(page.locator('#buy-card')).toBeHidden();
    await page.goto('/other', { waitUntil: 'networkidle' });
    await expect(bar).toHaveCount(0); // once is enough
  });

  test('days from a code are saved for later', async ({ page, friend }) => {
    await newAccount(friend, { admin: true });
    const { codes: [code] } = await post(friend, '/api/admin/pro-codes', { count: 1, days: 30 });
    await newAccount(page); // its free week isn’t among the 30 days
    await page.goto('/pro');
    await page.locator('#code').fill(code);
    await page.getByRole('button', { name: 'Activate' }).click();
    await expect(page.locator('#msg')).toHaveText('⭐ 30 days of Pro saved. They start when Pro stops being free for everyone.');
    await expect(page.locator('#me-status')).toContainText('You also have 30 days of your own, saved for later.');
  });

  test('visitors keep their limits, and the pages say what is true', async ({ page }) => {
    await asGuest(page);
    expect((await page.request.get('/api/plan')).status()).toBe(401);
    await page.goto('/pro');
    await expect(page.locator('.now')).toContainText('All you need is a free account');
    await expect(page.locator('#price-card')).toContainText('₹99');
    await page.goto('/terms');
    await expect(page.locator('body')).toContainText('For now, Pro is free for everyone with an account.');
    for (const path of ['/pro', '/terms']) expect(await (await page.request.get(path)).text()).not.toContain('<!--free:');
  });
});
