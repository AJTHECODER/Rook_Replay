// "Your year in chess": what a player with a few games, only puzzles or nothing at all sees, and the picture at the end.
import { test, expect, newAccount, post } from './helpers.mjs';
import { onlineGame } from './boards.mjs';

const YEAR = new Date().getFullYear(), START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'; // the Italian way to the scholar's mate
const LONG = ['d2d4', 'd7d5', ...Array(12).fill(['g1f3', 'g8f6', 'f3g1', 'f6g8']).flat()].join(' ');
const game = (page, moves, more = {}) => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: moves.split(' '), player_color: 'white', preset: 'e800', result: 'win', termination: 'Checkmate', extra: '{"rated":true}', ...more });
const heading = page => page.locator('#year h1');
// The page as it is on 20 December, whenever the tests run. The games are saved now, so they are from this year.
async function open(page) {
  await page.clock.setFixedTime(new Date(YEAR, 11, 20, 12));
  await page.goto('/year');
  await expect(heading(page)).toBeVisible();
}
// Goes through all screens and gives the words of each.
async function readAll(page) {
  const all = [];
  for (;;) {
    all.push((await page.locator('#year .words').innerText()).replace(/\s+/g, ' '));
    if (!await page.locator('#next').isVisible()) return all;
    await page.locator('#next').click();
  }
}

test('three games: every screen is kind, and the picture can be saved', async ({ page }) => {
  const name = await newAccount(page);
  await game(page, MATE);
  await game(page, LONG, { result: 'loss', termination: 'Resignation', preset: 'e1200' });
  await game(page, LONG, { result: 'win', preset: 'e2000', termination: 'Resignation', extra: '{"rated":false,"hints":3}' });
  await open(page);
  const all = await readAll(page), text = all.join('\n');
  expect(all[0]).toContain(`Hello, ${name}! Your ${YEAR} in chess`);
  expect(all[1]).toContain('You finished 3 games You made 54 moves.');
  expect(all[2]).toContain('You won 2 games 1 of them by checkmate.');
  expect(all[3]).toContain('Your favourite opening Queen');
  expect(all[4], 'the fair win, not the one with hints').toContain('Your best win You beat Stockfish 800 Checkmate in 4 moves.');
  expect(all[5]).toContain('Your longest game 25 moves');
  expect(all).toHaveLength(7);
  expect(text).not.toMatch(/lost|loss|lose|%|only \d/i);

  await expect(page.locator('#y-save')).toBeEnabled();
  expect(await page.locator('.pic').evaluate(async i => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; })).toEqual([1080, 1350]);
  await expect(page.locator('.pic')).toHaveAttribute('alt', /3 games, 2 wins, 1 day of chess, 54 moves.*best win Beat Stockfish 800.*https:\/\/checkblitz\.com/);
  const counting = page.waitForRequest('**/api/count');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#y-save').click()]);
  expect(download.suggestedFilename()).toBe(`checkblitz-${YEAR}.png`);
  expect((await (await counting).response()).ok()).toBe(true);
  await page.locator('#again').click();
  await expect(heading(page)).toHaveText(`Your ${YEAR} in chess`);
});

test('no wins yet: wins are not mentioned at all', async ({ page }) => {
  await newAccount(page);
  await game(page, LONG, { result: 'loss', termination: 'Resignation' });
  await open(page);
  const all = await readAll(page);
  expect(all).toHaveLength(4);
  expect(all[1]).toContain('You finished 1 game You made 25 moves.');
  expect(all[2]).toContain('Your first opening');
  expect(all.join(' ')).not.toMatch(/\bwin|won|lost|beat/i);
  await expect(page.locator('.pic')).not.toHaveAttribute('alt', /win/);
});

test('no games and no puzzles: a friendly start and nothing to share', async ({ page }) => {
  await newAccount(page);
  await open(page);
  await expect(heading(page)).toHaveText(`Your ${YEAR} can still start`);
  await expect(page.getByRole('link', { name: 'Play a game' })).toBeVisible();
  await expect(page.locator('#bar')).toBeHidden();
});

test('a friend is named on the player’s own page but not on the picture', async ({ page, friend }) => {
  const { id, white } = await onlineGame(page, friend, ['f2f3', 'e7e5']);
  for (const [who, uci] of [[page, 'g2g4'], [friend, 'd8h4']]) await post(who, `/api/online/${id}/move`, { uci, ver: (await (await who.request.get(`/api/online/${id}`)).json()).ver });
  await open(friend);
  const all = await readAll(friend);
  expect(all.join(' ')).toContain(`You beat ${white}`);
  await expect(friend.locator('.pic')).toHaveAttribute('alt', /Beat a friend/);
  expect(await friend.locator('.pic').getAttribute('alt')).not.toContain(white);
});

test('the share button hands over the picture', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async d => { window.shared = { text: d.text, name: d.files[0].name, size: d.files[0].size }; };
  });
  await newAccount(page);
  await game(page, MATE);
  await open(page);
  await readAll(page);
  await page.getByRole('button', { name: 'Share…' }).click();
  const shared = await page.evaluate(() => window.shared);
  expect(shared).toMatchObject({ name: `checkblitz-${YEAR}.png` });
  expect(shared.text).toContain('https://checkblitz.com');
  expect(shared.size).toBeGreaterThan(20_000);
});

test('only games of that year and of that player count, and nobody else can look', async ({ page, friend }) => {
  expect((await page.request.get(`/api/year?year=${YEAR}`)).status()).toBe(401);
  await page.goto('/year');
  await expect(page).toHaveURL(/\/login\?next=\/year/);
  await newAccount(page);
  await newAccount(friend);
  await game(page, MATE);
  const get = async (p, year) => (await p.request.get(`/api/year?year=${year}&tz=0`)).json();
  expect(await get(page, YEAR)).toMatchObject({ games: 1, wins: 1, mates: 1, moves: 4, days: 1, solved: 0 });
  expect(await get(page, YEAR + 1)).toMatchObject({ games: 0, days: 0, best: null });
  expect(await get(friend, YEAR)).toMatchObject({ games: 0 });
  expect((await page.request.get('/api/year?year=1999')).status()).toBe(400);
});

test('the link is on your own profile around New Year, and nowhere in spring', async ({ page, friend }) => {
  const name = await newAccount(page), link = page.locator('#year-link');
  await page.clock.setFixedTime(new Date(YEAR + 1, 0, 5));
  await page.goto('/profile');
  await expect(link).toHaveText(`🎆 Your ${YEAR} in chess`);
  await page.waitForLoadState('networkidle'); // in Safari, leaving while the page still loads counts as a problem
  await link.click();
  await expect(page).toHaveURL('/year');
  await expect(heading(page)).toHaveText(`See you in ${YEAR + 1}`);
  await page.waitForLoadState('networkidle');
  await page.clock.setFixedTime(new Date(YEAR + 1, 3, 5));
  await page.goto('/profile');
  await expect(page.locator('#pf-name')).toContainText(name);
  await expect(link).toBeHidden();
  await newAccount(friend);
  await friend.clock.setFixedTime(new Date(YEAR, 11, 20));
  await friend.goto('/profile?u=' + name);
  await expect(friend.locator('#pf-name')).toContainText(name);
  await expect(friend.locator('#year-link')).toBeHidden();
});

for (const [w, h] of [[1280, 720], [390, 700], [360, 640]]) test(`every screen fits a ${w} x ${h} screen`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await newAccount(page);
  await game(page, MATE);
  await game(page, LONG);
  await open(page);
  for (;;) {
    const box = await page.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('#bar').getBoundingClientRect().bottom]);
    expect(box[0], await heading(page).innerText()).toBeLessThanOrEqual(w);
    expect(box[1], await heading(page).innerText()).toBeLessThanOrEqual(h + 1);
    if (!await page.locator('#next').isVisible()) break;
    await page.locator('#next').click();
  }
});
