// A game played without logging in is not lost when the player logs in (src/unsaved.js, src/visitor-games.js).
import { test, expect, newAccount, PASSWORD, square, tap } from './helpers.mjs';

const KEY = 'chess960-vs-stockfish-v1', START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// A long game with four pawns that become rooks.
const LONG = 'd2d4 e7e6 e2e4 d8h4 b1c3 f8b4 f1d3 d7d6 g1f3 h4f6 c1d2 f6g6 a2a3 g6g2 h1g1 b8c6 g1g2 h7h6 g2g7 c8d7 d1e2 c6d4 e1a1 d4e2 d3e2 b4c3 d2c3 a8d8 g7f7 e6e5 f7d7 d8d7 f3h4 g8f6 f2f4 d7e7 h4g6 h8g8 g6e7 e8e7 f4e5 d6e5 c3e5 g8g2 e5f6 e7f6 c2c4 g2e2 d1f1 f6g6 b2b4 e2a2 f1f3 g6g5 c1b1 c7c5 b1a2 b7b6 b4b5 a7a5 b5a6 g5g4 f3f8 h6h5 a6a7 g4h3 a7a8r h3h2 e4e5 h2g2 e5e6 g2h1 e6e7 h5h4 e7e8r h1h2 f8h8 h2h1 h8h4 h1g2 h4h8 g2f1 h8f8 f1g2 a8b8 b6b5 b8b6 g2h3 b6b5 h3h2 b5c5 h2g1 c5c8 g1g2 c8b8 g2g1 c4c5 g1h2 c5c6 h2g3 c6c7 g3g4 c7c8r g4h4 a3a4 h4g3 a4a5 g3g2 a5a6 g2h1 a6a7 h1g2 a7a8r g2g3 a8a3 g3h4 b8b4 h4h5 c8c5 h5h6 e8e6 h6h7 f8f7 h7h8 a3a8';
const get = async (page, url) => (await page.request.get(url)).json();
const games = async page => (await get(page, '/api/games')).games;
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('cb-unsaved-games') || '[]'));
const bar = page => page.locator('#nv-mine');
// Opens the board on a changed copy of the game it keeps in the browser.
async function board(page, change) {
  await page.goto('/board?strength=e800');
  await expect(square(page, 'e1')).toBeVisible();
  await page.evaluate(([k, change]) => {
    const s = JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(k)), change)), o = 'rook-replay-settings';
    localStorage.setItem(o, JSON.stringify({ ...JSON.parse(localStorage.getItem(o) || '{}'), autoReview: false }));
    addEventListener('pagehide', () => { localStorage.setItem(k, s); sessionStorage.removeItem('cb-board-mine'); });
  }, [KEY, change]);
  await page.reload();
  await expect(square(page, 'e1')).toBeVisible();
}
// Fool's mate for Black, with the last move still to play.
const mateIn1 = { startFen: START, moves: ['f2f3', 'e7e5', 'g2g4'], player: 'black', gid: 'visitorgame', saved: false, savedId: null, saveKey: null };
async function winAsVisitor(page) {
  await board(page, mateIn1);
  await tap(page, 'd8', 'h4');
  await expect(page.locator('#flash')).toContainText('log in to save it');
}
async function logIn(page, name, next = '') {
  await page.goto('/login?login=1' + (next && '&next=' + next));
  await page.locator('#l-user').fill(name);
  await page.locator('#l-pass').fill(PASSWORD);
  await page.locator('#f-login button[type=submit]').click();
  await page.waitForURL(url => url.pathname !== '/login');
}
const older = async friend => { const name = await newAccount(friend); await friend.waitForTimeout(20); return name; };

test('a visitor wins, logs in to the account they had, and saves the game with one tap', async ({ page, friend }) => {
  const name = await older(friend);
  await winAsVisitor(page);
  await logIn(page, name);
  await expect(bar(page)).toContainText('You played a game before you logged in. Is it yours?');
  expect(await games(page)).toEqual([]);
  await bar(page).getByRole('button', { name: 'Yes, save' }).click();
  await expect(bar(page)).toContainText('Saved.');
  const [g, ...more] = await games(page);
  expect(more).toEqual([]);
  expect(g).toMatchObject({ result: 'win', player_color: 'black', ply_count: 4, termination: 'Checkmate' });
  expect(await kept(page)).toEqual([]);
  // It counts for nothing that others see, nor for the day.
  expect((await get(page, '/api/rating')).games).toBe(0);
  const p = await get(page, '/api/progress?tz=0');
  expect(p.streak).toBe(0);
  expect(p.goals.find(x => x.id === 'win').have).toBe(0);
  // Once, also when the board is opened again with the same game on it.
  await page.goto('/board');
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
  await page.waitForTimeout(800);
  await expect(bar(page)).toHaveCount(0);
  expect((await games(page)).length).toBe(1);
});

test('someone else’s game: “Not mine” leaves it for the next player', async ({ page, friend }) => {
  const name = await older(friend);
  await winAsVisitor(page);
  await logIn(page, name, '/board');
  await bar(page).getByRole('button', { name: 'Not mine' }).click();
  await expect(bar(page)).toHaveCount(0);
  await page.goto('/playing');
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
  await page.waitForTimeout(500);
  await expect(bar(page)).toHaveCount(0);
  expect(await games(page)).toEqual([]);
  expect((await kept(page)).length).toBe(1);
});

test('a visitor wins and makes an account: the game is there without a question, unrated', async ({ page }) => {
  await winAsVisitor(page);
  await newAccount(page);
  await page.goto('/board');
  await expect(page.locator('#flash')).toContainText('Your unsaved game is saved now');
  await expect(bar(page)).toHaveCount(0);
  expect((await games(page)).map(g => g.result)).toEqual(['win']);
  expect((await get(page, '/api/rating')).games).toBe(0);
});

test('a game from before this was fixed is found on the board, whole', async ({ page, friend }) => {
  const name = await older(friend);
  const moves = LONG.split(' ');
  await board(page, { startFen: START, moves, player: 'white', gid: 'oldgame', saved: true, savedId: null, saveKey: 'a'.repeat(32) });
  const shown = await page.locator('#moves .mv').allTextContents();
  expect(shown.length).toBe(moves.length);
  await logIn(page, name, '/board');
  await bar(page).getByRole('button', { name: 'Yes, save' }).click();
  await expect(bar(page)).toContainText('Saved.');
  const [g] = await games(page), whole = await get(page, '/api/games/' + g.id);
  expect([(whole.game || whole).moves].flat().join(' ')).toBe(LONG);
  await page.reload();
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
  await page.waitForTimeout(800);
  await expect(bar(page)).toHaveCount(0);
});

for (const sameTab of [true, false]) test(`an unfinished game is still there after logging in${sameTab ? '' : ' in another tab'}`, async ({ page, friend, context }) => {
  const name = await newAccount(page);
  // This player has an unfinished game of their own here, and logs out.
  await board(page, { startFen: START, moves: ['d2d4', 'd7d5'], player: 'white', gid: 'owngame', saved: false, savedId: null });
  await page.locator('#nv-user').click();
  await page.locator('#ub-logout').click();
  await page.waitForURL('**/login');
  await board(page, { startFen: START, moves: ['g1h3', 'g8h6'], player: 'white', gid: 'visitorgame', saved: false, savedId: null });
  const moves = p => p.evaluate(() => window.__chessApp.state.moves.slice(0, 2).join());
  await tap(page, 'e2', 'e4');
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.moves.length)).toBeGreaterThan(2);
  await page.goto('/playing');
  const p = sameTab ? page : await context.newPage();
  await logIn(p, name, '/board');
  await expect(square(p, 'e1')).toBeVisible();
  await expect(p.locator('#other-game')).toBeVisible();
  const first = await moves(p);
  if (sameTab) expect(first).toBe('g1h3,g8h6');
  await p.locator('#other-go').click();
  await expect.poll(() => moves(p).catch(() => '')).toBe(first === 'g1h3,g8h6' ? 'd2d4,d7d5' : 'g1h3,g8h6');
});

test('a visitor’s game counts for no quest, streak or league', async ({ page }) => {
  await newAccount(page);
  const before = await get(page, '/api/progress?tz=0');
  const body = { key: 'visitorgame2', visitor: true, variant: 'standard', start_fen: START, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'black', preset: 'e800', result: 'win', termination: 'Checkmate', extra: JSON.stringify({ rated: true, vrated: true }) };
  expect((await page.request.post('/api/games', { data: body })).ok()).toBe(true);
  const { id } = await get(page, '/api/games?key=visitorgame2');
  expect(id).toBeGreaterThan(0);
  expect(await get(page, '/api/games?key=visitorgame3')).toEqual({ id: null });
  expect((await page.request.get('/api/games?key=%22')).status()).toBe(400);
  const after = await get(page, '/api/progress?tz=0');
  expect([after.streak, after.goals]).toEqual([before.streak, before.goals]);
  expect((await get(page, '/api/rating')).games).toBe(0);
});
