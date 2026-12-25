// "What to work on next" on Stats: why games were lost, read from the moves and the clock, and the page that helps.
import { test, expect, newAccount, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// Lost games, one for each reason: [the player's colour, how it ended, the half-move it went wrong at, moves].
const LOST = {
  hanging: ['white', 'Resignation', 5, 'e2e4 e7e5 g1f3 b8c6 f3e5 c6e5 d2d4 e5g6 a2a3 a7a6 h2h3 h7h6'],
  tactic: ['black', 'Resignation', 8, 'e2e4 e7e5 b1c3 d8h4 c3d5 a7a6 d5c7 e8d8 c7a8 h7h6 a2a3 h6h5 h2h3'],
  mate: ['black', 'Checkmate', 25, 'e2e4 e7e5 g1f3 f8c5 f1c4 b8c6 c2c3 g8f6 c4f7 e8f7 f3g5 f7e8 b2b4 c5b6 d1b3 h8f8 d2d4 f6g4 e1h1 f8f2 f1f2 g4f2 g1f2 e5d4 b3f7'],
  opening: ['black', 'Checkmate', 7, 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'],
  endgame: ['white', 'Resignation', 41, 'e2e4 c7c5 g1f3 b8c6 f1b5 d7d6 b1c3 a7a6 b5c6 b7c6 d2d3 e7e5 c3e2 f8e7 c2c3 c8g4 d3d4 g4f3 g2f3 c5d4 c3d4 g8f6 d4e5 d6e5 d1d8 a8d8 c1g5 h7h6 g5f6 e7f6 a1d1 e8e7 d1d8 h8d8 e1h1 d8d2 f1e1 d2b2 e2c3 b2c2 c3d1 c2a2 d1e3 e7d7 e1d1 d7c7 d1c1 f6g5 g1g2 g5e3'],
  time: ['white', 'Time out', null, 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1h1 g8f6 d2d3 d7d6'],
  other: ['white', 'Resignation', null, 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1h1 g8f6 d2d3 d7d6'],
};
const game = (why, change = {}) => { const [player_color, termination, , moves] = LOST[why]; return { variant: 'standard', start_fen: START, moves: moves.split(' '), player_color, preset: 'e800', result: 'loss', termination, ...change }; };
const lose = async (page, ...list) => { const ids = []; for (const g of list) ids.push((await post(page, '/api/games', typeof g === 'string' ? game(g) : g)).id); return ids; };
const card = page => page.locator('#next');

test('the reason a game was lost is read from its moves', async () => {
  const { whyLost, whatToWorkOn } = await loadSrc('lost-games.js');
  for (const why of Object.keys(LOST)) expect(whyLost(game(why)), why).toMatchObject({ why: why === 'other' ? null : why, ply: LOST[why][2] });
  // Behind in pieces when the clock ran out: the pieces were the problem. Friends' games call it "Time".
  expect(whyLost(game('hanging', { termination: 'Time out' })).why).toBe('hanging');
  expect(whyLost(game('time', { termination: 'Time' })).why).toBe('time');
  // Not really played, a set-up position, or moves that can't be: not counted.
  expect(whyLost(game('other', { moves: ['e2e4', 'e7e5'] }))).toBe(null);
  expect(whyLost(game('other', { start_fen: START.replace('RNBQ', 'RNB1') }))).toBe(null);
  expect(whyLost(game('other', { moves: Array(12).fill('e2e5') }))).toBe(null);
  // At most two reasons, the most common first, and only ones that come back.
  const many = (n, why) => Array.from({ length: n }, (_, id) => game(why, { id }));
  const found = list => whatToWorkOn(list).found.map(x => [x.why, x.n]);
  expect(found([...many(3, 'time'), ...many(5, 'hanging'), ...many(4, 'endgame')])).toEqual([['hanging', 5], ['endgame', 4]]);
  expect(found([...many(2, 'time'), ...many(2, 'hanging'), ...many(2, 'endgame')])).toEqual([]);
  expect(found([...many(3, 'mate'), ...many(14, 'other')])).toEqual([]);
  expect(whatToWorkOn(many(4, 'hanging'))).toEqual({ lost: 4, enough: false, found: [] });
});

test('Stats says so when there are too few lost games', async ({ page }) => {
  await newAccount(page);
  await page.goto('/stats');
  await expect(card(page)).toContainText('After 5 lost games, this shows what costs you the most');
  // A won game, another kind of chess and a blindfold game are not lost games to learn from.
  await lose(page, 'hanging', game('hanging', { result: 'win' }), game('hanging', { variant: 'atomic' }), game('hanging', { extra: '{"bf":2}' }));
  await page.goto('/stats');
  await expect(card(page)).toContainText('You have 1 lost game to learn from so far');
  await expect(card(page).getByRole('link')).toHaveCount(0);
});

test('Stats names what costs the most games, also on the Free plan, with the practice that helps', async ({ page }) => {
  await newAccount(page, { free: true });
  const ids = await lose(page, 'time', 'time', 'time', 'hanging', 'hanging', 'other', 'hanging', 'hanging');
  await page.goto('/stats');
  const rows = card(page).locator('.wn');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Keep your pieces safe');
  await expect(rows.nth(0)).toContainText('In 4 of your last 8 lost games, a piece stood where your opponent could simply take it. It usually went wrong around move 3.');
  await expect(rows.nth(1)).toContainText('In 3 of your last 8 lost games, your clock ran out');
  await expect(rows.nth(1).getByRole('link', { name: 'See the latest one' })).toHaveAttribute('href', `/board?review=${ids[2]}`);
  // The latest game opens where the piece was left, and the button opens the right drill.
  await rows.nth(0).getByRole('link', { name: 'See the latest one' }).click();
  await expect(page).toHaveURL(new RegExp(`review=${ids[7]}&at=5`));
  await expect.poll(() => page.evaluate(() => window.__chessApp && window.__chessApp.review && window.__chessApp.review.idx)).toBe(5);
  await page.goto('/stats');
  await rows.nth(0).getByRole('link', { name: 'Practise: safe or not?' }).click();
  await expect(page.locator('.drill.on')).toContainText('Safe or not?');
});

test('Stats says so when no one thing stands out', async ({ page }) => {
  await newAccount(page);
  await lose(page, 'time', 'mate', 'hanging', 'tactic', 'endgame', 'other');
  await page.goto('/stats');
  await expect(card(page)).toContainText('No single weak spot');
  await expect(card(page).getByRole('link')).toHaveAttribute('href', '/training');
});
