// "Help train Spark!" switched off (SPARK_ASK in wrangler.jsonc), as on the live site since 30 December 2026. The other tests run with it on,
// so this has a private copy of its own.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, newAccount, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const PORT = (Number(process.env.TEST_PORT) || 8799) + 70, URL_ = `https://localhost:${PORT}`;
test.skip(() => test.info().project.name !== 'chrome', 'once is enough: nothing here depends on the browser');
test.use({ baseURL: URL_ });
let server;
test.beforeAll(async () => {
  test.setTimeout(120_000);
  server = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url)), String(PORT)], { env: { ...process.env, TEST_NO_SPARK: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
  const { request } = await import('@playwright/test'), ask = await request.newContext({ ignoreHTTPSErrors: true });
  await expect.poll(() => ask.get(URL_ + '/').then(r => r.status(), () => 0), { timeout: 90_000 }).toBe(200);
  await ask.dispose();
});
test.afterAll(async () => { if (!server) return; server.kill('SIGTERM'); await new Promise(ok => server.once('exit', ok)); });

const save = (page, i) => post(page, '/api/games', { key: 'sparkoff-' + i + Math.random().toString(36).slice(2, 9), variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4', 'e7e5'], player_color: 'white', preset: 'e800', result: 'loss', termination: 'Resignation', extra: '{}', took: 0, late: 0 });

test('nobody is asked, nobody can say yes, and Settings and the privacy page say so', async ({ page }) => {
  expect(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')).toContain('"SPARK_ASK": ""');
  await newAccount(page, { spark: true });
  for (let i = 0; i < 3; i++) await save(page, i);
  for (let n; (n = (await (await page.request.get('/api/me')).json()).user.notice);) { expect(n.kind).not.toBe('spark'); await post(page, '/api/notices/seen', { id: n.id }); }
  await page.goto('/other', { waitUntil: 'networkidle' });
  await expect(page.locator('#cb-notice.spark')).toHaveCount(0);
  expect((await page.request.post('/api/spark', { data: { on: true } })).status()).toBe(409);
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await expect(page.locator('#spark')).toBeHidden();
  await page.goto('/privacy');
  await expect(page.locator('#spark')).toHaveCount(1);
  await expect(page.locator('#spark')).toContainText('this is switched off');
  await expect(page.locator('body')).not.toContainText('up to you');
});

test('someone who said yes before can delete their copies', async ({ page }) => {
  await newAccount(page, { spark: true });
  let on = true; const sent = [];
  await page.route('**/api/spark', r => { if (r.request().method() === 'POST') { sent.push(r.request().postDataJSON()); on = false; } return r.fulfill({ json: { on, asks: false } }); });
  await page.goto('/settings#spark');
  const card = page.locator('#spark');
  await expect(card).toContainText('This is switched off.');
  await card.getByRole('button', { name: 'Delete the copies of my games' }).click();
  await expect(card).toContainText('are deleted.');
  await expect(card.getByRole('button')).toHaveCount(0);
  expect(sent).toEqual([{ on: false }]);
});

test('a yes from before adds no games any more, and a no still takes the copies out', async () => {
  const { createRequire } = await import('node:module'), { DatabaseSync } = createRequire(import.meta.url)('node:sqlite'), db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE games (id INTEGER PRIMARY KEY, user_id INTEGER, moves TEXT)');
  const stmt = (sql, a = []) => { const go = () => db.prepare(sql).all(...a); return { bind: (...b) => stmt(sql, b), first: async () => go()[0] || null, run: async () => go(), go }; };
  // SQLite's own numbering (?1, ?2) wants names here.
  const env = on => ({ SPARK_ASK: on, DB: { prepare: sql => { const s = stmt(sql); return { ...s, bind: (...b) => { const args = /\?\d/.test(sql) ? [Object.fromEntries(b.map((v, i) => ['?' + (i + 1), v]))] : b; return stmt(sql, args); } }; }, batch: async l => l.map(s => s.go()) } });
  const S = await loadSrc('spark.js'), copies = () => db.prepare('SELECT COUNT(*) AS n FROM spark_games').get().n, g = { moves: ['e2e4', 'e7e5'], result: 'win', player_color: 'white' };
  await S.setSparkChoice(env('on'), 1, true, 100);
  db.exec("INSERT INTO games VALUES (1, 1, 'e2e4 e7e5')");
  await S.sparkGame(env('on'), 1, g, 200);
  expect(copies()).toBe(1);
  await S.sparkGame(env(''), 1, g, 300);
  expect(copies()).toBe(1);
  await S.setSparkChoice(env(''), 1, false, 400);
  expect(copies()).toBe(0);
});
