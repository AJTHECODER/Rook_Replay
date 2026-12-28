// Every page opens, without script errors or missing files (helpers.mjs watches for those).
import { test, expect, newAccount, asGuest, post, PASSWORD } from './helpers.mjs';

const EVERYONE = ['/', '/learning', '/playing', '/other', '/whats-new', '/login', '/privacy', '/credits', '/terms', '/refunds', '/contact', '/game-of-the-week', '/gif', '/games', '/embed', '/embed/daily', '/duel', '/openings/', '/learn/'];
const GUEST = ['/', '/board', '/learning', '/playing', '/other', '/whats-new', '/coach', '/ladder', '/find-my-elo', '/pro', '/challenge', '/level', '/leaderboard', '/leagues', '/puzzles', '/puzzle-maker', '/lessons', '/school', '/opening-study', '/traps', '/mates', '/two-minute-lesson', '/won-game', '/games/guess', '/story', '/quests', '/passport', '/legends', '/endgames', '/endgames/ladder', '/endgames/tablebase', '/coords', '/vision', '/opening-quiz', '/clock', '/two-players', '/offline', '/analysis'];
const ACCOUNT = ['/stats', '/database', '/bughouse', '/profile', '/settings', '/friends', '/rivals', '/achievements', '/blindfold', '/report', '/training', '/repertoire', '/play', '/tournaments', '/clubs', '/rooms'];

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
// Leaving while a long list is still arriving looks like an error in Safari's engine, so the first page finishes loading first.
test('admin: /admin', async ({ page }) => { await newAccount(page, { admin: true }); await opens(page, '/admin'); await page.waitForLoadState('networkidle'); await opens(page, '/admin/puzzle'); await opens(page, '/admin/instagram'); });

test('pages for players ask visitors to log in, and /admin is only for admins', async ({ page }) => {
  for (const path of [...ACCOUNT, '/admin', '/admin/puzzle', '/admin/instagram']) {
    await page.goto(path);
    expect(new URL(page.url()).pathname, path).toBe('/login');
  }
  await newAccount(page);
  for (const path of ['/admin', '/admin/puzzle', '/admin/instagram']) {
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

test('famous games: no games without names in the lists, and Philidor is spelled right', async ({ page }) => {
  await page.goto('/games');
  await expect(page.locator('.list a')).toHaveCount(2);
  await expect(page.locator('.list')).toContainText('Smith vs François Andre Philidor');
  await expect(page.locator('.sub')).toContainText('2 games');
  expect((await (await page.request.get('/sitemap-games.xml')).text()).match(/games\/\d+-[^<]*/g)).toEqual(['games/160-smith-vs-francois-andre-philidor-1790', 'games/161-gioachino-greco-vs-1620']);
  await page.goto('/games/160-smith-vs-fran-ois-andre-philidor-1790'); // the old address goes to the new one
  await expect(page).toHaveURL('/games/160-smith-vs-francois-andre-philidor-1790');
  await expect(page.locator('h1')).toHaveText('Smith vs François Andre Philidor');
});

test('long names stay on a phone’s screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  const username = 'W'.repeat(20 - Date.now().toString(36).length) + Date.now().toString(36).toUpperCase();
  await post(page, '/api/signup', { username, password: PASSWORD, code: 'TESTPLAY' });
  const { id } = await post(page, '/api/games', { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4', 'e7e5'], player_color: 'white', preset: 'e800', result: 'win', termination: 'Checkmate' });
  await page.request.put(`/api/games/${id}/name`, { data: { name: 'my_best_game_ever_against_stockfish_800_yesss' } });
  const { token } = await post(page, `/api/games/${id}/share`);
  for (const [path, box, text] of [['/profile', '#pf-name', username], ['/g/' + token, '#title', 'my_best_game'], ['/gif', '#my-games', 'my_best_game']]) {
    await page.goto(path);
    await expect(page.locator(box)).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
  }
});

test('small things that were wrong: Pro labels can be read, one name for Puzzle Sprint, the logo has a name', async ({ page }) => {
  await asGuest(page);
  await page.setViewportSize({ width: 360, height: 700 });
  for (const path of ['/pro', '/leaderboard']) {
    await page.goto(path);
    await expect(page.locator('body')).toContainText('Puzzle Sprint');
    await expect(page.locator('body')).not.toContainText('Puzzle Rush');
    await expect(page.getByRole('link', { name: 'CheckBlitz', exact: true })).toHaveAttribute('href', '/');
  }
  const rows = page.getByRole('row');
  await page.goto('/pro');
  await expect(rows.filter({ hasText: 'Play your friends' })).toContainText('Join by link');
  await page.goto('/challenge');
  const { gold, sun } = await page.evaluate(() => { const at = c => { const b = document.createElement('a'); b.className = 'go gold'; if (c) b.style.background = c; document.body.append(b); return getComputedStyle(b).backgroundColor; }; return { gold: at(''), sun: at('var(--sun)') }; });
  expect(gold).toBe(sun);
  await page.setViewportSize({ width: 900, height: 700 });
  await page.goto('/openings/italian-game/');
  const gap = await page.evaluate(() => document.querySelector('.hero .board').getBoundingClientRect().top - document.querySelector('.top .btn').getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(16);
});

// Payments are off in the tests, so the plan the page asks for is changed to show the box where people pay.
test('the refund policy is shown next to the pay buttons', async ({ page }) => {
  await newAccount(page, { free: true });
  await page.route('**/api/plan', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), payments: { month: 9900, year: 79900 } } });
  });
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto('/pro');
  const box = page.locator('#buy-card');
  await expect(box.getByRole('button', { name: '1 month · ₹99' })).toBeVisible();
  await expect(box).toContainText('Money back within 7 days of paying, for any reason.');
  const policy = box.getByRole('region', { name: 'Refunds and cancellation' });
  await expect(policy).toContainText('within 7 days of paying');
  await expect(policy.getByRole('link', { name: 'Read the full refunds and cancellation policy' })).toHaveAttribute('href', '/refunds');
  expect(await policy.evaluate(el => Math.min(...[...el.querySelectorAll('li, p')].map(x => parseFloat(getComputedStyle(x).fontSize))))).toBeGreaterThanOrEqual(16); // not in tiny print
  // The page that the link opens states the same rule.
  await page.goto('/refunds');
  await expect(page.locator('main')).toContainText('within 7 days of paying');
});
