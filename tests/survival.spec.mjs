// Puzzle Survival: no clock, harder after every solved puzzle, and three mistakes end the run.
import { devices } from '@playwright/test';
import { test, expect, newAccount, asGuest } from './helpers.mjs';

const top = page => page.locator('#survival-top'), next = page => page.locator('#b-next');
const ready = page => expect(page.locator('#status-text')).toContainText('Your turn');
const current = page => page.evaluate(() => ({ id: __pz.P.id, rating: __pz.P.rating }));
async function open(page) {
  await page.goto('/puzzles?mode=survival');
  await expect(page.locator('#status-text')).toContainText('three mistakes');
  await expect(next(page)).toHaveText('Start');
}
// Plays the whole answer and waits for the next puzzle.
async function solve(page) {
  await ready(page);
  const id = (await current(page)).id;
  await expect.poll(() => page.evaluate(id => {
    if (__pz.P.id === id && !__pz.P.done && __pz.P.pos.turn === __pz.P.color) __pz.tryMove(__pz.solutionMove());
    return __pz.P.id;
  }, id), { intervals: [200] }).not.toBe(id);
  await ready(page);
}
async function miss(page) {
  await ready(page);
  await page.evaluate(() => {
    const s = __pz.solutionMove(), same = m => m.from === s.from && m.to === s.to;
    const wrong = __pz.legalMoves().find(m => {
      const after = __pz.P.pos.clone(); after.play(m);
      const pawn = __pz.P.pos.board.get(m.from).role === 'pawn' && (m.to < 8 || m.to > 55);
      return !same(m) && !pawn && !after.isCheckmate();
    });
    __pz.tryMove(wrong);
  });
}

test('gets harder, shows the answer after a mistake, and ends after three', async ({ page }) => {
  const name = await newAccount(page);
  await open(page);
  await next(page).click();
  await ready(page);
  await expect(page.locator('#b-hint')).toBeHidden();
  await expect(page.locator('#b-solution')).toBeHidden();
  const seen = [await current(page)];
  for (let i = 0; i < 4; i++) { await solve(page); seen.push(await current(page)); }
  await expect(top(page)).toContainText('Solved 4');
  expect(new Set(seen.map(p => p.id)).size, 'no puzzle comes twice').toBe(5);
  seen.forEach((p, i) => expect(Math.abs(p.rating - (600 + 50 * i)), 'close to the level').toBeLessThanOrEqual(60));

  await miss(page);
  await expect(top(page)).toContainText('♥♥♡');
  await expect.poll(() => page.evaluate(() => __pz.P.idx === __pz.P.moves.length), 'the answer is played').toBe(true);
  await next(page).dblclick(); // a double tap must not skip a puzzle
  await ready(page);
  expect(await page.evaluate(() => __pz.survival.used.length)).toBe(6);
  await miss(page);
  await next(page).click();
  await miss(page);
  await expect(top(page)).toContainText('♡♡♡');
  await expect(page.locator('#status-text')).toContainText('You solved 4');
  await expect(page.locator('#status-text')).toContainText('personal best');
  await expect(next(page)).toHaveText('Play again');

  await expect.poll(async () => (await (await page.request.get('/api/puzzles/me')).json()).stats.survival_best).toBe(4);
  const { survival } = await (await page.request.get('/api/leaderboards')).json();
  expect(survival.find(r => r.username === name)).toMatchObject({ score: 4, me: true });
  // A lower score never replaces the best one.
  expect(await (await page.request.post('/api/puzzles/survival', { data: { score: 2 } })).json()).toEqual({ best: 4 });

  await next(page).click();
  await ready(page);
  await expect(top(page)).toContainText('Solved 0');
  await expect(top(page)).toContainText('♥♥♥');
});

test('a run survives reloading the page and visiting another tab', async ({ page }) => {
  await asGuest(page);
  await open(page);
  await next(page).click();
  await solve(page);
  await miss(page);
  await next(page).click();
  await ready(page);
  const before = await current(page);
  await page.reload();
  await expect(page.locator('#status-text')).toContainText('Your run is saved: 1 solved');
  await next(page).click();
  await ready(page);
  expect(await current(page), 'the same puzzle, so a reload is no way to skip one').toEqual(before);
  await expect(top(page)).toContainText('♥♥♡');

  await page.locator('#t-daily').click();
  await expect(top(page)).toBeHidden();
  await page.locator('#t-survival').click();
  await next(page).click();
  await ready(page);
  expect(await current(page)).toEqual(before);

  await page.locator('#sv-restart').click();
  await expect(top(page)).toContainText('Solved 1');
  await page.locator('#sv-restart').click();
  await expect(top(page)).toContainText('Solved 0');
  await expect(page.locator('#sv-best')).toHaveText('1');
});

test('guests get three runs a day', async ({ page }) => {
  await asGuest(page);
  await open(page);
  await next(page).click();
  await ready(page);
  for (let i = 0; i < 2; i++) { await page.locator('#sv-restart').click(); await page.locator('#sv-restart').click(); await ready(page); }
  await page.locator('#sv-restart').click(); await page.locator('#sv-restart').click();
  await expect(page.locator('#limit-box')).toContainText('today’s 3 free Puzzle Survival runs');
});

test('fits on a phone', async ({ browser, baseURL }) => {
  const { viewport, deviceScaleFactor } = devices['iPhone 15'];
  const context = await browser.newContext({ baseURL, viewport, deviceScaleFactor, ignoreHTTPSErrors: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  await asGuest(page);
  await open(page);
  await next(page).click();
  await ready(page);
  await miss(page);
  await expect(next(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'page wider than the phone').toBeLessThanOrEqual(0);
  await context.close();
});
