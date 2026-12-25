// Bad internet on the learning pages: nothing a player did is lost, and nothing they had is written over.
import { test as base, expect, newAccount, asGuest, tap, post } from './helpers.mjs';

// These tests make saves fail on purpose.
const test = base.extend({ expectedProblems: [[/^500 for \/api\//], { option: true }] });
const LINE = (name, moves) => ({ name, moves: moves.split(' ') });
const MINE = { white: [LINE('Ruy Lopez', 'e2e4 e7e5 g1f3 b8c6 f1b5')], black: [LINE('French', 'e2e4 e7e6')], cards: {} };
const saved = async page => (await (await page.request.get('/api/repertoire')).json()).data;
const names = d => [...d.white, ...d.black].map(l => l.name).sort();
// Requests to `url` fail while `on` is true.
async function breakable(page, url) {
  const s = { on: true };
  await page.route(url, r => s.on ? r.abort() : r.fallback());
  return s;
}
const back = page => page.evaluate(() => window.dispatchEvent(new Event('online')));

test('a repertoire that could not be loaded is not written over', async ({ page }) => {
  await newAccount(page);
  await page.request.put('/api/repertoire', { data: { data: MINE } });
  let puts = 0;
  page.on('request', r => { if (r.method() === 'PUT') puts++; });
  const net = await breakable(page, '**/api/repertoire');
  await page.goto('/repertoire');
  await expect(page.locator('#unsaved')).toContainText('could not be loaded');
  for (const m of ['d2d4', 'd7d5']) await tap(page, m.slice(0, 2), m.slice(2));
  await page.locator('#b-save').click();
  await expect(page.locator('#lines .line')).toHaveCount(1);
  await page.waitForTimeout(1500);
  expect(puts, 'nothing may be sent before the account’s lines are here').toBe(0);
  expect(names(await saved(page))).toEqual(['French', 'Ruy Lopez']);

  net.on = false;
  await back(page);
  await expect(page.locator('#lines .line')).toHaveCount(2);
  await expect(page.locator('#unsaved')).toBeHidden();
  await expect.poll(async () => (await saved(page)).white.length).toBe(2);
  expect(names(await saved(page))).toContain('Ruy Lopez');
  expect((await saved(page)).todo).toBeUndefined();
});

test('a repertoire line that could not be saved is there after opening the page again', async ({ page }) => {
  await newAccount(page);
  await page.request.put('/api/repertoire', { data: { data: MINE } });
  await page.goto('/repertoire');
  await expect(page.locator('#lines .line')).toHaveCount(1);
  let on = true;
  await page.route('**/api/repertoire', r => on && r.request().method() === 'PUT' ? r.abort() : r.fallback());
  for (const m of ['e2e4', 'c7c5']) await tap(page, m.slice(0, 2), m.slice(2));
  await page.locator('#b-save').click();
  await expect(page.locator('#unsaved')).toContainText('Not saved yet');
  await page.reload();
  await expect(page.locator('#lines .line')).toHaveCount(2);
  on = false;
  await back(page);
  await expect.poll(async () => (await saved(page)).white.length).toBe(2);
});

test('repertoire: practising again after a minute doesn’t make a move well learned', async ({ page }) => {
  await newAccount(page);
  await page.request.put('/api/repertoire', { data: { data: { white: [LINE('One move', 'e2e4 e7e5')], black: [], cards: {} } } });
  await page.goto('/repertoire');
  await expect(page.locator('#lines .line')).toHaveCount(1);
  for (let i = 0; i < 4; i++) {
    await page.locator('#b-all').click();
    await tap(page, 'e2', 'e4');
    await expect(page.locator('#status-text')).toContainText('Correct! Next practice in 1 day.');
    await expect(page.locator('#status-text')).toContainText('Practice finished');
  }
  await expect(page.locator('#stats div', { hasText: 'Well learned' }).locator('b')).toHaveText('0');
  expect(await page.evaluate(() => Object.values(__rep.R.cards)[0].box)).toBe(1);
});

test('a rated puzzle, the daily puzzle and a Sprint score wait until they are saved', async ({ page }) => {
  await newAccount(page);
  await page.goto('/puzzles');
  const ready = () => expect(page.locator('#status-text')).toContainText('Your turn');
  const solve = async () => {
    await ready();
    await expect.poll(() => page.evaluate(() => { if (!__pz.P.done && __pz.P.pos.turn === __pz.P.color) __pz.tryMove(__pz.solutionMove()); return __pz.P.done; }), { intervals: [200] }).toBe(true);
  };
  const net = await breakable(page, /\/api\/puzzles\/(result|daily|rush)$/);
  await solve();
  await expect(page.locator('#my-delta')).toHaveText('not saved yet');
  await expect(page.locator('#unsaved')).toContainText('Your last result is not saved yet');
  await page.locator('#t-daily').click();
  await solve();
  await expect(page.locator('#unsaved')).toContainText('Your last 2 results');
  await page.locator('#t-rush').click();
  await page.locator('#rush-start').click();
  await ready();
  const first = await page.evaluate(() => __pz.P.id);
  await expect.poll(() => page.evaluate(id => { if (__pz.P.id === id && !__pz.P.done && __pz.P.pos.turn === __pz.P.color) __pz.tryMove(__pz.solutionMove()); return __pz.rush.score; }, first), { intervals: [200] }).toBe(1);
  await page.locator('#t-rated').click(); // a wrong tap: the run ends, but its score counts
  await expect(page.locator('#unsaved')).toContainText('Your last 3 results');

  net.on = false;
  await page.reload();
  const me = async () => (await (await page.request.get('/api/puzzles/me')).json()).stats;
  await expect.poll(async () => { const s = await me(); return [s.played, s.solved, s.rush3_best]; }).toEqual([1, 1, 1]);
  await expect(page.locator('#s-played')).toHaveText('1');
  await expect(page.locator('#t-daily')).toContainText('🔥1');
  await expect(page.locator('#unsaved')).toBeHidden();
});

test('a player whose account could not be loaded is not treated as a visitor', async ({ page }) => {
  await newAccount(page);
  await page.goto('/puzzles'); // from here the browser knows whose it is
  await expect(page.locator('#s-played')).toHaveText('0');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cb-owner'))).toBeTruthy();
  const net = await breakable(page, '**/api/puzzles/me');
  await page.reload();
  await expect(page.locator('#my-rating')).toHaveText('1200'); // as last heard: puzzles go on near the player's level
  net.on = false;
  await back(page);
  await expect(page.locator('#my-rating')).toHaveText('1200');
  await expect(page.locator('#s-played')).toHaveText('0');
  expect(await page.evaluate(() => localStorage.getItem('cb-guest-puzzles'))).toBe(null);
});

test('Sprint: a double tap uses one go, Restart asks first, and a visitor’s best is kept', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzles?mode=rush');
  await expect(page.locator('#status-text')).toContainText('Press Start');
  const goes = () => page.evaluate(() => JSON.parse(localStorage.getItem('cb-guest-use') || '{"items":{"rush":[]}}').items.rush.length);
  await page.locator('#rush-start').click();
  await page.waitForTimeout(150);
  await page.locator('#rush-start').click();
  await page.waitForTimeout(800);
  expect(await goes()).toBe(1);
  await expect.poll(() => page.evaluate(() => { const p = __pz.P; if (p && !p.done && p.pos.turn === p.color) __pz.tryMove(__pz.solutionMove()); return __pz.rush.score; }), { intervals: [200] }).toBeGreaterThan(1);
  await page.locator('#rush-start').click();
  await expect(page.locator('#rush-start')).toHaveText('Tap again to restart');
  const score = await page.evaluate(() => __pz.rush.score);
  await page.waitForTimeout(750);
  await page.locator('#rush-start').click();
  await expect.poll(() => page.evaluate(() => __pz.rush.score)).toBe(0);
  expect(await goes()).toBe(2);
  await page.reload();
  await expect(page.locator('#rush3-best')).toHaveText(String(score));
  // It goes along to their account.
  await newAccount(page);
  await page.goto('/puzzles');
  await expect.poll(async () => (await (await page.request.get('/api/puzzles/me')).json()).stats.rush3_best).toBe(score);
});

test('a coach that could not be saved is not replaced by the older one', async ({ page }) => {
  await newAccount(page);
  await page.goto('/coach');
  await page.locator('#c-name').fill('Older');
  await expect(page.locator('#pv-saved')).toContainText('Saved to your account');
  let on = true;
  await page.route('**/api/coach', r => on && r.request().method() === 'PUT' ? r.fulfill({ status: 500, json: { error: 'broken' } }) : r.fallback());
  await page.locator('#c-name').fill('Newer');
  await expect(page.locator('#pv-saved')).toContainText('not in your account yet');
  await page.reload();
  await expect(page.locator('#pv-saved')).toContainText('not in your account yet');
  await expect(page.locator('#c-name')).toHaveValue('Newer');
  on = false;
  await back(page);
  await expect(page.locator('#pv-saved')).toContainText('Saved to your account');
  expect((await (await page.request.get('/api/coach')).json()).coach.name).toBe('Newer');
});

test('a coach made without the account’s own being loaded doesn’t replace it by itself', async ({ page }) => {
  await newAccount(page);
  await page.goto('/coach');
  await page.locator('#c-name').fill('Mine');
  await expect(page.locator('#pv-saved')).toContainText('Saved to your account');
  await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('cb-coach')); localStorage.setItem('cb-coach', JSON.stringify({ ...c, name: 'Old copy' })); });
  await page.route('**/api/coach', r => r.request().method() === 'GET' ? r.abort() : r.fallback());
  await page.reload();
  await expect(page.locator('#c-name')).toHaveValue('Old copy');
  await page.waitForTimeout(1500);
  expect((await (await page.request.get('/api/coach')).json()).coach.name).toBe('Mine');
});

test('a warm-up exercise sent again after a lost answer counts once', async ({ page }) => {
  await newAccount(page);
  const today = new Date().toISOString().slice(0, 10), step = ev => post(page, '/api/school', { today, ev });
  await step({ kind: 'start', lvl: 600 });
  for (const key of ['one', 'one', 'two']) await step({ kind: 'warm', ok: true, key });
  const { state } = await (await page.request.get('/api/school')).json();
  expect(state.warm).toMatchObject({ n: 2, right: 2 });
  expect(state.days[today]).toEqual([2, 0]);
});
