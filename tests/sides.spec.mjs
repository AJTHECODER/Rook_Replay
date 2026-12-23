// School and Just play: the choice on the home page, what each side holds, and moving between them.
import { test, expect, newAccount, asGuest } from './helpers.mjs';
import { SIDES } from '../tools/sides.mjs';

const side = page => page.locator('#cb-nav .nv-switch .on').getAttribute('data-to');
const items = id => SIDES[id].groups.flatMap(g => g[1]);

for (const who of ['visitor', 'player']) test(`a ${who} picks a side on the home page`, async ({ page }) => {
  if (who === 'player') await newAccount(page);
  for (const [button, path, name] of [['Go to school', '/learning', 'School'], ['Start playing', '/playing', 'Just play']]) {
    await page.context().clearCookies({ name: 'cb_guest' });
    await page.goto('/');
    await page.getByRole('link', { name: button }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  }
});

test('each side shows only its own pages, and nothing twice', async ({ page }) => {
  await newAccount(page);
  for (const [id, s] of Object.entries(SIDES)) {
    await page.goto(s.path);
    expect(await page.locator('main a').evaluateAll(l => l.map(a => a.getAttribute('href')))).toEqual(items(id).map(i => i[0]));
    expect(await side(page)).toBe(id);
  }
  const all = [...items('school'), ...items('play')].map(i => i[0]);
  expect(new Set(all).size).toBe(all.length);
});

for (const [w, h] of [[1366, 650], [1280, 720], [820, 1100], [390, 700], [360, 640]]) test(`the two islands fit a ${w} x ${h} screen without scrolling`, async ({ page }) => {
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
  for (const id of ['school', 'play']) for (const [href] of items(id)) {
    if (href === '/clock') continue; // full screen, without the menu
    const res = await page.goto(href);
    expect(res.status(), href).toBe(200);
    if (href === '/games') continue; // made by the server
    expect(await side(page), href).toBe(id);
    // Leaving while the page still loads its engine counts as a problem in Safari. Some pages never stop asking for news, so don't wait forever.
    await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  }
});

test('pages on neither side keep the side you were on', async ({ page }) => {
  await newAccount(page);
  for (const [path, id] of [['/lessons', 'school'], ['/ladder', 'play']]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await page.goto('/stats');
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

for (const path of ['/', '/learning', '/playing']) test(`${path} fits a small phone`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await asGuest(page);
  await page.goto(path);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('old links to the board still open it', async ({ page }) => {
  await asGuest(page);
  await page.goto('/?strength=e1000');
  await expect(page).toHaveURL('/board');
  await expect(page.locator('#board')).toBeVisible();
});

test('the old map with five islands leads to the two', async ({ page }) => {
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
