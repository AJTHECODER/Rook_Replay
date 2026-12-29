// The private test page (src/beta.js): the lock, wrong tries, Spark, and reports with the game. The real Spark isn't in this repository
// (everyone can read it), so a small stand-in that speaks the same language plays here.
import { readFileSync, readdirSync } from 'node:fs';
import { test, expect, newAccount, post, tap, pieceOn } from './helpers.mjs';

test.describe.configure({ mode: 'serial' }); // there is one passcode for the whole site
test.use({ expectedProblems: [/^404 for \/(beta|api\/beta)/] });
const PASS = 'only-for-the-tests-7', ENGINE = `// stand-in for Spark ${' '.repeat(100)}
let n = 0; const seen = [];
onmessage = e => { const s = e.data; seen.push(s);
  if (s === 'uci') { postMessage('id name Stand-in 1'); postMessage('uciok'); }
  if (s === 'isready') postMessage('readyok');
  if (s.startsWith('position')) n = (s.split(' moves ')[1] || '').split(' ').filter(Boolean).length;
  if (s.startsWith('go')) postMessage('bestmove ' + (n === 7 ? 'a1a8' : n % 2 ? ['g8f6', 'f6g8'][(n >> 1) % 2] : ['g1f3', 'f3g1'][(n >> 1) % 2]));
};`;
const enter = (page, passcode, ip) => page.request.post('/api/beta/enter', { data: { passcode }, headers: ip ? { 'cf-connecting-ip': ip } : {} });
const act = (admin, data) => post(admin, '/api/admin/beta', data);
const upload = (page, body) => page.request.post('/api/admin/beta/spark', { data: Buffer.from(body), headers: { 'content-type': 'application/octet-stream' } });

test('without a passcode only admins get in, and nobody else learns that there is a page', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  await act(page, { action: 'off' });
  expect((await upload(page, ENGINE)).ok()).toBe(true);
  for (const path of ['/beta', '/beta.html', '/beta/', '/beta/spark.js', '/beta-lock', '/beta-lock.html']) expect((await friend.request.get(path)).status(), path).toBe(404);
  await newAccount(friend);
  expect((await friend.request.get('/beta')).status()).toBe(404);
  expect((await friend.request.get('/api/beta')).status()).toBe(404);
  expect((await enter(friend, PASS)).status()).toBe(404);
  for (const r of [await friend.request.get('/api/admin/beta'), await friend.request.post('/api/admin/beta', { data: { action: 'passcode', passcode: PASS } }), await upload(friend, ENGINE)]) expect(r.status()).toBe(403);
  const mine = await page.request.get('/beta');
  expect(mine.status()).toBe(200); expect(await mine.text()).toContain('Report a problem');
});

test('the passcode opens it, the server checks it, and a new one or none closes it', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  for (const bad of ['short', 'checkblitz1', 'aaaaaaaaaa']) expect((await page.request.post('/api/admin/beta', { data: { action: 'passcode', passcode: bad } })).status(), bad).toBe(400);
  expect(JSON.stringify(await act(page, { action: 'passcode', passcode: PASS }))).not.toContain(PASS);
  // Locked: the passcode page, and neither the page itself nor Spark's file.
  const locked = await friend.request.get('/beta'), html = await locked.text();
  expect(html).toContain('Type the passcode'); expect(html).not.toContain('Report a problem');
  expect(locked.headers()['x-robots-tag']).toContain('noindex'); expect(locked.headers()['cache-control']).toContain('no-store');
  expect((await friend.request.get('/beta/spark.js')).status()).toBe(404);
  expect((await friend.request.get('/api/beta')).status()).toBe(403);
  expect((await friend.request.post('/api/beta/report', { data: { message: 'let me in' } })).status()).toBe(403);
  for (const cookie of ['1', '9999999999999.' + '0'.repeat(64)]) expect(await (await friend.request.get('/beta', { headers: { cookie: 'cb_beta=' + cookie } })).text()).not.toContain('Report a problem');

  await friend.goto('/beta');
  await friend.fill('#pass', 'not-the-passcode'); await friend.click('#go');
  await expect(friend.locator('#msg')).toHaveText('That’s not the passcode.');
  await friend.fill('#pass', PASS); await friend.click('#go');
  await expect(friend.locator('h2', { hasText: 'Report a problem' })).toBeVisible();
  const file = await friend.request.get('/beta/spark.js');
  expect(await file.text()).toBe(ENGINE);
  expect((await friend.request.get('/beta/spark.js', { headers: { 'if-none-match': file.headers().etag } })).status()).toBe(304);

  await act(page, { action: 'passcode', passcode: PASS + '-new' });
  expect(await (await friend.request.get('/beta')).text()).toContain('Type the passcode');
  expect((await friend.request.get('/beta/spark.js')).status()).toBe(404);
  expect((await enter(friend, PASS + '-new')).ok()).toBe(true);
  expect(await (await friend.request.get('/beta')).text()).toContain('Report a problem');
  await act(page, { action: 'off' });
  expect((await friend.request.get('/beta')).status()).toBe(404);
});

test('five wrong tries, then a wait, also when they come all at once', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  await act(page, { action: 'passcode', passcode: PASS });
  const ip = `198.51.100.${Math.floor(Math.random() * 250)}`; // a network of its own, so the other tests don't have to wait
  const codes = (await Promise.all(Array.from({ length: 12 }, () => enter(friend, 'a wrong passcode', ip)))).map(r => r.status());
  expect(codes.filter(c => c === 403).length).toBeLessThanOrEqual(5);
  expect(codes.filter(c => c === 429).length).toBeGreaterThanOrEqual(7);
  const right = await enter(friend, PASS, ip); // the right one has to wait as well
  expect(right.status()).toBe(429); expect((await right.json()).error).toContain('15 minutes');
  expect((await enter(page, 'anything')).ok(), 'admins never need it').toBe(true);
});

test('a game against Spark, a problem report with the game, and what the admin sees', async ({ page }) => {
  await newAccount(page, { admin: true });
  await page.goto('/beta');
  await expect(page.locator('#say')).toHaveText('Press New game to start.');
  await page.click('#new');
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#moves')).toHaveText('1. e4 Nf6');
  expect(await pieceOn(page, 'f6')).toContain('bN');
  await page.click('#back');
  await expect(page.locator('#moves')).toHaveText('');
  await tap(page, 'g1', 'f3'); await expect(page.locator('#moves')).toHaveText('1. Nf3 Nf6');
  await page.reload(); // the game is still there
  await expect(page.locator('#say')).toHaveText('Your move.');
  await tap(page, 'g2', 'g3'); await expect(page.locator('#moves')).toHaveText('1. Nf3 Nf6 2. g3 Ng8');
  await tap(page, 'f1', 'g2'); await expect(page.locator('#moves')).toContainText('3. Bg2 Nf6');
  await tap(page, 'e1', 'h1'); // castling, with the king put on the rook; the stand-in answers with a move that can't be played
  await expect(page.locator('#trouble')).toContainText('can’t be played: a1a8');
  await page.fill('#message', 'Spark <b>stopped</b> after I castled'); await page.click('#send');
  await expect(page.locator('#sent')).toHaveText('Thank you! We got your report.');
  const { reports } = await (await page.request.get('/api/admin/beta')).json();
  expect(reports[0].game.moves[6], 'as Spark reads it').toBe('e1g1');
  // Nothing of it counts.
  expect((await (await page.request.get('/api/games')).json()).games).toEqual([]);

  await page.goto('/admin');
  const card = page.locator('#bt-list .msg').first();
  await expect(card).toContainText('Spark <b>stopped</b> after I castled');
  await expect(card).toContainText('Stand-in 1, level 1200, normal style');
  await expect(card).toContainText('4. O-O');
  await expect(card).toContainText('can’t be played: a1a8');
  await card.locator('[data-bdone]').click();
  await expect(page.locator('#bt-list .msg.done').first()).toContainText('castled');
  await page.fill('#bt-pass', PASS); await page.click('#f-bt .primary');
  await expect(page.locator('#bt-state')).toContainText('Passcode on');
  await page.locator('#bt-list [data-bgo]').first().click();
  await expect(page).toHaveURL(/\/board/);
  await page.waitForLoadState('networkidle');
});

test('nothing public names the page', async ({ page }) => {
  const root = new URL('../public/', import.meta.url), own = ['admin.html', 'beta.html', 'beta-lock.html', '_worker.js'];
  for (const f of readdirSync(root)) if (/\.(html|js|xml|webmanifest)$/.test(f) && !own.includes(f)) expect(readFileSync(new URL(f, root), 'utf8').includes('/beta'), f).toBe(false);
  expect(await (await page.request.get('/robots.txt')).text()).not.toContain('beta');
});
