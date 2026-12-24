// Every page opens, without script errors or missing files (helpers.mjs watches for those).
import { test, expect, newAccount, asGuest } from './helpers.mjs';

const EVERYONE = ['/', '/learning', '/playing', '/login', '/privacy', '/credits', '/terms', '/refunds', '/contact', '/game-of-the-week', '/gif', '/games', '/embed', '/embed/daily', '/openings/', '/learn/'];
const GUEST = ['/', '/board', '/learning', '/playing', '/coach', '/ladder', '/find-my-elo', '/pro', '/challenge', '/level', '/leaderboard', '/leagues', '/puzzles', '/lessons', '/school', '/traps', '/games/guess', '/story', '/legends', '/endgames', '/endgames/tablebase', '/coords', '/vision', '/opening-quiz', '/clock', '/analysis'];
const ACCOUNT = ['/stats', '/database', '/bughouse', '/profile', '/settings', '/friends', '/achievements', '/blindfold', '/report', '/training', '/repertoire', '/play', '/tournaments', '/clubs', '/rooms'];

async function opens(page, path) {
  const res = await page.goto(path);
  expect(res.status(), path).toBe(200);
  expect(new URL(page.url()).pathname, 'stays on the page').toBe(path);
  await expect(page).toHaveTitle(/CheckBlitz|Rook/);
  await expect(page.locator('body')).toContainText(/\w{3}/);
  await page.waitForTimeout(400); // time for the page's own scripts and requests
}
for (const path of EVERYONE) test(`visitor: ${path}`, async ({ page }) => { await opens(page, path); });
for (const path of GUEST) test(`guest: ${path}`, async ({ page }) => { await asGuest(page); await opens(page, path); });
for (const path of [...GUEST, ...ACCOUNT]) test(`player: ${path}`, async ({ page }) => { await newAccount(page); await opens(page, path); });
test('admin: /admin', async ({ page }) => { await newAccount(page, { admin: true }); await opens(page, '/admin'); await opens(page, '/admin/puzzle'); });

test('pages for players ask visitors to log in, and /admin is only for admins', async ({ page }) => {
  for (const path of [...ACCOUNT, '/admin', '/admin/puzzle']) {
    await page.goto(path);
    expect(new URL(page.url()).pathname, path).toBe('/login');
  }
  await newAccount(page);
  for (const path of ['/admin', '/admin/puzzle']) {
    await page.goto(path);
    expect(new URL(page.url()).pathname, path).toBe('/');
  }
  expect((await page.request.get('/api/admin/users')).status()).toBe(403);
});

test('search engines may read the page about finding your Elo', async ({ page }) => {
  expect(await (await page.request.get('/robots.txt')).text()).toContain('Allow: /find-my-elo$');
});

test('every lesson exercise has an answer that can be played', async ({ page }) => {
  await newAccount(page);
  await page.goto('/lessons');
  const broken = await page.evaluate(() => {
    history.replaceState = () => {}; // Safari allows only 100 address changes in 10 seconds
    const L = window.__lessons, bad = [];
    for (const lesson of L.LESSONS) lesson.exercises.forEach((_, i) => { L.startLesson(lesson, i); if (!L.firstAnswer()) bad.push(`${lesson.id} ${i + 1}`); });
    return bad;
  });
  expect(broken).toEqual([]);
});
