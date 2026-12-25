// What's new (/whats-new): the list, also when it is empty, its links, and the small sign that something was added.
import { test, expect, newAccount } from './helpers.mjs';
import { NEWS, newsLead } from '../src/whats-new.mjs';

const DAY = 864e5, NOW = Date.parse('2027-01-10');
const dot = page => page.locator('#cb-nav .nv-switch a[data-to="other"]').evaluate(a => getComputedStyle(a, '::after').content !== 'none');
const seen = (page, n) => page.evaluate(n => { localStorage.setItem('cb-first-puzzle', '1'); if (n === null) localStorage.removeItem('cb-news-2'); else localStorage.setItem('cb-news-2', n); }, n);
// The sign is tested with a list of its own length, so these tests don't depend on what is listed today.
const listOf = async (page, count, until) => {
  await page.clock.setFixedTime(NOW);
  await page.route(url => ['/playing', '/other', '/whats-new'].includes(url.pathname), async route => {
    const response = await route.fetch(), html = await response.text();
    expect(html).toMatch(/window\.cbNews = \[\d+, \d+\]/);
    await route.fulfill({ response, body: html.replace(/window\.cbNews = \[\d+, \d+\]/, `window.cbNews = [${count}, ${until}]`) });
  });
};

test('every update is listed, the newest day is open, and older days open with a tap', async ({ page }) => {
  await page.goto('/whats-new');
  await expect(page.locator('h1')).toHaveText('What’s new');
  await expect(page.locator('main .lead')).toHaveText(newsLead());
  await expect(page.locator('.list > *')).toHaveCount(NEWS.length);
  await expect(page.locator('details')).toHaveCount(new Set(NEWS.map(n => n.date)).size);
  if (!NEWS.length) return;
  await expect(page.locator('.list b').first()).toHaveText(NEWS[0].en[0]);
  await expect(page.locator('details').first()).toHaveAttribute('open', '');
  const old = page.locator('details:not([open])').last();
  if (!await old.count()) return;
  const last = page.locator('details').last();
  await expect(last.locator('.list > *').first()).toBeHidden();
  await last.locator('summary').click();
  await expect(last.locator('.list > *').first()).toBeVisible();
});

test('every link opens the page it promises', async ({ page }) => {
  test.skip(!NEWS.length, 'the list is empty');
  test.slow();
  await newAccount(page);
  for (const to of new Set(NEWS.map(n => n.to).filter(t => t && t[0] === '/'))) {
    expect((await page.goto(to)).status(), to).toBe(200);
    expect(page.url(), to).toBe(new URL(to, page.url()).href);
    await page.waitForTimeout(400); // time for the page's own scripts and requests
  }
  if (!NEWS.some(n => n.to === '#colours')) return;
  await page.goto('/whats-new');
  await page.locator('.list a[href="#colours"]').first().click();
  await expect(page.locator('#nv-colors-dd')).toBeVisible();
});

test('a dot on Other and "New" in its list, until the page has been opened', async ({ page }) => {
  await listOf(page, 3, NOW + 13 * DAY);
  await page.goto('/playing');
  expect(await dot(page), 'someone who has only just arrived').toBe(false);
  await seen(page, 1);
  await page.goto('/playing');
  expect(await dot(page)).toBe(true);
  await page.goto('/other');
  await expect(page.locator('section .new')).toHaveText('New');
  await page.locator('section a[href="/whats-new"]').click();
  await expect(page.locator('.list .new')).toHaveCount(Math.min(2, NEWS.length));
  await page.goto('/other');
  await expect(page.locator('section a[href="/whats-new"]')).toBeVisible();
  await expect(page.locator('section .new')).toHaveCount(0);
  expect(await dot(page)).toBe(false);
});

test('players from before this page get the dot once, and it goes away by itself after two weeks', async ({ page }) => {
  await listOf(page, 1, NOW + DAY);
  await page.goto('/playing');
  await seen(page, null);
  await page.goto('/playing');
  expect(await dot(page)).toBe(true);
  await page.clock.setFixedTime(NOW + 2 * DAY);
  await page.goto('/playing');
  expect(await dot(page)).toBe(false);
});

test('no dot while the list is empty, and the first update after that shows it', async ({ page }) => {
  await listOf(page, 0, 0);
  await page.goto('/playing');
  await page.evaluate(() => localStorage.setItem('cb-news', '63')); // had seen all of the list that was emptied
  await page.goto('/other');
  expect(await dot(page)).toBe(false);
  await expect(page.locator('section .new')).toHaveCount(0);
  await page.goto('/whats-new');
  await page.unrouteAll();
  await listOf(page, 1, NOW + 14 * DAY);
  await page.goto('/playing');
  expect(await dot(page)).toBe(true);
});
