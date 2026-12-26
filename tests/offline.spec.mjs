// Without internet: getting ready, playing a bot and puzzles, everything saved once afterwards, and no old copies of the site.
import { test as base, expect, newAccount, asGuest, square, tap, post } from './helpers.mjs';

const test = base.extend({ expectedProblems: [[/^503 for \//], { option: true }] }); // the page shown in the place of one that isn't here
test.use({ serviceWorkers: 'allow', launchOptions: { args: ['--ignore-certificate-errors'] } });
test.skip(({ browserName }) => browserName !== 'chromium', 'Safari’s engine doesn’t start a service worker with the private copy’s certificate');

const KEY = 'chess960-vs-stockfish-v1';
const games = async page => (await (await page.request.get('/api/games')).json()).games;
const puzzlesPlayed = async page => (await (await page.request.get('/api/puzzles/me')).json()).stats.played;
const worker = page => page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 40_000 });
async function getReady(page) {
  await page.goto('/offline');
  await worker(page);
  await page.reload();
  await page.getByRole('button', { name: 'Get ready for a trip' }).click();
  await expect(page.locator('#say')).toHaveText('This device is ready. You can go offline now.', { timeout: 40_000 });
}
// The board with a position in which the player is about to end the game.
async function board(page, change) {
  await page.goto('/board?strength=e800');
  await expect(square(page, 'e1')).toBeVisible();
  await page.evaluate(([k, change]) => {
    const s = JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(k)), change)), o = 'rook-replay-settings';
    localStorage.setItem(o, JSON.stringify({ ...JSON.parse(localStorage.getItem(o) || '{}'), autoReview: false }));
    addEventListener('pagehide', () => localStorage.setItem(k, s));
  }, [KEY, change]);
  await page.reload();
  await expect(square(page, 'e1')).toBeVisible();
}
const WIN = { startFen: '7k/Q7/7K/8/8/8/8/8 w - - 0 1', moves: [], player: 'white', saved: false, savedId: null, saveKey: null };
const solve = page => expect.poll(() => page.evaluate(() => { if (!window.__pz) return false; if (__pz.P && !__pz.P.done && __pz.P.pos.turn === __pz.P.color) __pz.tryMove(__pz.solutionMove()); return !!__pz.P && __pz.P.done; }), { intervals: [200] }).toBe(true);

test('a trip: get ready, play a bot and puzzles without internet, and all of it is saved once', async ({ page, context }) => {
  test.slow();
  await newAccount(page);
  await getReady(page);
  await context.setOffline(true);
  await page.goto('/');
  await expect(page).toHaveURL('/offline');
  await expect(page.locator('h1')).toHaveText('You have no internet');
  await expect(page.locator('.games a.yes')).toHaveCount(3);
  await expect(page.locator('#nv-offline')).toBeVisible();
  await page.goto('/friends'); // never opened on this device
  await expect(page.locator('#lead')).toContainText('That page needs internet');

  // A bot answers.
  await page.locator('.games a', { hasText: 'Play a bot' }).click();
  await expect(square(page, 'e1')).toBeVisible();
  await tap(page, 'e2', 'e4');
  await expect.poll(() => page.evaluate(() => __chessApp.state.moves.length), { timeout: 40_000 }).toBe(2);
  await board(page, WIN);
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#flash')).toContainText('this game is kept on this device');

  await page.goto('/puzzles');
  await solve(page);
  await page.locator('#b-next').click();
  await expect.poll(() => page.evaluate(() => window.__pz && __pz.P && !__pz.P.done)).toBe(true);
  await solve(page);
  await expect(page.locator('#unsaved')).toContainText('your last 2 results are kept on this device');
  const solved = await page.evaluate(() => JSON.parse(localStorage.getItem('cb-puzzles-unsaved-' + localStorage.getItem('cb-owner'))).map(x => x.body.id));
  expect(new Set(solved).size).toBe(2);
  await page.reload(); // the same puzzles don't come again
  await expect.poll(() => page.evaluate(() => window.__pz && __pz.P && __pz.P.id)).toBeTruthy();
  expect(solved).not.toContain(await page.evaluate(() => __pz.P.id));
  await page.locator('#t-rush').click();
  await page.locator('#rush-start').click();
  await expect(page.locator('#status-text')).toContainText('Puzzle Sprint needs internet');

  await page.goto('/offline');
  await expect(page.locator('#waiting')).toHaveText('Waiting to be saved: 3');
  const second = await context.newPage(); // two tabs, and both notice the internet
  await second.goto('/offline');
  await context.setOffline(false);
  await expect(page.locator('#waiting')).toHaveText('Everything is saved.', { timeout: 20_000 });
  await expect(page.locator('#nv-offline')).toBeHidden();
  expect((await games(page)).map(g => g.result)).toEqual(['win']);
  expect(await puzzlesPlayed(page)).toBe(2);
  await page.goto('/board');
  await page.waitForTimeout(1000);
  expect((await games(page)).length).toBe(1);
});

test('without internet a lost game can’t be made undone by taking a move back', async ({ page, context }) => {
  await newAccount(page);
  await getReady(page);
  await context.setOffline(true);
  // White takes the last pawn: only the kings are left, a draw.
  await board(page, { startFen: '7k/8/8/8/8/8/4p3/4K3 w - - 0 1', moves: [], player: 'white', saved: false, savedId: null, saveKey: null, tc: 'none' });
  await tap(page, 'e1', 'e2');
  await expect(page.locator('#flash')).toContainText('this game is kept on this device');
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(() => __chessApp.state.moves.length)).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cb-unsaved-games')).length)).toBe(1);
  await context.setOffline(false);
  await expect.poll(async () => (await games(page)).map(g => g.result), { timeout: 20_000 }).toEqual(['draw']);
});

test('the daily limit of a free account also holds without internet', async ({ page, context }) => {
  await newAccount(page, { free: true });
  await getReady(page);
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('cb-plan')); p.used.puzzle = p.limits.puzzle - 1; localStorage.setItem('cb-plan', JSON.stringify(p)); });
  await context.setOffline(true);
  await page.goto('/puzzles');
  await solve(page);
  await page.locator('#b-next').click();
  await expect(page.locator('#status-text')).toContainText('Daily limit reached');
});

test('an update: the new site comes at once, the engine and puzzles that didn’t change are not fetched again', async ({ page, context }) => {
  await newAccount(page);
  await getReady(page);
  // An older copy of a page than the site has: online it is never what you see.
  const old = path => page.evaluate(async path => {
    const c = await caches.open('rr-pages-v1');
    await c.put(location.origin + path, new Response('<title>An old copy</title><h1>Old</h1>', { headers: { 'content-type': 'text/html', 'x-page-version': '"old"' } }));
  }, path);
  await old('/puzzles');
  await page.goto('/puzzles');
  await expect(page).toHaveTitle(/Chess puzzles/);
  await expect.poll(() => page.evaluate(async () => (await (await caches.match(location.origin + '/puzzles')).text()).includes('Old</h1>'))).toBe(false);

  // As after an update of the site in which one file of puzzles changed: what is here is from an older version.
  const file = '/data/puzzles/r1200.json', version = await page.evaluate(async file => {
    const name = (await caches.keys()).find(k => k.startsWith('rr-assets-')), now = await caches.open(name), older = await caches.open('rr-assets-older');
    for (const r of await now.keys()) await older.put(r, await now.match(r));
    const marks = await (await now.match('/__marks')).json(); marks[file] = ['changed', 1];
    await older.put('/__marks', new Response(JSON.stringify(marks)));
    await (await navigator.serviceWorker.getRegistration()).unregister(); await caches.delete(name);
    localStorage.setItem('cb-kit-at', Date.now());
    return name;
  }, file);
  await page.goto('/coords');
  const asked = []; context.on('request', r => { if (r.serviceWorker()) asked.push(new URL(r.url()).pathname); });
  await expect.poll(() => page.evaluate(() => caches.keys().then(k => k.filter(x => x.startsWith('rr-assets-')))), { timeout: 30_000 }).toEqual([version]);
  const here = await page.evaluate(async v => (await (await caches.open(v)).keys()).map(r => new URL(r.url).pathname), version);
  expect(here).toContain('/engine/stockfish-19-lite-single.wasm');
  expect(here).toContain('/data/puzzles/r1300.json');
  expect(here, 'the one that changed is not carried over').not.toContain(file);
  expect(asked.filter(p => p.startsWith('/engine/') || p.startsWith('/data/puzzles/'))).toEqual([]);
});

test('when no answer comes, the saved copy opens after a few seconds', async ({ page, context }) => {
  await newAccount(page);
  await getReady(page);
  let hang = true;
  await context.route('**/two-players', async r => { if (hang && r.request().serviceWorker()) await new Promise(f => setTimeout(f, 20_000)); await r.continue().catch(() => {}); });
  const t = Date.now();
  await page.goto('/two-players');
  await expect(page.locator('h1').first()).toHaveText('Two players, one device');
  expect(Date.now() - t).toBeGreaterThan(7000);
  expect(Date.now() - t).toBeLessThan(18_000);
  hang = false;
});

test('only what a player needs is fetched, and nothing extra on mobile data', async ({ page }) => {
  await asGuest(page);
  await page.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true, effectiveType: '4g' } }); });
  await page.goto('/coords');
  await worker(page);
  await page.goto('/coords');
  await page.waitForTimeout(17_000);
  expect(await page.evaluate(async () => !!(await caches.match(location.origin + '/board')))).toBe(false);
  await page.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, value: { effectiveType: '4g' } }); });
  await page.goto('/coords');
  await expect.poll(() => page.evaluate(() => !!localStorage.getItem('cb-kit-at')), { timeout: 40_000 }).toBe(true);
  const kept = await page.evaluate(async () => { const all = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) all.push(new URL(r.url).pathname); return all; });
  expect(kept).toEqual(expect.arrayContaining(['/offline', '/board', '/puzzles', '/data/puzzles/r1200.json']));
  expect(kept).not.toContain('/data/human-book.json');
  expect(kept.filter(p => p.startsWith('/data/puzzles/')).length).toBe(3);
});

test('a saved page finds the words of its language after they have changed on the site', async ({ page, context }) => {
  test.slow();
  await asGuest(page);
  await getReady(page);
  await page.evaluate(() => localStorage.setItem('cb-lang', 'de'));
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('de');
  await expect.poll(() => page.evaluate(async () => { for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.includes('/data/lang/de.js')) return true; return false; })).toBe(true);
  // As after an update: only an older copy of the words is on this device.
  const moved = await page.evaluate(async () => {
    let n = 0;
    for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) if (r.url.includes('/data/lang/de.js')) { await c.put(r.url.replace(/\?.*/, '?v=older'), await c.match(r)); await c.delete(r); n++; } }
    return n;
  });
  expect(moved).toBeGreaterThan(0);
  await context.setOffline(true);
  await page.goto('/offline');
  await expect.poll(() => page.evaluate(() => !!window.cbWords && document.documentElement.lang)).toBe('de');
});
