// Training, Just play and Other: the choice between the first two on the home page, what each side holds, and moving between them.
import { test, expect, newAccount, asGuest, tap, PASSWORD } from './helpers.mjs';
import { SIDES } from '../tools/sides.mjs';

const side = page => page.locator('#cb-nav .nv-switch .on').getAttribute('data-to');
const items = id => SIDES[id].groups.flatMap(g => g[1]);

// Without an account both buttons go straight to the side, without asking anyone to log in.
const HEADLINE = 'Learn Chess... The Right Way';
const SIDE_BUTTONS = [['Training', '/learning', 'Training', 'A free account saves your place in Training.'], ['Play', '/playing', 'Just play', 'A free account saves your games and your rating.']];
for (const [button, path, name, why] of SIDE_BUTTONS) {
  test(`a visitor who presses "${button}" goes straight to ${name}`, async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(HEADLINE);
    await page.getByRole('link', { name: button, exact: true }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  });
  test(`the log-in page leads on to ${name}, with an account or without one`, async ({ page }) => {
    const username = await newAccount(page);
    await page.context().clearCookies();
    await page.goto('/login?next=' + path);
    await expect(page.locator('#why')).toHaveText(why);
    await page.locator('#f-signup').getByRole('link', { name: 'Play without an account' }).click();
    await expect(page).toHaveURL(path);
    await page.goto('/login?next=' + path);
    await page.locator('#t-login').click();
    await page.locator('#l-user').fill(username);
    await page.locator('#l-pass').fill(PASSWORD);
    await page.locator('#f-login button[type=submit]').click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  });
}

test('a visitor plays a bot from the opening page, and is asked about an account only after the game', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await page.locator('main a[href="/board?pick"]').click();
  await expect(page).toHaveURL(/\/board/);
  await page.goto('/board?side=white&fen=' + encodeURIComponent('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1')); // checkmate in one
  await tap(page, 'd1', 'd8');
  const ask = page.locator('#flash').getByRole('link', { name: 'Make a free account' });
  await expect(ask).toBeVisible();
  await ask.click();
  await expect(page).toHaveURL('/login?signup=1&next=/board');
  await expect(page.locator('#f-signup')).toBeVisible();
});

test('/guest goes to the two sides and nowhere else', async ({ page }) => {
  for (const [to, where] of [['/playing', '/playing'], ['/learning', '/learning'], ['//example.com', '/board'], ['/admin', '/board']]) {
    const r = await page.request.get('/guest?to=' + encodeURIComponent(to), { maxRedirects: 0 });
    expect(r.headers().location, to).toBe(where);
  }
});

test('the link on the opening page goes to the tour video', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Watch the 44-second tour' }).click();
  await expect(page.locator('#tour video')).toBeInViewport();
});

test('a player picks a side on the home page', async ({ page }) => {
  await newAccount(page);
  for (const [button, path, name] of SIDE_BUTTONS) {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(HEADLINE);
    await page.getByRole('link', { name: button, exact: true }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  }
});

test('a visitor makes an account, picks a side, and finds Other only there', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.choose a[href="/other"]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Training', exact: true }).click();
  await expect(page).toHaveURL('/learning');
  await newAccount(page);
  await page.goto('/');
  await expect(page.locator('.choice')).toHaveCount(2);
  await expect(page.locator('a[href="/other"]:visible')).toHaveCount(0);
  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await page.locator('#cb-nav .nv-switch a[data-to="other"]').click();
  await expect(page).toHaveURL('/other');
});

test('the opening screen never shows the menu bar switch, not even before its scripts run', async ({ page, browser }) => {
  await newAccount(page);
  await page.goto('/');
  const c = await browser.newContext({ javaScriptEnabled: false, ignoreHTTPSErrors: true, storageState: await page.context().storageState() }), still = await c.newPage();
  await still.goto(new URL('/', page.url()).href);
  await expect(still.locator('.choice')).toHaveCount(2);
  await expect(still.locator('#cb-nav')).toBeVisible();
  await expect(still.locator('a[href="/other"]:visible')).toHaveCount(0);
  await c.close();
});

test('an opening screen left open loads again when the player comes back', async ({ page }) => {
  await newAccount(page);
  await page.clock.install();
  await page.goto('/');
  const back = () => page.evaluate(() => { window.old = true; document.dispatchEvent(new Event('visibilitychange')); });
  await back();
  expect(await page.evaluate(() => window.old)).toBe(true);
  await page.clock.fastForward(31 * 60e3);
  await Promise.all([page.waitForEvent('load'), back()]);
  expect(await page.evaluate(() => window.old)).toBeUndefined();
});

test('each side shows only its own pages, and nothing twice', async ({ page }) => {
  await newAccount(page);
  for (const [id, s] of Object.entries(SIDES)) {
    await page.goto(s.path);
    expect(await page.locator('main a').evaluateAll(l => l.map(a => a.getAttribute('href')))).toEqual(items(id).map(i => i[0]));
    expect(await side(page)).toBe(id);
  }
  const all = Object.keys(SIDES).flatMap(items).map(i => i[0]);
  expect(new Set(all).size).toBe(all.length);
});

for (const [w, h] of [[1366, 650], [1280, 720], [844, 390], [820, 1100], [390, 700], [360, 640]]) test(`the two choices fit a ${w} x ${h} screen without scrolling`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  for (const who of ['visitor', 'guest']) {
    if (who === 'guest') await asGuest(page);
    await page.goto('/');
    await expect(page.locator('.choice')).toHaveCount(2);
    expect(await page.evaluate(() => document.querySelector('.choose').getBoundingClientRect().bottom), who).toBeLessThanOrEqual(h + 1);
  }
});

test('every page in the lists opens, on the right side', async ({ page }) => {
  test.slow();
  await newAccount(page);
  for (const id of Object.keys(SIDES)) for (const [href] of items(id)) {
    if (href === '/clock') continue; // full screen, without the menu
    const res = await page.goto(href);
    expect(res.status(), href).toBe(200);
    if (href === '/games') continue; // made by the server
    expect(await side(page), href).toBe(id);
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); // leaving while the page still loads its engine counts as a problem in Safari; some pages never go quiet
  }
});

test('pages on no side keep the side you were on', async ({ page }) => {
  await newAccount(page);
  for (const [path, id] of [['/lessons', 'school'], ['/ladder', 'play']]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await page.goto('/friends');
    expect(await side(page)).toBe(id);
    await page.waitForLoadState('networkidle');
  }
});

test('the switch goes to the other side', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await asGuest(page);
  await page.goto('/lessons');
  await page.locator('#cb-nav').getByRole('link', { name: 'Just play' }).click();
  await expect(page).toHaveURL('/playing');
});

for (const path of ['/', '/learning', '/playing', '/other']) test(`${path} fits a small phone`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await asGuest(page);
  await page.goto(path);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

for (const w of [320, 360, 390, 430, 620, 780, 1000]) test(`the three sides and the account fit the menu bar at ${w} px`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 700 });
  await newAccount(page);
  for (const lang of ['en', 'de', 'it', 'ta', 'hi']) {
    await page.goto('/other?lang=' + lang);
    await expect(page.locator('#cb-nav .nv-switch a')).toHaveCount(3);
    await expect(page.locator('#ub-name')).not.toBeEmpty();
    await page.evaluate(() => document.fonts.ready);
    const [wide, gap] = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return [document.documentElement.scrollWidth, r('.nv-right').left - r('.nv-switch').right]; });
    expect(wide, lang).toBeLessThanOrEqual(w);
    expect(gap, lang).toBeGreaterThanOrEqual(0);
  }
});

test('old links to the board still open it', async ({ page }) => {
  await asGuest(page);
  await page.goto('/?strength=e1000');
  await expect(page).toHaveURL('/board');
  await expect(page.locator('#board')).toBeVisible();
});

test('the old map with five islands leads to the two choices', async ({ page }) => {
  await asGuest(page);
  await page.goto('/islands');
  await expect(page).toHaveURL('/');
  await expect(page.locator('.choice')).toHaveCount(2);
});

test('a game that is not finished is one tap away, and stays after a reload', async ({ page }) => {
  await asGuest(page);
  await page.goto('/');
  await expect(page.locator('#last-game')).toBeHidden();
  await page.goto('/board?side=white&fen=' + encodeURIComponent('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'));
  await page.locator('#board .sq[data-sq="e2"]').click();
  await page.locator('#board .sq[data-sq="e4"]').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('chess960-vs-stockfish-v1')).moves.length)).toBeGreaterThan(0);
  await page.reload();
  await expect(page).toHaveURL('/board');
  await page.goto('/');
  await page.getByRole('link', { name: 'Back to your last game' }).click();
  await expect(page).toHaveURL('/board');
  await expect(page.locator('#board .sq[data-sq="e4"] .pc')).toBeVisible();
});
