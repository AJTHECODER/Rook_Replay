// Finished games that could not be sent: the browser keeps them for their player and sends them later, once.
import { test, expect, newAccount, square, tap } from './helpers.mjs';

const KEY = 'chess960-vs-stockfish-v1';
const results = async page => (await (await page.request.get('/api/games')).json()).games.map(g => g.result);
const member = page => expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('cb-unsaved-games') || '[]'));
// Opens the board on a changed copy of the game it keeps in the browser.
async function board(page, url, change) {
  await page.goto(url);
  await expect(square(page, 'e1')).toBeVisible();
  await page.evaluate(([k, change]) => {
    const s = JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(k)), change)), o = 'rook-replay-settings';
    localStorage.setItem(o, JSON.stringify({ ...JSON.parse(localStorage.getItem(o) || '{}'), autoReview: false }));
    addEventListener('pagehide', () => localStorage.setItem(k, s));
  }, [KEY, change]);
  await page.reload();
  await expect(square(page, 'e1')).toBeVisible();
  await member(page);
}
// Qa8 is checkmate.
const queenEnding = (page, url) => board(page, url, { startFen: '7k/Q7/7K/8/8/8/8/8 w - - 0 1', moves: [], player: 'white', saved: false, savedId: null });
// Cuts the page off from one address of the site until on() is called.
async function cut(page, path) {
  let off = true;
  await page.route('**' + path, (r, q) => q.method() === 'POST' && off ? r.abort() : r.fallback());
  return () => { off = false; };
}

test('blindfold: a win that could not be saved survives the next game, and counts once', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page, '/board?bf=1');
  const keys = []; page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/api/games')) keys.push(r.postDataJSON().key); });
  const on = await cut(page, '/api/games');
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#save-again')).toBeVisible();
  await page.goto('/board?strength=e800'); // another game
  await member(page);
  await expect.poll(() => keys.length).toBeGreaterThan(1); // tried again, still no luck
  expect((await kept(page)).length).toBe(1);
  on();
  await page.reload();
  await expect(page.locator('#flash')).toContainText('Your unsaved game is saved now');
  expect(await results(page)).toEqual(['win']);
  expect((await (await page.request.get('/api/blindfold')).json()).levels[1]).toEqual({ wins: 1, draws: 0, losses: 0 });
  expect(await kept(page)).toEqual([]);
  expect(new Set(keys).size).toBe(1);
  await page.reload();
  await member(page);
  await page.waitForTimeout(800);
  expect(await results(page)).toEqual(['win']);
});

test('ladder: a win counts later when the game or only the win could not be sent', async ({ page }) => {
  await newAccount(page);
  const beaten = async () => (await (await page.request.get('/api/ladder')).json()).beaten;
  await queenEnding(page, '/board?ladder=0');
  let on = await cut(page, '/api/games');
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#ladder-note')).toContainText('It is not saved yet');
  await page.goto('/board?strength=e800');
  on();
  await page.goto('/ladder'); // sent from here too
  await expect(page.locator('#rung-0')).toHaveClass(/done/);
  expect(await beaten()).toBe(0);

  await queenEnding(page, '/board?ladder=1');
  on = await cut(page, '/api/ladder/win');
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#ladder-note')).toContainText('It is not saved yet');
  await expect(page.locator('#ladder-note')).not.toContainText('hints');
  expect(await results(page)).toEqual(['win', 'win']);
  on();
  await page.reload();
  await expect(page.locator('#ladder-note')).toContainText('is unlocked');
  expect(await beaten()).toBe(1);
  expect(await results(page)).toEqual(['win', 'win']);
});

test('an unsaved game is not given to the next player on the same computer', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page, '/board?story=1');
  const on = await cut(page, '/api/games');
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#ladder-note')).toContainText('It is not saved yet');
  on();
  await newAccount(page);
  await page.goto('/board?strength=e800');
  await member(page);
  await page.waitForTimeout(1000);
  expect(await results(page)).toEqual([]);
  expect((await kept(page)).length).toBe(1);
});

test('back in the middle of a game and Play again: the game goes on', async ({ page }) => {
  await newAccount(page);
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves = () => page.evaluate(() => window.__chessApp.state.moves.slice(0, 2).join());
  const middle = { startFen: START, moves: ['g1h3', 'g8h6'], player: 'white', takebacks: 0 };
  for (const url of ['/board?story=1', '/board?school=1', '/board?ladder=0', '/board?legend=tal&level=800']) {
    await board(page, url, middle);
    await page.goto('/lessons');
    await page.goto(url);
    await expect(page.locator('#flash')).toContainText('Here is your game again');
    expect(await moves(), url).toBe('g1h3,g8h6');
  }
  // Another opponent, or a ladder game that can't count any more, is a new game.
  await page.goto('/board?legend=tal&level=600');
  await expect(square(page, 'e1')).toBeVisible();
  expect(await moves()).not.toBe('g1h3,g8h6');
  await board(page, '/board?ladder=0', { ...middle, takebacks: 1 });
  await page.goto('/board?ladder=0');
  await expect(square(page, 'e1')).toBeVisible();
  expect(await moves()).not.toBe('g1h3,g8h6');
});
