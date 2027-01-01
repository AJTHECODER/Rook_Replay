// The private test page (src/beta.js): the secret address and the passcode, wrong tries, Spark, and reports with the game. The real Spark isn't in this repository
// (everyone can read it), so a small stand-in that speaks the same language plays here.
import { readFileSync, readdirSync } from 'node:fs';
import { test, expect, newAccount, post, tap, pieceOn } from './helpers.mjs';

test.describe.configure({ mode: 'serial' }); // there is one address and one passcode for the whole site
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

const goto = (page, address, ip) => page.request.get('/beta/' + address, { maxRedirects: 0, headers: ip ? { 'cf-connecting-ip': ip } : {} });

test('closed: only admins get in, and nobody else learns that there is a page', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  await act(page, { action: 'off' });
  expect((await upload(page, ENGINE)).ok()).toBe(true);
  for (const accept of ['text/html', '*/*']) { const headers = { accept }, nothing = await (await friend.request.get('/no-such-page', { headers })).text(); for (const path of ['/beta', '/beta.html', '/beta/', '/beta/spark.js', '/beta/abcd-efgh-jkmn', '/beta/spark', '/beta-lock', '/beta-lock.html', '/beta-spark', '/past-self', '/legends/you', '/legends/you.html', '/legends/you/']) { const r = await friend.request.get(path, { headers }); expect(r.status(), path).toBe(404); expect(await r.text(), path).toBe(nothing); } }
  await newAccount(friend);
  expect((await friend.request.get('/beta')).status()).toBe(404);
  for (const r of [await friend.request.get('/api/beta'), await enter(friend, PASS), await friend.request.post('/api/beta/report', { data: { message: 'let me in' } })]) expect(r.status()).toBe(404);
  for (const r of [await friend.request.get('/api/admin/beta'), await friend.request.post('/api/admin/beta', { data: { action: 'passcode', passcode: PASS } }), await upload(friend, ENGINE)]) expect(r.status()).toBe(403);
  const mine = await page.request.get('/beta');
  expect(mine.status()).toBe(200); expect(await mine.text()).toContain('Try new things');
});

test('it takes the secret address and then the passcode, and a new one of either, or none, closes it', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  expect((await page.request.post('/api/admin/beta', { data: { action: 'new' } })).status(), 'no link without a passcode').toBe(400);
  for (const bad of ['short', 'checkblitz1', 'aaaaaaaaaa']) expect((await page.request.post('/api/admin/beta', { data: { action: 'passcode', passcode: bad } })).status(), bad).toBe(400);
  const saved = await act(page, { action: 'passcode', passcode: PASS }), { address } = saved;
  expect(JSON.stringify(saved)).not.toContain(PASS);
  expect(address).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){2}$/);
  // Plain /beta, a wrong address, made-up cookies, and even the right passcode without the address: page not found, as anywhere else.
  for (const path of ['/beta', '/beta/spark.js', '/beta/' + address.slice(0, -1), '/beta/' + address + 'a', '/beta/aaaa-aaaa-aaaa']) expect((await friend.request.get(path)).status(), path).toBe(404);
  expect((await enter(friend, PASS)).status(), 'as any address of the API without an account').toBe(401);
  for (const name of ['cb_beta', 'cb_beta_door']) for (const v of ['1', '9999999999999.' + '0'.repeat(64)]) expect((await friend.request.get('/beta', { headers: { cookie: `${name}=${v}` } })).status()).toBe(404);

  await friend.goto('/beta/' + address.toUpperCase()); // typed on a phone
  await expect(friend).toHaveURL(/\/beta$/); // the secret isn't left in the address bar
  // Only the passcode page so far: not the page itself, Spark's file or the reports.
  const locked = await friend.request.get('/beta'), html = await locked.text();
  expect(html).toContain('Type the passcode'); expect(html).not.toContain('Try new things'); expect(html).not.toContain(address);
  expect(locked.headers()['x-robots-tag']).toContain('noindex'); expect(locked.headers()['cache-control']).toContain('no-store');
  expect((await friend.request.get('/beta/spark.js')).status()).toBe(404);
  for (const res of [await friend.request.get('/api/beta'), await friend.request.post('/api/beta/report', { data: { message: 'let me in' } })]) expect(res.status()).toBe(403);
  // The cookie of the first step is no good as that of the second.
  const door = (await friend.context().cookies()).find(c => c.name === 'cb_beta_door').value;
  expect((await friend.request.get('/beta/spark.js', { headers: { cookie: 'cb_beta=' + door } })).status()).toBe(404);

  await friend.fill('#pass', 'not-the-passcode'); await friend.click('#go');
  await expect(friend.locator('#msg')).toHaveText('That’s not the passcode.');
  await friend.fill('#pass', PASS); await friend.click('#go');
  await expect(friend.locator('h2', { hasText: 'Report a problem' })).toBeVisible();
  const file = await friend.request.get('/beta/spark.js');
  expect(await file.text()).toBe(ENGINE);
  expect((await friend.request.get('/beta/spark.js', { headers: { 'if-none-match': file.headers().etag } })).status()).toBe(304);
  expect(await (await page.request.get('/api/admin/dashboard?days=7&admins=1')).text(), 'not in the visitor numbers').not.toContain(address);

  // A new passcode: the same address, but everyone starts again.
  expect((await act(page, { action: 'passcode', passcode: PASS + '-new' })).address).toBe(address);
  expect((await friend.request.get('/beta')).status()).toBe(404);
  expect((await goto(friend, address)).status()).toBe(302);
  expect((await enter(friend, PASS)).status()).toBe(403);
  expect((await enter(friend, PASS + '-new')).ok()).toBe(true);
  expect(await (await friend.request.get('/beta')).text()).toContain('Try new things');
  // A new address: the old one is gone, the passcode stays.
  const next = (await act(page, { action: 'new' })).address;
  expect(next).not.toBe(address);
  for (const path of ['/beta', '/beta/spark.js', '/beta/' + address]) expect((await friend.request.get(path)).status(), path).toBe(404);
  expect((await goto(friend, next)).status()).toBe(302);
  expect((await enter(friend, PASS + '-new')).ok()).toBe(true);
  await act(page, { action: 'off' });
  for (const path of ['/beta', '/beta/' + next]) expect((await friend.request.get(path)).status(), path).toBe(404);
});

test('ten wrong addresses or five wrong passcodes, then a wait, also when they come all at once', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  const { address } = await act(page, { action: 'passcode', passcode: PASS });
  const ip = `198.51.100.${Math.floor(Math.random() * 250)}`; // a network of its own, so the other tests don't have to wait
  await Promise.all(Array.from({ length: 9 }, () => goto(friend, 'aaaa-bbbb-cccc', ip)));
  expect((await goto(friend, address, ip)).status(), 'after nine wrong ones').toBe(302);
  await Promise.all(Array.from({ length: 6 }, () => goto(friend, 'aaaa-bbbb-cccc', ip)));
  const late = await goto(friend, address, ip); // the right one has to wait as well
  expect(late.status()).toBe(404); expect(late.headers()['set-cookie']).toBeUndefined();
  expect((await goto(friend, address, '203.0.113.77')).status(), 'another network').toBe(302);

  const codes = (await Promise.all(Array.from({ length: 12 }, () => enter(friend, 'a wrong passcode', ip)))).map(r => r.status());
  expect(codes.filter(c => c === 403).length).toBeLessThanOrEqual(5);
  expect(codes.filter(c => c === 429).length).toBeGreaterThanOrEqual(7);
  const right = await enter(friend, PASS, ip);
  expect(right.status()).toBe(429); expect((await right.json()).error).toContain('15 minutes');
  expect((await enter(page, 'anything')).ok(), 'admins never need it').toBe(true);
});

test('a game against Spark, a problem report with the game, and what the admin sees', async ({ page }) => {
  await newAccount(page, { admin: true });
  await page.goto('/beta/spark');
  expect(await page.locator('main').innerText(), 'the old name').not.toContain('Spark');
  await expect(page.locator('#say')).toHaveText('Press New game to start.');
  // On a phone the button is far below the board: pressing it goes back up.
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 664 });
  await page.click('#new');
  await expect(page.locator('#board')).toBeInViewport({ ratio: .95 });
  await page.setViewportSize(size);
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
  expect(reports[0].game.moves[6], 'as Spark reads it').toBe('e1g1'); expect(reports[0].about).toBe('Zenorite');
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
  page.on('dialog', d => d.accept());
  await page.click('#bt-off'); await expect(page.locator('#bt-state')).toContainText('Closed');
  await page.fill('#bt-pass', PASS); await page.click('#f-bt .primary'); await expect(page.locator('#bt-state')).toContainText(/https:\/\/checkblitz\.com\/beta\/\w{4}-\w{4}-\w{4}/);
  await page.locator('#bt-list [data-bgo]').first().click();
  await expect(page).toHaveURL(/\/board/);
  await page.waitForLoadState('networkidle');
});

test('Spark’s file: removed, put back, and only the file that was noted may come without an admin', async ({ page, friend }, info) => {
  await newAccount(page, { admin: true });
  expect((await upload(page, ENGINE)).ok()).toBe(true);
  const served = async () => { const r = await page.request.get('/beta/spark.js'); return r.ok() ? r.text() : null; };
  page.on('dialog', d => d.accept());
  await page.goto('/admin');
  await page.click('#bt-remove'); await expect(page.locator('#bt-spark')).toContainText('No file');
  expect(await served()).toBeNull();
  expect((await page.request.post('/api/admin/beta', { data: { action: 'remove' } })).status()).toBe(400);
  await page.click('#bt-back'); await expect(page.locator('#bt-remove')).toBeVisible();
  expect(await served()).toBe(ENGINE);

  const zip = await upload(page, 'PK' + ' '.repeat(200)); // the zip instead of the file in it
  expect(zip.status()).toBe(400); expect((await zip.json()).error).toContain('unzip');
  expect(await served()).toBe(ENGINE);

  const send = body => friend.request.post('/api/beta/expected', { data: Buffer.from(body), headers: { 'content-type': 'application/octet-stream' } });
  const noted = `// noted file for the tests, ${info.project.name} ${info.retry} ${' '.repeat(100)}`;
  for (const other of [ENGINE, noted + ' ', '// a late file ' + ' '.repeat(100), 'x']) expect((await send(other)).status()).toBe(401);
  expect(await served()).toBe(ENGINE);
  expect((await send(noted)).ok()).toBe(true);
  expect(await served()).toBe(noted);
  expect((await send(noted)).status(), 'a note works once').toBe(401);
});

test('an update is for testers first, then for everyone', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  const { address, updates } = await act(page, { action: 'passcode', passcode: PASS });
  expect(updates).toContainEqual({ id: 'past-self', name: 'Play your past self', start: '/legends/you', stage: 'testers' });
  // Nobody else can open it or see that it is there.
  expect((await friend.request.get('/api/past-self')).status()).toBe(401);
  for (const path of ['/legends', '/legends.html', '/legends/']) expect(await (await friend.request.get(path)).text(), path).not.toContain('past self');
  await friend.goto('/legends'); await expect(friend.locator('.who').first()).toBeVisible(); await expect(friend.locator('.you')).toHaveCount(0);

  // A tester without an account, on a phone.
  await friend.setViewportSize({ width: 360, height: 640 });
  await friend.goto('/beta/' + address); await friend.fill('#pass', PASS); await friend.click('#go');
  const card = friend.locator('#list li', { hasText: 'Play your past self' });
  await expect(card).toContainText('You need an account');
  expect(await friend.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await card.getByRole('link', { name: 'Try it' }).click();
  await expect(friend.locator('#need')).toContainText('you need an account');
  expect(await friend.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const res = await friend.request.get('/legends/you'); expect(res.headers()['x-robots-tag']).toContain('noindex'); expect(res.headers()['x-page-version']).toBeUndefined();
  expect(await (await friend.request.get('/legends')).text(), 'still not on the public page').not.toContain('past self');
  await friend.getByRole('link', { name: 'Report a problem' }).click();
  await expect(friend.locator('#about')).toHaveValue('past-self');
  await friend.fill('#message', 'The picture is missing'); await friend.fill('#name', 'Asha'); await friend.click('#send');
  await expect(friend.locator('#sent')).toHaveText('Thank you! We got your report.');

  await page.goto('/admin');
  await expect(page.locator('#bt-list .msg').first()).toContainText('Asha · about Play your past self');
  page.on('dialog', d => d.accept());
  const row = page.locator('#bt-updates .msg', { hasText: 'Play your past self' }); // one row for each update
  await row.locator('[data-stage=everyone]').click(); await expect(row).toContainText('Everyone');
  await friend.context().clearCookies();
  expect((await friend.request.get('/legends/you')).status()).toBe(200);
  expect(await (await friend.request.get('/legends/you')).text()).not.toContain('/beta');
  await friend.goto('/legends'); await friend.getByRole('link', { name: /Play your past self/ }).click();
  await expect(friend.locator('#few-go')).toHaveAttribute('href', '/login?signup=1&next=/legends/you');
  await page.goto('/beta'); await expect(page.locator('#list li').first()).toBeVisible(); await expect(page.locator('#list li', { hasText: 'Play your past self' })).toHaveCount(0); // no longer among the new things

  await page.goto('/admin'); await row.locator('[data-stage=off]').click(); await expect(row.locator('.tag')).toHaveText('Off');
  await friend.goto('/beta/' + address); await friend.fill('#pass', PASS); await friend.click('#go'); await expect(friend.locator('#list li').first()).toBeVisible(); await expect(card).toHaveCount(0);
  expect((await friend.request.get('/legends/you')).status(), 'off for testers too').toBe(404);
  expect((await page.request.get('/legends/you')).status()).toBe(200);
  expect((await page.request.post('/api/admin/beta', { data: { action: 'stage', update: 'past-self', stage: 'nonsense' } })).status()).toBe(400);
  await act(page, { action: 'stage', update: 'past-self', stage: 'testers' });
});

test('Blitz Echo is for testers first', async ({ page, friend }) => {
  await newAccount(friend); // a player who is no tester
  for (const path of ['/coach/ask', '/api/ask-coach', '/api/ask-coach/famous?line=e4', '/api/ask-coach/search?line=e4', '/api/ask-coach/events']) expect((await friend.request.get(path)).status(), path).toBe(404);
  expect((await friend.request.post('/api/ask-coach/check', { data: { id: 1, m: [], tb: null } })).status()).toBe(404);
  expect(await (await friend.request.get('/coach')).text()).not.toContain('/coach/ask');
  await newAccount(page, { admin: true });
  const { address } = await act(page, { action: 'passcode', passcode: PASS });
  // A tester without an account is told that it needs one.
  await friend.context().clearCookies();
  await friend.goto('/beta/' + address); await friend.fill('#pass', PASS); await friend.click('#go');
  await friend.locator('#list li', { hasText: 'Blitz Echo' }).getByRole('link', { name: 'Try it' }).click();
  await expect(friend.locator('#note')).toContainText('you need an account first');
  await expect(friend.getByRole('link', { name: 'Log in', exact: true }).last()).toHaveAttribute('href', /next=\/coach\/ask/);
});

test('nothing public names the page', async ({ page }) => {
  const root = new URL('../public/', import.meta.url), own = ['admin.html', 'beta.html', 'beta-spark.html', 'beta-lock.html', '_worker.js'];
  for (const f of readdirSync(root)) if (/\.(html|js|xml|webmanifest)$/.test(f) && !own.includes(f)) expect(readFileSync(new URL(f, root), 'utf8').includes('/beta'), f).toBe(false);
  expect(await (await page.request.get('/robots.txt')).text()).not.toContain('beta');
});
