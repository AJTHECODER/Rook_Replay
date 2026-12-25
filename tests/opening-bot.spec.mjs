// "Opening" in New game: the bot goes into the opening you picked and answers like real players, and the page says when somebody leaves it.
import { test, expect, asGuest, tap, square } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';
import { readFileSync } from 'node:fs';
import { Chess } from 'chessops/chess';
import { makeSan, parseSan } from 'chessops/san';

const book = JSON.parse(readFileSync(new URL('../src/human-book.json', import.meta.url)));
const { followOpening, openingReply } = await loadSrc('opening-play.js');
const { OPENINGS } = await loadSrc('openings.js');
const at = (id, line, useBook = book) => {
  const pos = Chess.default(), positions = [pos.clone()], sans = [];
  for (const s of line ? line.split(' ') : []) { const m = parseSan(pos, s); sans.push(makeSan(pos, m)); pos.play(m); positions.push(pos.clone()); }
  return { ...followOpening(id, sans, positions, useBook), sans, pos };
};

test('the game knows whether it is still in the opening', () => {
  expect(at('italian', '').moves.map(m => m.san)).toEqual(['e4']);
  expect(at('italian', 'e4 e5 Nf3 Nc6 Bb5')).toMatchObject({ now: 'out', ply: 4, san: 'Bb5', usual: 'Bc4' }); // good, but another opening
  expect(at('italian', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5').now, 'real players play it often').toBe('in');
  expect(at('italian', 'e4 e5 Nf3 Nc6 Bc4 Bc5 h4')).toMatchObject({ now: 'out', ply: 6, san: 'h4', usual: 'c3' });
  expect(at('italian', 'e4 e5 Bc4 Nc6').now).toBe('out');
  expect(at('italian', 'e4 e5 Bc4 Nc6 Nf3').now, 'back in it by another order of moves').toBe('in');
  expect(at('italian', 'e4 e5 Nf3 Nc6 Bc4', null).now, 'without the book its own lines still count').toBe('in');
  for (const o of OPENINGS) for (const line of o.lines) expect(at(o.id, line).now, `${o.id}: ${line}`).not.toBe('out');
});

test('the bot always reaches the opening, with replies that differ', () => {
  for (const op of OPENINGS) for (const elo of [400, 1200, 2400]) {
    const games = new Set();
    for (let g = 0; g < 12; g++) {
      let now = at(op.id, '');
      while (now.now === 'in') {
        const san = now.pos.turn === op.side ? now.moves[0].san : openingReply(now, now.sans, book, elo);
        expect(parseSan(now.pos, san), `${op.id} after ${now.sans.join(' ')}: ${san}`).toBeTruthy();
        now = at(op.id, [...now.sans, san].join(' '));
      }
      expect(now.sans.length, `${op.id} at ${elo}: ${now.sans.join(' ')}`).toBeGreaterThan(2);
      games.add(now.sans.join(' '));
    }
    expect(games.size, `${op.id} at ${elo}`).toBeGreaterThan(3);
  }
});

const app = (page, f) => page.evaluate(f);
const sans = page => app(page, () => window.__chessApp.derived.history.map(h => h.san));
const start = async (page, opening, bot = '') => {
  await asGuest(page);
  await page.goto('/board');
  await page.locator('#think').evaluate(e => { e.value = 'instant'; e.dispatchEvent(new Event('change')); });
  await page.locator('#bot').selectOption(bot);
  await expect(page.locator('#opening-how-row')).toBeHidden();
  await page.locator('#opening').selectOption(opening);
  await expect(page.locator('#opening-how-row')).toBeVisible();
  await page.locator('#new-game').click();
};

test('playing the Italian: the bot follows, and the page says when you leave it', async ({ page }) => {
  await start(page, 'italian', 'rio');
  const goal = page.locator('#goal');
  await expect(goal).toHaveText('Italian Game: play on, you are in the opening.');
  expect(await app(page, () => window.__chessApp.state.bot), 'the picked bot plays').toBe('rio');
  await tap(page, 'e2', 'e4');
  await expect.poll(() => sans(page)).toEqual(['e4', 'e5']);
  await tap(page, 'g1', 'f3');
  await expect.poll(() => sans(page)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
  await tap(page, 'a2', 'a3');
  await expect(goal).toContainText('You left the Italian Game with 3.a3. The usual move is 3.Bc4.');
  await expect.poll(async () => (await sans(page)).length, 'the bot plays on').toBe(6);
  // Also after a refresh, and it can be tried again.
  await page.reload();
  await expect(goal).toContainText('You left the Italian Game with 3.a3.');
  await page.locator('#undo').click();
  await expect(goal).toHaveText('Italian Game: play on, you are in the opening.');
  await page.locator('#hint').click();
  await expect(square(page, 'f1')).toHaveClass(/hint/);
  await tap(page, 'f1', 'c4');
  await expect.poll(async () => (await sans(page)).length).toBe(6);
  await expect(page.locator('#opening')).toHaveValue('italian');
  await expect(page.locator('#opening-how')).toHaveValue('play');
});

test('with Black the bot opens the game', async ({ page }) => {
  await start(page, 'caro');
  await expect.poll(() => sans(page)).toEqual(['e4']);
  await tap(page, 'c7', 'c6');
  await expect.poll(async () => (await sans(page)).length).toBe(3);
  await expect(page.locator('#color')).toBeDisabled();
});

test('"book moves only" still stops a move that is not in the book', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await page.locator('#opening').selectOption('italian');
  await page.locator('#opening-how').selectOption('strict');
  await page.locator('#new-game').click();
  await tap(page, 'a2', 'a3');
  await expect(page.locator('#flash')).toContainText('a3 is not the book move');
  expect(await sans(page)).toEqual([]);
});
