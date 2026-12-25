// What's new (/whats-new): the list, its links, and the small sign that something was added.
import { test, expect, newAccount } from './helpers.mjs';
import { NEWS } from '../src/whats-new.mjs';

const dot = page => page.locator('#cb-nav .nv-switch a[data-to="other"]').evaluate(a => getComputedStyle(a, '::after').content !== 'none');
const seen = (page, n) => page.evaluate(n => { localStorage.setItem('cb-first-puzzle', '1'); if (n === null) localStorage.removeItem('cb-news'); else localStorage.setItem('cb-news', n); }, n);
const onDay = (page, days) => page.clock.setFixedTime(Date.parse(NEWS[0].date) + days * 864e5);

test('every update is listed, the newest day is open, and older days open with a tap', async ({ page }) => {
  await page.goto('/whats-new');
  await expect(page.locator('.list > *')).toHaveCount(NEWS.length);
  await expect(page.locator('.list b').first()).toHaveText(NEWS[0].en[0]);
  await expect(page.locator('details').first()).toHaveAttribute('open', '');
  const old = page.locator('details').last();
  await expect(old.locator('a').first()).toBeHidden();
  await old.locator('summary').click();
  await expect(old.locator('a').first()).toBeVisible();
});

test('every link opens the page it promises', async ({ page }) => {
  test.slow();
  await newAccount(page);
  for (const to of new Set(NEWS.map(n => n.to).filter(t => t && t[0] === '/'))) {
    expect((await page.goto(to)).status(), to).toBe(200);
    expect(page.url(), to).toBe(new URL(to, page.url()).href);
    await page.waitForTimeout(400); // time for the page's own scripts and requests
  }
  await page.goto('/whats-new');
  await page.locator('.list a[href="#colours"]').first().click();
  await expect(page.locator('#nv-colors-dd')).toBeVisible();
});

test('a dot on Other and "New" in its list, until the page has been opened', async ({ page }) => {
  await onDay(page, 1);
  await page.goto('/playing');
  expect(await dot(page), 'someone who has only just arrived').toBe(false);
  await seen(page, NEWS.length - 2);
  await page.goto('/playing');
  expect(await dot(page)).toBe(true);
  await page.goto('/other');
  await expect(page.locator('section .new')).toHaveText('New');
  await page.locator('section a[href="/whats-new"]').click();
  await expect(page.locator('.list .new')).toHaveCount(2);
  await page.goto('/other');
  await expect(page.locator('section a[href="/whats-new"]')).toBeVisible();
  await expect(page.locator('section .new')).toHaveCount(0);
  expect(await dot(page)).toBe(false);
});

test('players from before this page get the dot once, and it goes away by itself after two weeks', async ({ page }) => {
  await onDay(page, 1);
  await page.goto('/playing');
  await seen(page, null);
  await page.goto('/playing');
  expect(await dot(page)).toBe(true);
  await onDay(page, 15);
  await page.goto('/playing');
  expect(await dot(page)).toBe(false);
});
