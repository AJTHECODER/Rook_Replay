// What keeps the site quick on a slow phone: the engine waits its turn, one file of puzzles is enough for the first puzzle,
// and a page that is already on the phone isn't sent again. Here the service worker is on, unlike in the other tests.
import { test, expect, newAccount, asGuest, post } from './helpers.mjs';

test.use({ serviceWorkers: 'allow' });
test.skip(({ browserName }) => browserName !== 'chromium', 'Safari’s engine doesn’t start a service worker with the private copy’s certificate');
test.use({ launchOptions: { args: ['--ignore-certificate-errors'] } });

const worker = page => page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 40_000 });
// What the site itself sent for a page, in KB: the first answer is the browser's, from the service worker.
const watchPages = (context, list) => context.on('response', async r => {
  if (r.request().serviceWorker() && (r.headers()['content-type'] || '').includes('text/html')) list.push({ url: r.url(), same: r.headers()['x-page-same'] === '1' });
});

test('the first puzzle is there after one file of puzzles, before the engine is fetched', async ({ page, context }) => {
  const asked = [];
  context.on('request', r => asked.push(new URL(r.url()).pathname));
  await asGuest(page);
  await page.goto('/puzzles');
  await expect(page.locator('#board .pc').first()).toBeVisible();
  expect(asked.filter(p => p.startsWith('/data/puzzles/'))).toHaveLength(1);
  expect(asked.filter(p => p.startsWith('/engine/') || p === '/sw.js')).toEqual([]);
  await expect.poll(() => new Set(asked.filter(p => p.startsWith('/data/puzzles/'))).size, 'the files around it follow').toBeGreaterThan(1);
  await worker(page);
  expect(await page.evaluate(async () => !!(await caches.match('/engine/stockfish-19-lite-single.wasm')))).toBe(true);
});

test('a page that is still the same is not sent again, works the same, and opens without internet', async ({ page, context }) => {
  const sent = [];
  watchPages(context, sent);
  await newAccount(page);
  await page.goto('/analysis');
  await worker(page);
  await page.goto('/analysis');
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].same).toBe(false);
  await page.waitForFunction(async () => !!(await caches.match(location.origin + '/analysis')));
  const fen = '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1';
  await page.goto('/analysis?fen=' + encodeURIComponent(fen));
  await expect(page.locator('#board .pc')).toHaveCount(3);
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1].same).toBe(true);
  await page.goBack();
  await expect(page.locator('#board .pc')).toHaveCount(32);
  await context.setOffline(true);
  await page.goto('/analysis');
  await expect(page.locator('#board .pc')).toHaveCount(32);
});

test('a saved page is only for the player: after logging out it asks to log in', async ({ page }) => {
  await newAccount(page);
  await page.goto('/training');
  await worker(page);
  await page.goto('/training');
  await page.waitForFunction(async () => !!(await caches.match(location.origin + '/training')));
  await post(page, '/api/logout');
  await page.goto('/training');
  await expect(page).toHaveURL(/\/login\?next=/);
});

test('pages filled in by the site carry no version', async ({ page }) => {
  await asGuest(page);
  const plain = await page.request.get('/analysis'), version = plain.headers()['x-page-version'];
  expect(version).toBeTruthy();
  const same = await page.request.get('/analysis', { headers: { 'x-have-page': version } });
  expect([same.headers()['x-page-same'], (await same.body()).length, same.headers()['cache-control']]).toEqual(['1', 0, 'no-store']);
  const other = await page.request.get('/analysis', { headers: { 'x-have-page': '"older"' } });
  expect((await other.body()).length).toBeGreaterThan(1000);
  for (const path of ['/tour', '/contact', '/privacy', '/pro']) expect((await page.request.get(path)).headers()['x-page-version'], path).toBeUndefined();
});
