// The endgame ladder (/endgames/ladder): climbing it, letting a win slip, the hints, and that the result is saved.
import { readFileSync } from 'node:fs';
import { makeFen } from 'chessops/fen';
import { normalizeMove } from 'chessops/chess';
import { parseUci } from 'chessops/util';
import { test, expect, newAccount, asGuest, tap, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const { STEPS, climbed } = await loadSrc('endgame-ladder-core.js'), { setup } = await loadSrc('won-core.js');
// A won game for each step, with the best moves of both sides (tools/check-endgame-ladder.mjs).
const LINES = Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('./endgame-ladder-lines.json', import.meta.url), 'utf8'))).map(([id, l]) => [id, l.split(' ')]));
const now = page => page.evaluate(() => window.__ladder.now);
const button = (page, name) => page.locator('main').getByRole('button', { name, exact: true });
const step = (page, id) => page.locator(`#ladder [data-step="${id}"]`);

// Stands in for the tablebase: the positions of LINES are won, with the move played there as the best one. Every other one is a draw.
const key = pos => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ') + ' 0 1';
const TABLE = new Map();
for (const s of STEPS) {
  const pos = setup(s.fen);
  for (const u of LINES[s.id]) {
    const mine = pos.turn === 'white', other = mine ? 'loss' : 'win';
    TABLE.set(key(pos), { category: mine ? 'win' : 'loss', moves: [{ uci: u, category: other, dtm: 9, dtz: 1 }, { uci: 'a1a1', category: mine ? 'draw' : 'win', dtm: 3, dtz: 1 }] });
    pos.play(normalizeMove(pos, parseUci(u)));
  }
}
const open = async page => {
  await page.context().route('**/api/tablebase?*', (route, req) => route.fulfill({ json: TABLE.get(new URL(req.url()).searchParams.get('fen')) || { category: 'draw', moves: [{ uci: 'a1a1', category: 'draw', dtm: null }] } }));
  await page.goto('/endgames/ladder'); await page.waitForFunction(() => window.__ladder && document.querySelector('.board img'));
};
// Plays the step up to its last moves, and those by hand.
async function win(page, id, byHand = 1) {
  const line = LINES[id], from = line.length - (line.length % 2 ? 2 * byHand - 1 : 2 * byHand);
  await page.evaluate(l => window.__ladder.load(l), line.slice(0, from));
  for (let i = from; i < line.length; i += 2) {
    await tap(page, line[i].slice(0, 2), line[i].slice(2, 4));
    if (line[i][4]) await page.locator(`[data-promo="${line[i][4]}"]`).click();
    await expect.poll(async () => (await now(page)).moves.length).toBe(Math.min(i + 2, line.length));
  }
  await expect(page.locator('#st')).toHaveClass('good');
}

test('a visitor climbs, and keeps the steps after signing up', async ({ page }) => {
  await asGuest(page);
  await page.goto('/endgames');
  await page.locator('.egtabs').getByRole('link', { name: 'Endgame ladder' }).click();
  await open(page);
  await expect(page.locator('#name')).toHaveText('1. The pawn race');
  await expect(page.locator('#ladder button:enabled')).toHaveCount(1);
  await win(page, 'race');
  await expect(page.locator('#st')).toHaveText('Checkmate!');
  await expect(page.locator('#say')).toContainText('You climbed to step 2.');
  await button(page, 'Next step').click();
  await expect(page.locator('#name')).toHaveText('2. Two pawns together');
  await win(page, 'two-pawns');
  await expect(page.locator('#st')).toHaveText('That’s a win!');
  await newAccount(page);
  await page.goto('/endgames/ladder');
  await expect(page.locator('#name')).toHaveText('3. The right bishop');
  await expect(page.locator('#ladder button:enabled')).toHaveCount(3);
  await expect.poll(async () => (await (await page.request.get('/api/endgame-ladder')).json()).steps.map(s => [s.step, s.tries, s.won, s.moves]).sort()).toEqual([['race', 1, 1, climbed('race', LINES.race)], ['two-pawns', 1, 1, climbed('two-pawns', LINES['two-pawns'])]]);
  expect((await (await page.request.get('/api/games')).json()).games, 'it is not one of their games').toEqual([]);
});

test('a move that gives the win away ends the try, with the move that was better and a hint', async ({ page }) => {
  await newAccount(page);
  await open(page);
  const hints = STEPS[0].hints;
  await expect(page.locator('#say')).not.toContainText('Hint');
  await tap(page, 'h1', 'g1');
  await expect(page.locator('#st')).toHaveText('The win is gone. Black can hold a draw now.');
  await expect(page.locator('#say')).toContainText('1. Kg1 let it slip. a5 ');
  await expect(page.locator('#say .tip')).toHaveText('Hint: ' + hints[0]);
  await expect(step(page, 'two-pawns')).toBeDisabled();
  await button(page, 'Try again').click();
  await expect(page.locator('#say .tip')).toHaveText('Hint: ' + hints[0]);
  await tap(page, 'a4', 'a5');
  await expect.poll(async () => (await now(page)).moves.length).toBe(2);
  await button(page, 'Start again').click(); // giving up is a try too
  await expect(page.locator('#say .tip')).toHaveText('Hint: ' + hints[1]);
  await expect.poll(async () => (await (await page.request.get('/api/endgame-ladder')).json()).steps).toEqual([{ step: 'race', tries: 2, won: 0, moves: 0 }]);
});

test('a game goes on after a reload, and without the tablebase Stockfish defends', async ({ page }) => {
  await asGuest(page);
  await page.goto('/endgames/ladder'); // the answer in helpers.mjs has no moves
  await tap(page, 'a4', 'a5');
  await expect.poll(async () => (await now(page)).moves.length, { timeout: 30000 }).toBe(2);
  await page.reload();
  await expect.poll(async () => (await now(page)).moves.length).toBe(2);
  await expect(page.locator('#st')).toHaveText('Your move. You are White.');
});

test('the top of the ladder', async ({ page }) => {
  await newAccount(page);
  for (const s of STEPS.slice(0, -1)) await post(page, '/api/endgame-ladder', { step: s.id, tries: 2, won: 2, line: LINES[s.id] });
  await open(page);
  await expect(page.locator('#name')).toHaveText('10. Queen against rook');
  await win(page, 'queen-rook');
  await expect(page.locator('#say')).toContainText('All ten are won!');
  await step(page, 'race').click();
  await expect(page.locator('#say')).toContainText('You won this one on try 2.');
});

test('every step can be climbed, and the server only believes a win with its moves', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the server');
  for (const s of STEPS) {
    expect(climbed(s.id, LINES[s.id]), s.id).toBeGreaterThan(5);
    expect(climbed(s.id, LINES[s.id].slice(0, -2)), s.id).toBe(0);
  }
  await newAccount(page);
  const url = '/api/endgame-ladder', won = async line => (await post(page, url, { step: 'race', tries: 1, won: 1, line })).steps[0].won;
  expect(await won([])).toBe(0);
  expect(await won(LINES['two-pawns'])).toBe(0);
  expect(await won(LINES.race)).toBe(1);
  expect((await page.request.post(url, { data: { step: 'nope', tries: 1 } })).status()).toBe(400);
});

test('it fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await asGuest(page);
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
