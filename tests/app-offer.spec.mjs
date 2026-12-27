// The offer to install the site as an app: after a few games, once, on a page between things, with one button.
import { readFileSync } from 'node:fs';
import { devices } from '@playwright/test';
import { test, expect, newAccount, post } from './helpers.mjs';

const game = { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4', 'e7e5'], player_color: 'white', result: 'loss', termination: 'Resignation' };
const play = async (page, n) => { for (let i = 0; i < n; i++) await post(page, '/api/games', game); };
const pop = page => page.locator('#app-pop');
// Stands in for Chrome, which says by itself that a site can be installed (not in tests).
const chrome = (page, after = 0) => page.addInitScript(after => {
  window.asked = 0;
  addEventListener('load', () => setTimeout(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.asked++; window.byPress = navigator.userActivation.isActive; }; dispatchEvent(e); }, after));
}, after);
const quiet = async page => { await expect(page.locator('#ub-name')).not.toBeEmpty(); await page.waitForTimeout(1500); await expect(pop(page)).toHaveCount(0); };
const counted = page => { const seen = []; page.on('request', r => { if (r.url().endsWith('/api/count')) seen.push(r.postDataJSON().what); }); return seen; };

test('after three games one press opens the browser’s install box, and it never comes back', async ({ page }) => {
  await chrome(page); await newAccount(page);
  const seen = counted(page);
  await play(page, 2);
  await page.goto('/playing'); await quiet(page); // too early
  await play(page, 1);
  for (const url of ['/board', '/puzzles', '/settings']) { await page.goto(url); await quiet(page); } // busy there
  await page.goto('/playing');
  await expect(pop(page)).toBeVisible();
  await expect(pop(page).getByRole('button')).toHaveText(['Install', 'Not now']);
  expect(await page.evaluate(() => window.asked)).toBe(0);
  await pop(page).getByRole('button', { name: 'Install' }).click();
  expect(await page.evaluate(() => [window.asked, window.byPress])).toEqual([1, true]);
  await expect(page.locator('#app-pop, #install-sheet')).toHaveCount(0); // no guide
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  await expect.poll(() => seen).toEqual(['app-offer', 'app-install']);
  await page.reload(); await quiet(page);
});

test('“Not now” is the last word, also for the next player in this browser', async ({ page }) => {
  await chrome(page); await newAccount(page); await play(page, 3);
  await page.goto('/other');
  await pop(page).getByRole('button', { name: 'Not now' }).click();
  await expect(pop(page)).toHaveCount(0);
  await page.goto('/learning'); await quiet(page);
  await newAccount(page); await play(page, 3);
  await page.goto('/other'); await quiet(page);
  await expect(page.locator('#cb-nav .install-app')).not.toHaveAttribute('hidden'); // still in the account menu
});

test('it waits when another message is there, and comes on the next page', async ({ page }) => {
  await newAccount(page); await play(page, 3);
  const { user } = await (await page.request.get('/api/me')).json(); let notice = { id: 7, kind: 'invite', title: 'You won 7 days of Pro!', body: 'Thank you!' };
  await page.route('**/api/me', r => r.fulfill({ json: { user: { ...user, notice } } }));
  await page.route('**/api/notices/seen', r => r.fulfill({ json: { ok: true } }));
  await chrome(page);
  await page.goto('/other');
  await expect(page.locator('#cb-notice')).toBeVisible(); await quiet(page);
  notice = null;
  await page.goto('/other');
  await expect(pop(page)).toBeVisible();
});

test('a browser that takes long to say so gets it on another page', async ({ page }) => {
  await newAccount(page); await play(page, 3);
  await chrome(page, 12000);
  await page.goto('/other');
  await page.waitForFunction(() => performance.now() > 14000);
  await expect(pop(page)).toHaveCount(0);
});

test('nobody is asked where it can’t be installed', async ({ page }) => {
  await newAccount(page); await play(page, 3);
  await page.goto('/other'); await quiet(page);
});

for (const [name, ua, shows] of [
  ['Safari', devices['iPhone 15'].userAgent, true],
  ['Chrome', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1', true],
  ['the browser inside Instagram', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 Instagram 350.0.0', false],
]) test.describe(`iPhone, ${name}`, () => {
  test.use({ userAgent: ua, viewport: { width: 393, height: 659 } });
  test(shows ? 'one picture and one line, once' : 'nothing', async ({ page }) => {
    await newAccount(page); await play(page, 3);
    await page.goto('/playing');
    if (!shows) return quiet(page);
    await expect(pop(page)).toContainText('Tap Share, then Add to Home Screen.');
    await pop(page).getByRole('button', { name: 'Not now' }).click();
    await page.reload(); await quiet(page);
  });
});

test('ten puzzles count as well, and the words come in the player’s language', async ({ page }) => {
  await chrome(page); await newAccount(page);
  const file = JSON.parse(readFileSync(new URL('../public/data/puzzles/r1200.json', import.meta.url))), list = (file.puzzles || file).slice(0, 10);
  const solve = p => post(page, '/api/puzzles/result', { id: p[0], band: 1200, ok: false });
  for (const p of list.slice(1)) await solve(p);
  expect(await (await page.request.get('/api/app-offer')).json()).toEqual({ offer: false });
  await solve(list[0]);
  await page.goto('/playing?lang=de');
  await expect(pop(page)).toContainText('Hol dir CheckBlitz als App');
  await expect(pop(page)).toContainText('auch ohne Internet');
  await expect(pop(page).getByRole('button')).toHaveText(['Installieren', 'Nicht jetzt']);
});
