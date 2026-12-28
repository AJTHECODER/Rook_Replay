// The owner's Instagram poster (src/instagram.js). Nothing reaches Instagram: tests/server.mjs stands in for it.
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, newAccount, post } from './helpers.mjs';
import { captionProblem, filesProblem, isOwner, lockToken, openToken, PART } from '../src/instagram.js';
import { plan } from '../tools/instagram-post.mjs';

const BASE = '/api/admin/instagram', MIN = 60000;
let count = 0;
const words = what => `${what} ${Date.now().toString(36)}${process.pid}${count++}`;
const seen = async (page, caption) => (await page.request.get(`http://127.0.0.1:${Number(new URL(test.info().project.use.baseURL).port) + 2000}/seen?caption=${encodeURIComponent(caption)}`)).json();
const find = async (page, id) => (await (await page.request.get(BASE)).json()).posts.find(p => p.id === id);
const put = (page, id, n, part, data) => page.request.put(`${BASE}/${id}/${n}/${part}`, { data, headers: { 'content-type': 'application/octet-stream' } });
// The timed job, as if it were that moment.
const cron = async (page, t) => expect((await page.request.get(`/cdn-cgi/handler/scheduled?cron=${encodeURIComponent('*/5 * * * *')}&time=${t}`)).ok()).toBe(true);
// A command straight to the private copy's database, as Claude's connection to Cloudflare does on the live one.
async function database(sql) {
  const port = new URL(test.info().project.use.baseURL).port, r = await fetch(`http://127.0.0.1:${Number(port) + 2000}/data`);
  const here = p => fileURLToPath(new URL(p, import.meta.url));
  const done = spawnSync(process.execPath, [here('node_modules/wrangler/bin/wrangler.js'), 'd1', 'execute', 'rook-replay-db', '--local', '--yes', '--command', sql, '--config', here('../wrangler.jsonc'), '--persist-to', await r.json()], { encoding: 'utf8', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  expect(done.status, done.stderr + done.stdout).toBe(0);
}
async function make(page, caption, files = [{ type: 'image/jpeg', data: randomBytes(5000) }]) {
  const { id } = await post(page, BASE, { caption, files: files.map(f => ({ type: f.type, size: f.data.length })) });
  for (const [n, f] of files.entries()) for (let i = 0; i * PART < f.data.length; i++) expect((await put(page, id, n, i, f.data.subarray(i * PART, (i + 1) * PART))).ok()).toBe(true);
  return id;
}
const steps = async (page, id, until) => { await expect.poll(async () => (await post(page, `${BASE}/${id}/step`)).status, { timeout: 20000 }).toBe(until); return find(page, id); };

test('the rules for files and texts, and the locked key', async () => {
  const jpg = { type: 'image/jpeg', size: 9 }, mp4 = { type: 'video/mp4', size: 9 };
  for (const good of [[jpg], [mp4], Array(10).fill(jpg)]) expect(filesProblem(good)).toBe('');
  for (const bad of [null, [], [jpg, mp4], Array(11).fill(jpg), [{ type: 'image/png', size: 9 }], [{ ...mp4, size: 2e8 }], [{ ...jpg, size: 1.5 }]]) expect(filesProblem(bad)).not.toBe('');
  expect([captionProblem('#chess '.repeat(30)), captionProblem('😀'.repeat(2200))]).toEqual(['', '']);
  for (const bad of ['#chess '.repeat(31), 'a'.repeat(2201), '@me '.repeat(21)]) expect(captionProblem(bad)).not.toBe('');
  const kept = await lockToken('secret', { token: 'newer' });
  expect(kept).not.toContain('newer');
  expect([await openToken('secret', kept), await openToken('another', kept), await openToken('secret', null)]).toEqual([{ token: 'newer' }, null, null]);
});

test('only the owner can use it', async ({ page, friend }) => {
  const visitor = await friend.request.get(BASE); expect(visitor.status()).toBe(401);
  await newAccount(friend);
  expect((await friend.request.get(BASE)).status()).toBe(403);
  expect((await friend.request.post(BASE, { data: { caption: '', files: [{ type: 'image/jpeg', size: 1 }] } })).status()).toBe(403);
  const other = await friend.context().browser().newContext({ baseURL: test.info().project.use.baseURL, ignoreHTTPSErrors: true }), admin = await other.newPage();
  await newAccount(admin, { admin: true, free: true }); // another admin
  expect((await admin.request.get('/api/admin/users')).ok()).toBe(true);
  expect((await admin.request.get(BASE)).status()).toBe(403);
  await admin.goto('/admin/instagram'); expect(new URL(admin.url()).pathname).toBe('/');
  await other.close();
  expect([1, 2].map(id => isOwner({}, { id, role: 'admin', username: 'x' })).concat(isOwner({}, { id: 1, role: 'player', username: 'x' }))).toEqual([true, false, false]);
  await newAccount(page, { admin: true });
  const id = await make(page, words('mine'));
  expect((await friend.request.delete(`${BASE}/${id}`)).status()).toBe(403);
  expect((await friend.request.get(`/ig/${id}/0.jpg`)).status()).toBe(404); // not handed over yet
  expect((await page.request.delete(`${BASE}/${id}`)).ok()).toBe(true);
});

test('a large video arrives in one piece, once, and its file is gone afterwards', async ({ page }) => {
  await newAccount(page, { admin: true });
  const data = randomBytes(PART + 12345), caption = words('slow reel');
  const { id } = await post(page, BASE, { caption, files: [{ type: 'video/mp4', size: data.length }] });
  expect((await put(page, id, 0, 0, data.subarray(0, 100))).status()).toBe(400);
  expect((await put(page, id, 0, 0, data.subarray(0, PART))).ok()).toBe(true);
  expect((await page.request.post(`${BASE}/${id}/send`, { data: {} })).status()).toBe(400); // the second piece is missing
  expect((await put(page, id, 0, 1, data.subarray(PART))).ok()).toBe(true);
  await post(page, `${BASE}/${id}/send`);
  const p = await steps(page, id, 'posted');
  expect(p.permalink).toBe('https://www.instagram.com/p/test/');
  const got = await seen(page, caption);
  expect(got).toHaveLength(1);
  expect(got[0].kind).toBe('REELS');
  expect(got[0].files[0]).toMatchObject({ type: 'video/mp4', size: data.length, sha: createHash('sha256').update(data).digest('hex') });
  expect((await page.request.get(got[0].files[0].url)).status()).toBe(404);
  expect((await page.request.delete(`${BASE}/${id}`)).status()).toBe(409);
});

test('a scheduled post waits for its time, and a cancelled one never goes out', async ({ page }) => {
  await newAccount(page, { admin: true });
  const caption = words('later'), off = words('cancelled'), id = await make(page, caption), gone = await make(page, off);
  expect((await page.request.post(`${BASE}/${id}/send`, { data: { at: Date.now() - MIN } })).status()).toBe(400);
  const { at } = await post(page, `${BASE}/${id}/send`, { at: Date.now() + 60 * MIN });
  await post(page, `${BASE}/${gone}/send`, { at });
  expect(at % (5 * MIN)).toBe(0);
  await post(page, `${BASE}/${id}/step`); // the page can't hurry it
  await cron(page, at - 5 * MIN); await page.waitForTimeout(500);
  expect(await seen(page, caption)).toHaveLength(0);
  expect((await page.request.delete(`${BASE}/${gone}`)).ok()).toBe(true);
  await expect.poll(async () => { await cron(page, at); return (await find(page, id)).status; }).toBe('posted');
  await cron(page, at + 5 * MIN); await page.waitForTimeout(500);
  expect([(await seen(page, caption)).length, (await seen(page, off)).length]).toEqual([1, 0]);
});

test('when the answer gets lost, nothing is posted twice', async ({ page }) => {
  await newAccount(page, { admin: true });
  const caption = words('lost'), id = await make(page, caption);
  await post(page, `${BASE}/${id}/send`);
  await post(page, `${BASE}/${id}/step`);
  expect(await find(page, id)).toMatchObject({ status: 'publishing' });
  await expect.poll(async () => { await cron(page, Date.now() + 5 * MIN); return (await find(page, id)).status; }).toBe('posted');
  expect((await find(page, id)).permalink).toBe('https://www.instagram.com/p/last/');
  expect(await seen(page, caption)).toHaveLength(1);
});

test('a refused file and an old key are explained, without showing the key', async ({ page }) => {
  await newAccount(page, { admin: true });
  const id = await make(page, words('refused')), old = await make(page, words('badkey'));
  await post(page, `${BASE}/${id}/send`); await post(page, `${BASE}/${old}/send`);
  let t = Date.now();
  await expect.poll(async () => { await cron(page, t += 5 * MIN); return (await find(page, id)).status; }).toBe('failed');
  expect((await find(page, id)).error).toContain('format is not supported');
  await expect.poll(async () => { await cron(page, t += 5 * MIN); return (await find(page, old)).status; }).toBe('failed');
  expect((await find(page, old)).error).toContain('Make a new one');
  await page.goto('/admin/instagram');
  const row = page.locator('.post', { hasText: 'refused' }).first();
  await expect(row).toContainText('format is not supported');
  await row.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('#note')).toHaveText('Deleted.');
  expect(await page.content()).not.toContain('ig-test');
});

test('the page turns PNG pictures into JPEGs, keeps their order and asks before posting', async ({ page }) => {
  await newAccount(page, { admin: true });
  await page.goto('/admin/instagram');
  await expect(page.locator('#who')).toContainText('@tester');
  const png = async (w, h, colour) => Buffer.from(await page.evaluate(([w, h, c]) => { const x = document.createElement('canvas'); x.width = w; x.height = h; const g = x.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, w, h); return x.toDataURL('image/png').split(',')[1]; }, [w, h, colour]), 'base64');
  await page.locator('#files').setInputFiles({ name: 'tall.png', mimeType: 'image/png', buffer: await png(400, 900, 'red') });
  await expect(page.locator('#note')).toContainText('too tall');
  const files = []; for (const [name, c] of [['10.png', 'blue'], ['2.png', 'red'], ['1.png', 'green']]) files.push({ name, mimeType: 'image/png', buffer: await png(400, 400, c) });
  await page.locator('#files').setInputFiles(files);
  await expect(page.locator('#pictures figure')).toHaveCount(3);
  const colours = () => page.evaluate(() => Promise.all([...document.querySelectorAll('#pictures img')].map(async i => { await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const [r, gr, b] = g.getImageData(0, 0, 1, 1).data; return r > gr && r > b ? 'red' : gr > b ? 'green' : 'blue'; })));
  expect(await colours()).toEqual(['green', 'red', 'blue']);
  await page.getByRole('button', { name: 'Move picture 2 earlier' }).click();
  expect(await colours()).toEqual(['red', 'green', 'blue']);
  const caption = words('swipe set');
  await page.locator('#caption').fill(caption);
  await page.locator('#submit').click();
  await expect(page.locator('#sure')).toContainText('@tester');
  expect(await seen(page, caption)).toHaveLength(0);
  await page.locator('#yes').click();
  await expect(page.locator('#note')).toHaveText('It’s on Instagram!');
  const [got] = await seen(page, caption);
  expect([got.kind, ...got.files.map(f => f.type)]).toEqual(['CAROUSEL', 'image/jpeg', 'image/jpeg', 'image/jpeg']);
  await expect(page.locator('.post', { hasText: caption }).getByRole('link')).toHaveAttribute('href', 'https://www.instagram.com/p/test/');
});

test('a video can be scheduled and cancelled on the page', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the small test video only plays in Chrome');
  await newAccount(page, { admin: true });
  await page.goto('/admin/instagram');
  await page.locator('#files').setInputFiles({ name: 'tiny.mp4', mimeType: 'video/mp4', buffer: readFileSync(new URL('./tiny.mp4', import.meta.url)) });
  await expect(page.locator('#video')).toBeVisible();
  await page.evaluate(() => new Promise(ok => { const v = document.getElementById('video'); v.onseeked = ok; v.currentTime = 2; }));
  await page.locator('#set-cover').click();
  await expect(page.locator('#cover-now')).toHaveText('Cover: 2.0 seconds in');
  const caption = words('video');
  await page.locator('#caption').fill(caption);
  await page.getByLabel('Later', { exact: true }).check();
  await page.locator('#submit').click();
  await expect(page.locator('#note')).toContainText('Scheduled for');
  const row = page.locator('.post', { hasText: caption });
  await expect(row).toContainText('Reel');
  await row.getByRole('button', { name: 'Cancel' }).click();
  await expect(row).toHaveCount(0);
});

test('Claude can add a post through the database, and only the announced files are taken', async ({ page }, info) => {
  await newAccount(page, { admin: true });
  await page.request.get(BASE); // makes the table
  const caption = words('Claude’s it\'s'), file = info.outputPath('a.mp4'), data = randomBytes(PART + 77);
  writeFileSync(file, data);
  expect(() => plan('2027-01-03T18:00', caption, [file])).toThrow('zone');
  expect(() => plan('now', caption, [file, file])).toThrow('one video');
  const { id, sql } = plan('now', caption, [file]), url = `/ig/${id}/0/`;
  const send = (i, body) => page.request.put(url + i, { data: body, headers: { 'content-type': 'application/octet-stream' } });
  const first = data.subarray(0, PART), wrong = Buffer.from(first); wrong[5] ^= 1;
  expect((await send(0, first)).status()).toBe(404); // not announced yet
  await database(sql);
  expect((await send(0, wrong)).status()).toBe(400);
  expect((await send(0, first)).status()).toBe(200);
  expect(await find(page, id)).toBeUndefined();
  expect(await (await send(1, data.subarray(PART))).text()).toBe('Complete');
  expect((await send(0, first)).status()).toBe(404); // nothing can be changed any more
  await expect.poll(async () => { await cron(page, Date.now() + MIN); return (await find(page, id)).status; }).toBe('posted');
  const got = await seen(page, caption);
  expect(got.map(g => g.files[0].sha)).toEqual([createHash('sha256').update(data).digest('hex')]);
  await page.goto('/admin/instagram');
  await expect(page.locator('.post', { hasText: caption })).toContainText('added by Claude');
});
