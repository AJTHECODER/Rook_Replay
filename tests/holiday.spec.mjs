// The holiday tournament: choosing the day, joining, getting games with whoever is free, the standings and the picture.
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base, expect, newAccount, post } from './helpers.mjs';

const test = base.extend({
  // Players in their own browser windows. They only talk to the site; `page` is the one that is looked at.
  crowd: async ({ browser, baseURL }, use) => {
    const contexts = [];
    await use(async (n, options) => Promise.all(Array.from({ length: n }, async () => {
      const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, serviceWorkers: 'block' });
      contexts.push(context);
      const p = await context.newPage();
      p.name = await newAccount(p, options);
      return p;
    })));
    for (const c of contexts) await c.close();
  },
});
// There is one holiday tournament on the whole site, so only one test at a time may use it, also when two browsers are tested together.
const LOCK = join(tmpdir(), 'checkblitz-holiday-test');
test.beforeEach(async () => {
  test.setTimeout(240_000);
  for (;;) {
    try { mkdirSync(LOCK); return; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    try { if (Date.now() - statSync(LOCK).mtimeMs > 200_000) rmSync(LOCK, { recursive: true, force: true }); } catch (e) { /* just released */ }
    await new Promise(r => setTimeout(r, 500));
  }
});
test.afterEach(() => rmSync(LOCK, { recursive: true, force: true }));

const get = async (p, url) => (await p.request.get(url)).json();
const refused = async (p, url, data = {}) => { const r = await p.request.post(url, { data }); return r.ok() ? 0 : r.status(); };
// A test that failed may have left one running.
const begin = async boss => { if ((await get(boss, '/api/holiday')).phase === 'live') await post(boss, '/api/holiday/stop'); return post(boss, '/api/holiday/set', { at: Date.now(), minutes: 60, clock: '5+0' }); };
const ready = async p => (await post(p, '/api/holiday/ready')).game;
// White wins in four moves, or Black gives up after one.
async function play(id, people, winner) {
  const g = await get(people[0], '/api/online/' + id), w = people.find(p => p.name === g.white), b = people.find(p => p.name === g.black);
  for (const [i, uci] of ['e2e4', 'e7e5'].entries()) { const p = i % 2 ? b : w; await post(p, `/api/online/${id}/move`, { uci, ver: (await get(p, '/api/online/' + id)).ver }); }
  await post(w === winner ? b : w, `/api/online/${id}/resign`);
}

test('an admin chooses the day, players join, and it can be called off', async ({ page, crowd, browser, baseURL }) => {
  const [boss] = await crowd(1, { admin: true });
  page.name = await newAccount(page);
  expect(await refused(page, '/api/holiday/set', { at: Date.now() + 9e6, minutes: 90, clock: '5+0' }), 'only for admins').toBe(403);
  expect(await refused(boss, '/api/holiday/set', { at: Date.now() - 9e6, minutes: 90, clock: '5+0' }), 'not in the past').toBe(400);
  await boss.goto('/holiday');
  await expect(boss.locator('#o-day')).toHaveValue(/^\d{4}-\d\d-\d\d$/);
  expect(new Date((await boss.locator('#o-day').inputValue()) + 'T12:00').getDay(), 'a Sunday is suggested').toBe(0);
  await boss.getByRole('button', { name: 'Set the day' }).click();
  await expect(boss.locator('#box')).toContainText('6:00 PM');

  const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, serviceWorkers: 'block' }), visitor = await context.newPage();
  await visitor.goto('/holiday');
  await visitor.getByRole('button', { name: 'I’m in!' }).click();
  await expect(visitor).toHaveURL(/\/login\?signup=1&next=\/holiday$/);
  await context.close();

  await page.goto('/holiday');
  await expect(page.locator('#owner')).toBeHidden();
  await page.getByRole('button', { name: 'I’m in!' }).click();
  await expect(page.locator('#box')).toContainText('You’re in!');
  await expect(page.locator('#names')).toContainText('1 player is in');
  expect(await refused(page, '/api/holiday/ready'), 'no games before it starts').toBe(409);
  // It is in the player's list of tournaments, and leads back to its own page.
  await page.goto('/tournaments');
  await page.locator('#mine').getByRole('link', { name: 'Open' }).click();
  await expect(page).toHaveURL(/\/holiday/);
  expect(await refused(boss, `/api/tournaments/${(await get(page, '/api/holiday')).id}/finish`)).toBe(409);
  await page.getByRole('button', { name: 'I can’t come' }).click();
  await expect(page.getByRole('button', { name: 'I’m in!' })).toBeVisible();

  boss.on('dialog', d => d.accept());
  await boss.getByRole('button', { name: 'Call it off' }).click();
  await expect(boss.locator('#box')).not.toContainText('6:00 PM');
});

test('three players: everyone gets games, the standings add up, and the winner has a picture', async ({ page, crowd }) => {
  const [boss] = await crowd(1, { admin: true }), [ann, bob] = await crowd(2), all = [page, ann, bob];
  page.name = await newAccount(page);
  await begin(boss);
  expect(await refused(boss, '/api/holiday/set', { at: Date.now() + 9e6, minutes: 90, clock: '5+0' }), 'it is on').toBe(409);
  await page.goto('/holiday');
  await page.getByRole('button', { name: 'Find me a game' }).click();
  await expect(page.locator('#pz .mp-board'), 'a puzzle while waiting').toBeVisible();
  // Somebody comes: both are taken to the same game.
  let id = await ready(ann);
  expect(id).toBeTruthy();
  await expect(page).toHaveURL('/play/' + id);
  expect(await ready(ann), 'one game at a time').toBe(id);
  expect(await ready(bob), 'nobody is free').toBeFalsy();
  await expect(page.locator('#tour-link')).toContainText('Holiday tournament');
  await play(id, all, page);

  // The next game is with the player who was waiting, not the same one again.
  await expect(page.locator('#b-rematch')).toBeHidden();
  await ready(bob);
  await page.getByRole('link', { name: 'Next game' }).click();
  await expect(page).toHaveURL(new RegExp(`/play/(?!${id})`));
  id = page.url().split('/').pop();
  expect([page.name, bob.name]).toContain((await get(bob, '/api/online/' + id)).white);
  await play(id, all, page);
  await ready(ann); id = await ready(bob);
  await play(id, all, ann);
  // Everyone has met everyone, so games go on with new colours. This one is still being played when the time is up.
  await ready(ann); id = await ready(bob);
  const g = await get(ann, '/api/online/' + id), first = g.white === ann.name ? [ann, bob] : [bob, ann];
  for (const [i, uci] of ['e2e4', 'e7e5'].entries()) await post(first[i], `/api/online/${id}/move`, { uci, ver: (await get(first[i], '/api/online/' + id)).ver });
  expect(await refused(ann, '/api/holiday/stop')).toBe(403);
  await post(boss, '/api/holiday/stop');
  expect(await refused(page, '/api/holiday/ready'), 'no new games').toBe(409);
  await page.goto('/holiday');
  await expect(page.locator('#box')).toContainText('1 last game is still being played');
  await post(bob, `/api/online/${id}/resign`);

  await page.reload();
  await expect(page.locator('#box')).toContainText(`${page.name} won!`);
  const rows = page.locator('#rows tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toHaveText(new RegExp(`1\\s*${page.name}\\s*2\\s*2`));
  await page.getByRole('button', { name: 'Share my win' }).click();
  await expect(page.getByRole('button', { name: 'Save picture' })).toBeEnabled();
  const pic = page.locator('.wc-pic');
  expect(await pic.evaluate(i => [i.naturalWidth, i.naturalHeight])).toEqual([1080, 1350]);
  await expect(pic).toHaveAttribute('alt', /^I won .*with 2 points|^I shared/);
});

test('two players at the same moment get one game, and blocked players never meet', async ({ page, crowd }) => {
  const [boss] = await crowd(1, { admin: true }), four = await crowd(4), [ann, bob, cat] = four;
  await newAccount(page);
  await begin(boss);
  await post(ann, '/api/friends', { action: 'block', name: bob.name });
  expect(await ready(ann)).toBeFalsy();
  expect(await ready(bob), 'blocked').toBeFalsy();
  expect(await ready(cat)).toBeTruthy();
  for (let i = 0; i < 3; i++) await Promise.all(four.map(ready));
  const { playing } = await get(page, '/api/holiday');
  expect(playing).toHaveLength(2);
  expect(playing.flatMap(g => [g.white, g.black]).sort()).toEqual(four.map(p => p.name).sort());
  for (const g of playing) expect([g.white, g.black].sort()).not.toEqual([ann.name, bob.name].sort());
  await post(boss, '/api/holiday/stop');
  expect((await get(page, '/api/holiday')).phase, 'games nobody started are called off').toBe('done');
});

for (const width of [360, 1280]) test(`the page fits a ${width} px wide screen`, async ({ page, crowd }) => {
  const [boss] = await crowd(1, { admin: true });
  await boss.setViewportSize({ width, height: 740 });
  await boss.goto('/holiday');
  await expect(boss.locator('#owner')).toBeVisible();
  expect(await boss.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
