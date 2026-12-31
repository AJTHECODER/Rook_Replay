// Play a legend: pick one of three, pick a level, and play a bot in that style.
import { test, expect, newAccount, asGuest } from './helpers.mjs';

const app = (page, f, arg) => page.evaluate(f, arg);
const state = page => app(page, () => { const { legend, preset, player, moves } = window.__chessApp.state; return { legend, preset, player, moves }; });
// Starts the same game again as White and plays it to its end in one go, so the bot has no time to move.
const finish = (page, win) => app(page, win => {
  const A = window.__chessApp;
  A.startGame('standard', 518, 'white', { mode: 'engine', legend: A.state.legend });
  for (const m of win ? ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'] : ['f2f3', 'e7e5', 'g2g4', 'd8h4']) A.applyMove(m);
}, win);

test('pick a legend and a level, and the choice is remembered', async ({ page }) => {
  await asGuest(page);
  await page.goto('/playing');
  await page.locator('main').getByRole('link', { name: 'Play a legend' }).click();
  await expect(page.getByRole('radio')).toHaveCount(3);
  await page.getByRole('radio', { name: /Capablanca/ }).click();
  await expect(page.locator('#fact')).toContainText('in the style of José Raúl Capablanca');
  await expect(page.locator('#level')).toHaveText('Level 600');
  await page.getByRole('button', { name: 'Harder' }).click();
  await page.reload();
  await expect(page.getByRole('radio', { name: /Capablanca/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#level')).toHaveText('Level 800');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Easier' }).click();
  await expect(page.getByRole('button', { name: 'Easier' })).toBeDisabled();
  await expect(page.locator('#level')).toHaveText('Level 200');
  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await expect(page.locator('#ladder-note')).toContainText('Capablanca bot · level 200');
  expect(await state(page)).toMatchObject({ legend: 'capablanca', preset: 'e200' });
});

for (const id of ['tal', 'capablanca', 'morphy']) test(`the ${id} bot opens like the real player, and plays on after that`, async ({ page }) => {
  await asGuest(page);
  const book = (await (await page.request.get('/data/legend-openings.json')).json())[id].pos;
  const first = book['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq'].split(' ').map(m => m.split(':')[0]);
  await page.goto(`/board?legend=${id}&level=2000`);
  await expect(page.locator('#ladder-note')).toContainText('In the style of');
  await app(page, id => window.__chessApp.startGame('standard', 518, 'black', { mode: 'engine', legend: id }), id);
  await expect.poll(async () => (await state(page)).moves.length).toBe(1);
  expect(first).toContain(await app(page, () => window.__chessApp.derived.history[0].san));
  // Nobody ever answered with 1... h5, so now it has to think for itself.
  await app(page, () => window.__chessApp.applyMove('h7h5'));
  await expect.poll(async () => (await state(page)).moves.length, { timeout: 30_000 }).toBe(3);
});

test('after a loss there is an easier game, after a win a harder one, and the game is saved', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?legend=tal&level=600');
  await finish(page, false);
  await expect(page.locator('#ladder-note')).toContainText('Not this time');
  await page.getByRole('link', { name: 'Play an easier game' }).click();
  await expect(page.locator('#ladder-note')).toContainText('Tal bot · level 400');
  await page.waitForLoadState('networkidle'); // the page has to know who is playing before it can save the game
  const saved = page.waitForRequest(r => r.url().endsWith('/api/games') && r.method() === 'POST');
  await finish(page, true);
  expect(JSON.parse((await saved).postDataJSON().extra)).toMatchObject({ legend: 'tal' });
  await expect(page.locator('#ladder-note')).toContainText('You beat the Tal bot at level 400!');
  await expect(page.getByRole('link', { name: 'Try level 600' })).toHaveAttribute('href', '/board?legend=tal&level=600');
  // The next ordinary game is an ordinary bot again.
  await page.goto('/board?strength=e800');
  await expect.poll(async () => (await state(page)).legend).toBeNull();
  await expect(page.locator('#ladder-note')).toBeHidden();
});

for (const [w, h] of [[1280, 720], [390, 700], [360, 640], [820, 1100]]) test(`the legends fit a ${w} x ${h} screen`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await asGuest(page);
  await page.goto('/legends');
  await expect(page.getByRole('radio')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.querySelector('#play').getBoundingClientRect().bottom)).toBeLessThanOrEqual(h);
  // No name is cut off.
  expect(await page.evaluate(() => [...document.querySelectorAll('.who b')].every(b => b.scrollWidth <= b.clientWidth + 1))).toBe(true);
});
