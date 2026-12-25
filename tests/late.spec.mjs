// Results that arrive late (played without internet): kept once, and no way to cheat on ratings, limits or the weekly boards.
import { test, expect, newAccount, post } from './helpers.mjs';

const DAY = 86400000, START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'.split(' ');
let n = 0;
const game = (extra = {}) => ({ key: 'late-test-' + Date.now() + n++, variant: 'standard', start_fen: START, moves: MATE, player_color: 'white', preset: 'e800', result: 'win', termination: 'Checkmate', extra: JSON.stringify({ rated: true }), ...extra });
const get = async (page, url) => (await page.request.get(url)).json();
const onBoard = async (page, name) => (await get(page, '/api/leaderboard/week')).bots.find(b => b.username === name);
const puzzles = async page => (await (await page.request.get('/data/puzzles/r1200.json')).json()).map(p => p[0]);

test('a win from an earlier week counts for the rating, not for this week’s boards', async ({ page }) => {
  const name = await newAccount(page);
  const g = game({ late: 8 * DAY });
  const first = await post(page, '/api/games', g);
  expect(first.rating.after).toBeGreaterThan(first.rating.before);
  expect((await post(page, '/api/games', { ...g, late: 9 * DAY })).id, 'sent again: the same game').toBe(first.id);
  expect((await get(page, '/api/games')).games).toHaveLength(1);
  expect(await onBoard(page, name)).toBeUndefined();
  // From the future: the clock was changed in between, so nobody knows when it was.
  await post(page, '/api/games', game({ late: -DAY }));
  expect(await onBoard(page, name)).toBeUndefined();
  await post(page, '/api/games', game({ late: 1000 }));
  expect(await onBoard(page, name)).toMatchObject({ games: 1, wins: 1 });
  await post(page, '/api/games', game()); // a page from before this
  expect(await onBoard(page, name)).toMatchObject({ games: 2 });
});

test('a win against the bot of the weekly challenge, played before its week, doesn’t count for it', async ({ page }) => {
  await newAccount(page);
  const { target } = await get(page, '/api/challenge');
  await post(page, '/api/games', game({ preset: target, late: 8 * DAY }));
  expect(await get(page, '/api/challenge')).toMatchObject({ mine: null, tries: 0 });
  await post(page, '/api/games', game({ preset: target, late: 0 }));
  expect(await get(page, '/api/challenge')).toMatchObject({ mine: { moves: 4 }, tries: 1 });
});

test('late results never fill in a day that was missed', async ({ page }) => {
  await newAccount(page);
  for (const days of [0, 1, 2, 3]) await post(page, '/api/games', game({ late: days * DAY }));
  expect((await get(page, '/api/progress')).streak).toBe(1);
});

test('a puzzle result sent by two tabs at the same moment changes the rating once', async ({ page }) => {
  await newAccount(page);
  const [id] = await puzzles(page);
  const answers = await Promise.all(Array.from({ length: 6 }, () => post(page, '/api/puzzles/result', { id, band: 1200, ok: true, late: 5000 })));
  expect(answers.filter(a => a.rated)).toHaveLength(1);
  expect((await get(page, '/api/puzzles/me')).stats).toMatchObject({ played: 1, solved: 1 });
});

test('puzzles of a free account come off the allowance of the day they were solved on', async ({ page }) => {
  const name = await newAccount(page, { free: true }), ids = await puzzles(page);
  const send = async (i, late) => (await page.request.post('/api/puzzles/result', { data: { id: ids[i], band: 1200, ok: true, late } })).status();
  for (let i = 0; i < 15; i++) expect(await send(i, 0)).toBe(200);
  expect(await send(15, 0)).toBe(402);
  expect(await send(16, 30 * DAY), 'never a day from before the account was made').toBe(402);
  expect((await get(page, '/api/leaderboard/week')).puzzles.find(p => p.username === name)).toMatchObject({ solved: 15 });
});
