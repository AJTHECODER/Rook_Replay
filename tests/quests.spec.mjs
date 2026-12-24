// Daily quests (/quests): games that do today's quests, the chest and its sticker, and that nothing is asked of anyone.
// Which quests today has depends on the date; tools/check-quests.mjs checks all of them.
import { test, expect, newAccount, asGuest, post, tap } from './helpers.mjs';
import { STICKERS, dayOf, questsFor } from '../src/quests-core.js';
import { gameFor } from './quests-games.mjs';

const TZ = new Date().getTimezoneOffset(), today = () => dayOf(Date.now(), TZ), key = () => new Date(today() * 86400000).toISOString().slice(0, 10);
const quests = async page => (await page.request.get('/api/quests?tz=' + TZ)).json();
const doQuest = (page, id) => id === 'daily' ? post(page, '/api/puzzles/daily', { today: key(), solved: true }) : post(page, '/api/games', gameFor(id));

test('three quests open the chest, and the sticker goes into the album', async ({ page }) => {
  await newAccount(page);
  await page.goto('/quests');
  const under = page.locator('#under'), open = page.locator('#open');
  await expect(under).toHaveText('0 of 3 done');
  const list = questsFor(today());
  await expect(page.locator('#quests b')).toHaveText(list.map(q => q.title));
  for (const q of list) await doQuest(page, q.id);
  await page.reload();
  await expect(page.locator('#quests .ok')).toHaveCount(3);
  await page.goto('/');
  await page.getByRole('link', { name: 'Open your chest' }).click();
  await expect(page).toHaveURL('/quests');
  await open.click();
  await expect(under).toContainText('It’s in your album.');
  await expect(page.locator('#n')).toHaveText('1 of 18');
  await expect(page.locator('#album li:not(.no)')).toHaveCount(1);
  await expect(open).toHaveCount(0);
  await page.reload();
  await expect(under).toHaveText('Done for today. New quests tomorrow!');
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('#quest-chest')).toBeHidden();
});

test('the server opens a chest once, and only when it is earned', async ({ page }) => {
  await newAccount(page);
  const open = day => page.request.post('/api/quests/open', { data: { day } });
  expect(await quests(page)).toMatchObject({ today: today(), done: 0, sticker: null, chests: [], fresh: [] });
  for (const day of [today(), today() - 1, 'x', null]) expect((await open(day)).status()).toBe(400);
  const list = questsFor(today());
  await doQuest(page, list[0].id);
  expect((await quests(page)).fresh).toContain(list[0].id);
  expect((await quests(page)).fresh).toEqual([]);
  expect((await open(today())).status()).toBe(400);
  for (const q of list.slice(1)) await doQuest(page, q.id);
  expect(await quests(page)).toMatchObject({ done: 7, chests: [today()] });
  const both = await Promise.all([open(today()), open(today())]);
  expect(both.map(r => r.status()).sort()).toEqual([200, 400]);
  const d = await quests(page);
  expect(d.stickers.reduce((a, b) => a + b)).toBe(1);
  expect(d.stickers[d.sticker]).toBe(1);
});

test('a chest from an earlier day waits, and a second copy is golden', async ({ page }) => {
  await newAccount(page);
  const day = Math.floor(Date.UTC(2026, 11, 21) / 86400000), stickers = STICKERS.map(() => 1), opened = [];
  await page.route('**/api/quests?*', r => r.fulfill({ json: { today: day + 3, done: 1, sticker: null, chests: opened.length ? [] : [day], stickers, fresh: [] } }));
  await page.route('**/api/quests/open', r => { opened.push(r.request().postDataJSON().day); stickers[9]++; return r.fulfill({ json: { sticker: 9, copies: 2 } }); });
  await page.goto('/quests');
  await page.getByRole('button', { name: 'Open Monday’s chest' }).click();
  await expect(page.locator('#under')).toContainText('A golden cool rook!');
  expect(opened).toEqual([day]);
  await expect(page.locator('#quests .ok')).toHaveCount(1);
});

test('someone without an account sees the quests, and what an account is for', async ({ page }) => {
  await asGuest(page);
  await page.goto('/quests');
  await expect(page.locator('#quests .go')).toHaveCount(3);
  await expect(page.locator('#under a')).toHaveAttribute('href', '/login?signup=1&next=/quests');
  expect((await page.request.post('/api/quests/open', { data: { day: today() } })).status()).toBe(401);
});

test('the board says when a game did a quest', async ({ page }) => {
  await newAccount(page);
  await page.route('**/api/quests?*', r => r.fulfill({ json: { today: 1, done: 1, sticker: null, chests: [], stickers: [], fresh: ['promote'] } }));
  await page.goto('/board?side=white&fen=' + encodeURIComponent('7k/8/6K1/8/8/8/8/R7 w - - 0 1'));
  await tap(page, 'a1', 'a8');
  await expect(page.locator('#flash')).toContainText('Quest done!', { timeout: 15000 });
  await expect(page.locator('#flash a')).toHaveAttribute('href', '/quests');
});

for (const width of [360, 820, 1280]) test(`the page fits a ${width} px wide screen`, async ({ page }) => {
  await page.setViewportSize({ width, height: 740 });
  await asGuest(page);
  await page.goto('/quests');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
