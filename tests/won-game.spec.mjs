// Win the won game (/won-game): winning it, letting the win slip, and that the result is saved.
import { test, expect, newAccount, asGuest, tap, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const now = page => page.evaluate(() => window.__won.now);
const button = (page, name) => page.locator('main').getByRole('button', { name, exact: true });
const open = async page => { await page.goto('/won-game'); await page.waitForFunction(() => window.__won && document.querySelector('.board img')); };
// A whole won game: Stockfish against itself, without looking far.
const wonLine = page => page.evaluate(async () => {
  const { engine, now } = window.__won, line = [];
  for (let i = 0; i < 240; i++) { const r = await engine.ask(now.fen, line, 25000); if (r.move === '(none)') break; line.push(r.move); }
  return line;
});
const myMove = page => page.waitForFunction(() => { const n = window.__won.now; return n.end || n.turn === n.me; });
// Stockfish's own moves, but it says that the player's win is gone.
const winGone = page => page.evaluate(() => { const e = window.__won.engine, ask = e.ask.bind(e); e.ask = async (fen, moves) => ({ ...await ask(fen, moves, 20000), cp: 0 }); });
async function anyMove(page) { const m = await page.evaluate(async () => { const { engine, now } = window.__won; return (await engine.ask(now.fen, now.moves, 5000)).move; }); await tap(page, m.slice(0, 2), m.slice(2, 4)); return m; }

test('a visitor wins the position of the day, and keeps the win after signing up', async ({ page }) => {
  test.slow();
  await asGuest(page);
  await page.goto('/playing');
  await page.getByRole('link', { name: 'Win the won game' }).click();
  await expect(page.locator('#say')).toContainText('this game is won. Finish it with checkmate.');
  await expect(page.locator('#week button')).toHaveCount(7);
  await expect(button(page, 'Hint')).toHaveCount(0);
  const line = await wonLine(page);
  expect(line.length % 2, 'the player gives checkmate').toBe(1);
  // Everything up to the last move, then the checkmate by hand, after a reload.
  await page.evaluate(l => window.__won.load(l.slice(0, -1), l.slice(0, -1).filter((_, i) => i % 2).map(() => 900)), line);
  await page.reload();
  await expect.poll(async () => (await now(page)).moves.length).toBe(line.length - 1);
  const last = line.at(-1);
  await tap(page, last.slice(0, 2), last.slice(2, 4));
  if (last.length === 5) await page.locator(`[data-promo="${last[4]}"]`).click();
  await expect(page.locator('#st')).toHaveText('Checkmate. You won the won game!');
  await expect(page.locator('#say')).toContainText(`${(line.length + 1) / 2} moves, on your first try.`);
  await expect(page.locator('#week .on')).toHaveClass(/ok/);
  await newAccount(page);
  await open(page);
  await expect(page.locator('#say')).toContainText('You won this one on try 1');
  const { day } = await now(page);
  await expect.poll(async () => (await (await page.request.get('/api/won-game?day=' + day)).json()).days).toEqual([{ day, tries: 1, won: 1, moves: (line.length + 1) / 2 }]);
  expect((await (await page.request.get('/api/games')).json()).games, 'it is not one of their games').toEqual([]);
});

test('when the win slips away the page says where, and the player can go back to it', async ({ page }) => {
  await newAccount(page);
  await open(page);
  await winGone(page);
  const first = await anyMove(page); await myMove(page);
  await expect(button(page, 'Start again')).toBeVisible();
  await anyMove(page);
  await expect(page.locator('#st')).toHaveText('The win is gone. Stockfish can hold this now.');
  await expect(page.locator('#say')).toContainText('The win slipped with');
  await page.getByRole('button', { name: /^Try again from move/ }).click();
  await expect(page.locator('#say')).toContainText('one more chance');
  expect((await now(page)).moves).toEqual([]);
  expect((await now(page)).mine.tries).toBe(1);
  await expect(page.locator(`#board .sq[data-sq="${first.slice(0, 2)}"] img`)).toBeVisible();
  await button(page, 'Hint').click();
  await expect(page.locator('#st')).toContainText('Hint: ');
  await expect(page.locator('#board .arr line')).toHaveCount(1);
});

test('starting again in the middle counts as a try, after a question', async ({ page }) => {
  await newAccount(page);
  await open(page);
  await anyMove(page); await myMove(page);
  await button(page, 'Start again').click();
  await expect(page.locator('#say')).toContainText('counts as a try');
  await button(page, 'Keep playing').click();
  expect((await now(page)).moves.length).toBe(2);
  await button(page, 'Start again').click();
  await button(page, 'Yes, start again').click();
  await expect(page.locator('#say')).toContainText('Try 2.');
  const { day } = await now(page);
  await expect.poll(async () => (await (await page.request.get('/api/won-game?day=' + day)).json()).days).toEqual([{ day, tries: 1, won: 0, moves: 0 }]);
});

test('a day that was missed can still be played', async ({ page }) => {
  await asGuest(page);
  await open(page);
  const a = await now(page);
  await page.locator('#week button').first().click();
  const b = await now(page);
  expect(b.day < a.day).toBe(true);
  expect(b.fen).not.toBe(a.fen);
});

test('the server only believes a win with its moves', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the server');
  await newAccount(page);
  await open(page);
  const { day } = await now(page), url = '/api/won-game?day=' + day;
  expect((await post(page, url, { tries: 1, won: 1, line: [] })).days[0].won).toBe(0);
  expect((await post(page, url, { tries: 1, won: 1, line: ['a1a1'] })).days[0].won).toBe(0);
  const line = await wonLine(page);
  expect((await post(page, url, { tries: 3, won: 1, line: line.slice(0, -1) })).days[0].won).toBe(0);
  expect((await post(page, url, { tries: 3, won: 3, line })).days[0]).toEqual({ day, tries: 3, won: 3, moves: (line.length + 1) / 2 });
  expect((await post(page, url, { tries: 4, won: 0, line: [] })).days[0]).toMatchObject({ tries: 4, won: 3 });
  for (const bad of ['', '2020-01-01', '2099-01-01', 'x']) expect((await page.request.get('/api/won-game?day=' + bad)).status()).toBe(400);
});

test('every position is a fair one: it is the player’s move, and a different one each day', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the list');
  const { wonGameOf, setup, aheadText } = await loadSrc('won-core.js'), seen = new Set();
  const day = i => new Date(Date.UTC(2026, 11, 21) + i * 86400000).toISOString().slice(0, 10);
  for (let i = 0; i < 182; i++) {
    const { fen, length } = wonGameOf(day(i)), pos = setup(fen);
    seen.add(fen); expect(pos.isEnd() || pos.isCheck()).toBe(false); expect(length).toBeGreaterThanOrEqual(10);
    expect(aheadText(pos, pos.turn)).toMatch(/^You (are an?|are \w+|have) .*(up|for .+)$/);
  }
  expect(seen.size).toBe(182); expect(wonGameOf(day(182)).fen).toBe(wonGameOf(day(0)).fen);
});

test('it fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await asGuest(page);
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
