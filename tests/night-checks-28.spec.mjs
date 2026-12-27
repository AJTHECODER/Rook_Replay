// What the night checks of 27 to 28 December 2026 found.
import { test, expect, newAccount, asGuest } from './helpers.mjs';

test('long words fit the lists of Training, Just play and Other on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await asGuest(page);
  for (const lang of ['ta', 'de', 'hi', 'it']) {
    await page.goto('/other');
    await page.evaluate(lang => localStorage.setItem('cb-lang', lang), lang);
    for (const url of ['/learning', '/playing', '/other']) {
      await page.goto(url);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('html')).not.toHaveClass(/cb-lang-wait/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${url} in ${lang}`).toBeLessThanOrEqual(320);
    }
  }
});

test('a screen reader says what the choices and boxes are for', async ({ page }) => {
  await newAccount(page);
  await page.goto('/coords');
  for (const name of ['Mode', 'Play as', 'Pieces', 'Labels']) await expect(page.getByLabel(name, { exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.goto('/profile');
  await expect(page.getByLabel('Your invite link')).toHaveValue(/invite/);
  await page.waitForLoadState('networkidle'); // Safari calls it an error when a page is left while it loads
  await page.goto('/embed');
  await expect(page.getByLabel('Code for your website')).toHaveValue(/iframe/);
});
