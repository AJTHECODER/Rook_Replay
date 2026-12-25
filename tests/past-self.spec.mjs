// Play your past self (/legends/you): a bot made from the player's own saved games.
import { test, expect, newAccount, asGuest, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const { pastRanges, pastLevel, pastBook, pastMove, pastDates, habit } = await loadSrc('past-self.js');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// White opens with b3 or, later, with e4. As Black this player answers e4 with c5, then e5.
const EARLY = { white: 'b2b3 e7e5 c1b2 b8c6 e2e3 d7d5 g1f3 f8d6 f1b5 g8e7', black: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6' };
const LATE = { white: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7', black: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7' };
const app = (page, f, arg) => page.evaluate(f, arg);
const state = page => app(page, () => { const { past, preset, player, moves, tc } = window.__chessApp.state; return { past, preset, player, moves, tc }; });
const saveGames = async (page, n, { set = EARLY, level = 800, result = i => (i % 2 ? 'win' : 'loss'), extra = {}, ...more } = {}) => {
  for (let i = 0; i < n; i++) {
    const color = i % 2 ? 'black' : 'white';
    await post(page, '/api/games', { variant: 'standard', start_fen: START, moves: set[color].split(' '), player_color: color, preset: 'e' + level, result: result(i), termination: 'Resignation', extra: JSON.stringify(extra), ...more });
  }
};

test('which games make which past self', () => {
  expect(pastRanges(4)).toEqual([]);
  expect(pastRanges(9)).toEqual([{ who: 'now', from: 0, n: 9 }]);
  for (let n = 10; n < 300; n++) {
    const r = pastRanges(n);
    expect(r.map(x => x.who)).toEqual(n < 80 ? ['start', 'now'] : ['start', 'half', 'now']);
    r.forEach((x, i) => { expect(x.n).toBeGreaterThanOrEqual(5); expect(x.from).toBeGreaterThanOrEqual(i ? r[i - 1].from + r[i - 1].n : 0); });
    expect(r[r.length - 1].from + r[r.length - 1].n).toBe(n);
  }
});

test('the level follows the results, and help or a game against a person says nothing about it', () => {
  const games = (n, level, results, more) => Array.from({ length: n }, (_, i) => ({ level, result: results[i % results.length], ...more }));
  for (const level of [400, 1000, 1600]) expect(Math.abs(pastLevel(games(20, level, ['win', 'loss'])) - level)).toBeLessThanOrEqual(100);
  expect(pastLevel(games(20, 1000, ['win', 'win', 'win', 'loss']))).toBeGreaterThan(1150);
  expect(pastLevel(games(20, 1000, ['loss', 'loss', 'loss', 'win']))).toBeLessThan(850);
  const fair = games(6, 600, ['win', 'loss']);
  expect(pastLevel([...fair, ...games(20, 2000, ['win'], { aided: true }), ...games(5, null, ['win'])])).toBe(pastLevel(fair));
  expect(pastLevel(games(6, 3200, ['loss'])), 'losing to Stockfish Max').toBeLessThanOrEqual(1400);
  expect(pastLevel(games(6, null, ['win'])), 'only friends').toBe(800);
});

test('it remembers your own moves, not those of the other side', () => {
  const book = pastBook([{ moves: EARLY.white, color: 'white' }, { moves: EARLY.white, color: 'white' }, { moves: LATE.white, color: 'white' }, { moves: EARLY.black, color: 'black' }]);
  expect(habit(book, [])).toBe('b3');
  expect(habit(book, ['e2e4'])).toBe('c5');
  expect(habit(book, ['d2d4'])).toBe(null);
  expect(pastDates(Date.UTC(2026, 11, 3, 12), Date.UTC(2026, 11, 9, 12))).toBe('3 to 9 December 2026');
  expect(pastDates(Date.UTC(2026, 10, 3, 12), Date.UTC(2026, 11, 9, 12))).toBe('3 November to 9 December 2026');
});

test('a visitor is asked to make an account', async ({ page }) => {
  await asGuest(page);
  await page.goto('/legends');
  await page.getByRole('link', { name: /Play your past self/ }).click();
  await expect(page.locator('#need')).toContainText('you need an account');
  await expect(page.locator('#few-go')).toHaveAttribute('href', '/login?signup=1&next=/legends/you');
  await page.goto('/board?past=start');
  await expect(page).toHaveURL(/\/legends\/you$/);
});

test('a new player sees how many games are missing, and only normal games count', async ({ page }) => {
  await newAccount(page);
  await saveGames(page, 3);
  await saveGames(page, 1, { set: { white: 'e2e4 e7e5' } }); // too short
  await saveGames(page, 1, { variant: 'atomic' });
  await page.goto('/legends/you');
  await expect(page.locator('#need')).toContainText('2 more games');
  await expect(page.locator('#dots .on')).toHaveCount(3);
  await saveGames(page, 2);
  await page.reload();
  await expect(page.getByRole('radio')).toHaveCount(1);
  await expect(page.getByRole('radio')).toContainText('You so far');
  await expect(page.locator('#from')).toContainText('After 5 more games');
});

test('your first games and your latest ones open differently, at the level you had', async ({ page }) => {
  await newAccount(page);
  await saveGames(page, 6, { level: 400 });
  await saveGames(page, 6, { set: LATE, level: 1200 });
  await page.goto('/legends/you');
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.locator('#habits')).toHaveText('Opens with b3. Answers e4 with c5.');
  await page.getByRole('radio', { name: /You today/ }).click();
  await expect(page.locator('#habits')).toHaveText('Opens with e4. Answers e4 with e5.');
  await page.getByRole('radio', { name: /When you started/ }).click();
  const level = +(await page.getByRole('radio', { name: /When you started/ }).textContent()).match(/Level (\d+)/)[1];
  expect(level).toBeLessThan(600);
  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await expect(page.locator('#ladder-note')).toContainText(`You, when you started · level ${level}`);
  await expect(page.locator('#game-label, body').last()).toContainText('playing your past self');
  // Its White opens with b3, and after a reload it still knows your games.
  await app(page, () => window.__chessApp.startGame('standard', 518, 'black', { mode: 'engine', past: 'start' }));
  await expect.poll(async () => (await state(page)).moves).toEqual(['b2b3']);
  await page.reload();
  await expect(page.locator('#ladder-note')).toContainText('You, when you started');
  await app(page, () => window.__chessApp.applyMove('e7e5'));
  await expect.poll(async () => (await state(page)).moves[2], { timeout: 30_000 }).toBe('c1b2');
  // A move you never met: it thinks for itself.
  await app(page, () => window.__chessApp.applyMove('h7h5'));
  await expect.poll(async () => (await state(page)).moves.length, { timeout: 30_000 }).toBe(5);
  // "Start new game" plays the same past self again, with the chosen colour and clock.
  await expect(page.locator('#difficulty')).toBeDisabled();
  await page.locator('#color').selectOption('white');
  await page.locator('#tc').selectOption('5+0');
  await page.locator('#new-game').click();
  await expect.poll(() => state(page)).toMatchObject({ past: 'start', preset: 'e' + level, player: 'white', tc: '5+0', moves: [] });
});

test('a win is saved unrated and counted, and it doesn’t change how strong you are thought to be', async ({ page }) => {
  await newAccount(page);
  await saveGames(page, 10);
  await page.goto('/board?past=start');
  await expect(page.locator('#ladder-note')).toContainText('You, when you started');
  await page.waitForLoadState('networkidle');
  const saved = page.waitForResponse(r => r.url().endsWith('/api/games') && r.request().method() === 'POST');
  await app(page, () => {
    const A = window.__chessApp;
    A.startGame('standard', 518, 'white', { mode: 'engine', past: 'start' });
    for (const m of ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']) A.applyMove(m);
  });
  const r = await saved;
  expect(JSON.parse(r.request().postDataJSON().extra)).toMatchObject({ past: 'start', rated: false });
  expect((await r.json()).rating).toBe(null);
  await expect(page.locator('#ladder-note')).toContainText('You beat your old self');
  await expect(page.getByRole('link', { name: 'Now try: you today' })).toHaveAttribute('href', '/board?past=now');
  const before = await (await page.request.get('/api/past-self')).json();
  await saveGames(page, 1, { level: 2000, result: () => 'win', extra: { past: 'now' } });
  const after = await (await page.request.get('/api/past-self')).json();
  expect(before.met).toEqual({ start: { win: 1, draw: 0, loss: 0 } });
  expect(after.selves.at(-1).games.at(-1).level).toBe(null);
  // Nobody else gets these games.
  await newAccount(page);
  expect(await (await page.request.get('/api/past-self')).json()).toEqual({ games: 0, met: {}, selves: [] });
  // The next ordinary game is an ordinary bot again.
  await page.goto('/board?strength=e800');
  await expect.poll(async () => (await state(page)).past).toBeNull();
});

for (const [w, h] of [[1280, 720], [390, 700], [360, 640]]) test(`three past selves fit a ${w} x ${h} screen`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await newAccount(page);
  const games = n => Array.from({ length: n }, (_, i) => ({ moves: EARLY[i % 2 ? 'black' : 'white'], color: i % 2 ? 'black' : 'white', result: 'win', level: 800 })), t = Date.UTC(2026, 11, 3);
  await page.route('**/api/past-self', r => r.fulfill({ json: { games: 90, met: { start: { win: 2, draw: 0, loss: 1 } }, selves: ['start', 'half', 'now'].map((who, i) => ({ who, from: t + i * 9e8, to: t + i * 9e8 + 6e8, games: games(20) })) } }));
  await page.goto('/legends/you');
  await expect(page.getByRole('radio')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.querySelector('#play').getBoundingClientRect().bottom)).toBeLessThanOrEqual(h);
  expect(await page.evaluate(() => [...document.querySelectorAll('.who b')].every(b => b.scrollWidth <= b.clientWidth + 1))).toBe(true);
});
