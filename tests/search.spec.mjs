// What Google can read: it gets no answer from /api/ (robots.txt), so the text of these pages must be in the page itself.
import { devices } from '@playwright/test';
import { test, expect, asGuest } from './helpers.mjs';

const PAGES = { '/school': 'Pawn to Queen', '/story': 'Chess story mode', '/learning': 'Training', '/playing': 'Just play', '/other': 'Other', '/mates': 'Checkmate patterns', '/games/guess': 'Guess the move', '/whats-new': 'What’s new',
  '/two-minute-lesson': 'Two-minute lesson', '/opening-study': 'Opening study', '/won-game': 'Win the won game', '/traps': 'Opening traps', '/endgames/ladder': 'Endgame ladder', '/legends': 'Play a legend',
  '/analysis': 'Analysis board', '/game-of-the-week': '🏆 Game of the week', '/opening-quiz': '📖 Opening quiz', '/lessons': 'Lessons', '/endgames': 'Endgames', '/endgames/tablebase': 'Endgames', '/coords': 'Coordinates', '/vision': '👀 Vision trainer', '/level': '🎯 What’s your chess level?', '/challenge': '🏁 Weekly Beat-the-bot challenge' };
const words = text => text.split(/\s+/).filter(Boolean).length;

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('every page has its name and real text, also with no scripts at all', async ({ page, request }) => {
    const robots = await (await request.get('/robots.txt')).text(), seen = new Set();
    expect(robots).not.toMatch(/Allow: \/api\/$/m);
    for (const [path, name] of Object.entries(PAGES)) {
      await page.goto(path);
      await expect(page.locator('h1'), path).toHaveText(name);
      await expect(page.locator('h1'), path).toBeVisible();
      const about = page.locator('.page-about'), text = await about.innerText();
      await expect(about, path).toBeVisible();
      expect(words(text), path).toBeGreaterThan(150);
      expect(text, path).not.toMatch(/undefined|NaN|\[object/);
      const links = await about.locator('a').evaluateAll(l => l.map(a => a.getAttribute('href')));
      expect(links.length, path).toBeGreaterThan(1);
      expect(links, path).not.toContain(path);
      for (const l of links) seen.add(l);
    }
    for (const l of seen) {
      expect((await request.get(l, { maxRedirects: 0 })).status(), l).toBe(200);
      const plain = l.replace(/\?.*/, ''); // Google may open every one of them
      expect(robots.split('\n').some(r => r === `Allow: ${plain}$` || (/^Allow: \/.*[^$]$/.test(r) && plain.startsWith(r.slice(7)))), l + ' in robots.txt').toBe(true);
    }
  });
});

test('with scripts but no answer from /api/, as for Google, no page calls itself missing', async ({ page }) => {
  await page.route('**/api/**', route => route.abort());
  for (const [path, name] of Object.entries(PAGES)) {
    await page.goto(path);
    await expect(page.locator('.page-about'), path).toBeVisible();
    if (path === '/story' || path === '/school') await expect(page.locator('main'), path).toContainText('not loading');
    await expect(page.locator('h1').first(), path).toHaveText(name);
    await expect(page.locator('body'), path).not.toContainText(/couldn’t be opened|not found/i);
  }
});

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor, hasTouch } = devices['iPhone 13'];
  test.use({ viewport, userAgent, deviceScaleFactor, hasTouch });
  test('the text comes after the game or the list, and nothing is too wide', async ({ page }) => {
    await asGuest(page);
    for (const path of Object.keys(PAGES)) {
      await page.goto(path);
      if (await page.locator('main').count()) await expect(page.locator('main'), path).not.toContainText('Opening ' + (path === '/school' ? 'your' : 'the') + ' '); // the page is ready
      expect(await page.evaluate(() => document.querySelector('.page-about').getBoundingClientRect().top - (document.querySelector('main') || document.querySelector('.wrap')).getBoundingClientRect().bottom), path).toBeGreaterThanOrEqual(-1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${path.replace(/\//g, '_')}.png`, fullPage: true });
    }
    // Story mode still fills the screen, with its button in view.
    await page.goto('/story');
    await expect(page.getByRole('button', { name: 'Set sail' })).toBeInViewport();
  });
});

test('every opening and every guide has words of its own, links to others, and a day in the sitemap', async ({ request }) => {
  const map = await (await request.get('/sitemap.xml')).text(), pages = [...map.matchAll(/<loc>https:\/\/checkblitz\.com(\/(?:openings|learn)\/[^<]+)<\/loc><lastmod>\d{4}-\d\d-\d\d<\/lastmod>/g)].map(m => m[1]);
  expect(pages.length).toBeGreaterThan(200);
  const seen = new Set(), leads = new Map(), titles = new Set();
  for (const path of pages) {
    const html = await (await request.get(path)).text(), main = html.slice(html.indexOf('<h1'), html.indexOf('<footer')).replace(/<table[\s\S]*?<\/table>/g, ''), text = main.replace(/<[^>]*>/g, ' ');
    expect(words(text), path).toBeGreaterThan(150);
    expect(text, path).not.toMatch(/undefined|NaN|Lichess/);
    const title = html.match(/<title>(.*?)<\/title>/)[1]; expect(titles.has(title), title).toBe(false); titles.add(title);
    const idea = main.match(path.startsWith('/openings/') ? /The idea<\/h2>\s*<p>(.*?)<\/p>/ : /<h1>[\s\S]*?<p>(?!<span)(.*?)<\/p>/)[1]; expect(seen.has(idea), idea).toBe(false); seen.add(idea);
    for (const [, to] of main.matchAll(/href="(\/(?:openings|learn)\/[^"#]+)"/g)) leads.set(to, (leads.get(to) || new Set()).add(path));
  }
  for (const to of leads.keys()) expect(pages, to).toContain(to);
  for (const path of pages) expect(leads.get(path)?.size || 0, 'links to ' + path).toBeGreaterThan(0);
});

test('the ten best-known openings have words of their own, and every line opens on the analysis board', async ({ page, request }) => {
  const seen = new Set();
  for (const s of ['london-system', 'italian-game', 'ruy-lopez', 'queens-gambit', 'caro-kann-defense', 'french-defense', 'kings-indian-defense', 'scotch-game', 'pirc-defense', 'catalan-opening']) {
    await page.goto(`/openings/${s}/`);
    const text = await page.locator('main').innerText();
    for (const h of ['The idea', 'White’s plan', 'Black’s plan', 'Lines to know', 'A common mistake', 'Is it for you?']) await expect(page.getByRole('heading', { name: h }), s).toBeVisible();
    expect(text, s).not.toMatch(/undefined|Lichess/);
    const own = await page.locator('main > p').allInnerTexts();
    for (const p of own.filter(p => p.length > 80)) { expect(seen.has(p), p).toBe(false); seen.add(p); }
    for (const l of await page.locator('main a[href^="/openings/"]').evaluateAll(l => l.map(a => a.getAttribute('href')))) expect((await request.get(l, { maxRedirects: 0 })).status(), l).toBe(200);
    await expect(page.locator('.board')).toHaveCount(2);
    await page.setViewportSize({ width: 360, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), s).toBeLessThanOrEqual(0);
    if (process.env.SHOTS && s === 'french-defense') { await page.screenshot({ path: process.env.SHOTS + '/o-phone.png', clip: { x: 0, y: 0, width: 360, height: 3400 }, fullPage: true }); await page.setViewportSize({ width: 1200, height: 800 }); await page.screenshot({ path: process.env.SHOTS + '/o-desk.png', clip: { x: 0, y: 0, width: 1200, height: 2300 }, fullPage: true }); }
  }
  await page.goto('/openings/french-defense/');
  await page.locator('main > p a.moves').first().click();
  await expect(page).toHaveURL(/\/analysis/);
});
