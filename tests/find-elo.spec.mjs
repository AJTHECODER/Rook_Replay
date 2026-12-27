// Find my Elo (/find-my-elo): Echo follows your level, and the page shows the estimate and its range.
import { test, expect, newAccount, asGuest, tap } from './helpers.mjs';
import { GRID, judgeMove, newRecord, addMove, estimate, nextLevel, counts } from '../src/elo-find.js';
import { loadSrc } from './load-src.mjs';

const app = (page, f) => page.evaluate(f);
const ready = page => expect.poll(() => app(page, () => window.__chessApp && window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
const level = page => app(page, () => +window.__chessApp.state.preset.slice(1));
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// Opens the board on a game against Echo that is already under way.
async function game(page, moves, player, rec = {}, elo = 1000) {
  await page.goto('/find-my-elo');
  await page.evaluate(s => localStorage.setItem('chess960-vs-stockfish-v1', JSON.stringify(s)), { variant: 'standard', posId: 518, startFen: START, moves: moves.split(' '), player, preset: 'e' + elo, mode: 'engine', think: 'instant',
    showEval: false, find: { rec: { ...newRecord(), ...rec, lv: elo * 10, k: 10 }, seen: moves.split(' ').length } });
  await page.goto('/board');
  await ready(page);
}

// Ten moves to choose from, each a bit worse than the one before; the player picks the one at `place`.
const lines = [30, 20, 5, -20, -60, -120, -200, -320, -500, -700].map((value, i) => ({ score: { type: 'cp', value }, pv: ['a' + i] }));
const played = (places, rec = newRecord()) => places.reduce((r, p) => addMove(r, judgeMove(lines, 'a' + p, 30)), rec);
const many = (n, places) => Array.from({ length: n }, (_, i) => places[i % places.length]);
const at = (rec, lv) => ({ ...rec, lv: lv * 20, k: 20 });

test('better moves and better results mean a higher Elo, and more games a narrower range', () => {
  const good = at(played(many(30, [0, 0, 1])), 1500), bad = at(played(many(30, [0, 6, 2, 8])), 1500);
  const one = estimate([{ find: good, result: 'win' }]);
  expect(one.elo).toBeGreaterThan(estimate([{ find: bad, result: 'win' }]).elo + 300);
  expect(one.elo).toBeGreaterThan(estimate([{ find: good, result: 'loss' }]).elo + 50);
  const steady = { find: at(played(many(30, [0, 1, 3, 0, 5])), 1200), result: 'draw' }, first = estimate([steady]), sixth = estimate(Array(6).fill(steady));
  expect(sixth.hi - sixth.lo).toBeLessThan(first.hi - first.lo);
  for (const e of [one, first, sixth]) { expect(e.lo).toBeLessThan(e.elo); expect(e.elo).toBeLessThan(e.hi); }
});
test('a beginner isn’t taken for a much stronger player, and a strong one still gets there', () => {
  const beginner = { find: at(played(many(30, [0, 1, 4, 0, 7, 2, 0, 9, 3, 1])), 700), result: 'loss' }, strong = { find: at(played(many(30, [0, 0, 1, 0, 0, 2])), 2000), result: 'draw' };
  expect(estimate([beginner]).elo).toBeLessThan(800);
  expect(estimate(Array(3).fill(beginner)).elo).toBeLessThan(700);
  expect(estimate(Array(3).fill(strong)).elo).toBeGreaterThan(1600);
  expect([1, 2, 3].map(n => estimate(Array(n).fill(beginner)).sure)).toEqual([false, false, true]);
  // Easy moves in a position that is already won say less than the same moves in a level one.
  const won = lines.map(l => ({ ...l, score: { type: 'cp', value: l.score.value + 900 } })), gap = ls => { const ll = judgeMove(ls, 'a0', 30); return ll[GRID.indexOf(2000)] - ll[GRID.indexOf(600)]; };
  expect(gap(won)).toBeLessThan(gap(lines));
});
test('games judged the old way still count, for less', () => {
  const g = { find: at(played(many(30, [0, 0, 1])), 1500), result: 'draw' }, old = { ...g, find: { ...g.find, v: 1 } };
  expect(counts(old.find, 'Checkmate')).toBe(true);
  expect(estimate([old]).elo).toBeLessThan(estimate([g]).elo);
});
test('after three games a player sees a number', async ({ page }) => {
  await asGuest(page);
  const g = { find: at(played(many(30, [0, 1, 4, 0, 7])), 800), result: 'draw' }, E = estimate([g, g, g]);
  await page.goto('/find-my-elo');
  await page.evaluate(x => localStorage.setItem('cb-elo-find', x), JSON.stringify([g, g, g]));
  await page.reload();
  await expect(page.locator('#elo')).toHaveText(String(E.elo));
  await expect(page.locator('#range')).toHaveText(`Most likely between ${E.lo} and ${E.hi}`);
  await expect(page.locator('#games tr').first()).toContainText(`${E.elo} (${E.lo}–${E.hi})`);
  await expect(page.locator('#games tr').last()).not.toContainText(`${estimate([g]).elo} (`);
});
test('Echo moves towards the estimate step by step, and very short games don’t count', () => {
  expect([nextLevel(800, 1530), nextLevel(1400, 1530), nextLevel(1500, 1530), nextLevel(300, 50)]).toEqual([1000, 1500, 1500, 100]);
  expect(judgeMove(lines.slice(0, 1), 'a0', 1), 'a forced move says nothing').toBe(null);
  expect(counts(at(played([0, 0]), 800), 'Resignation')).toBe(false);
  expect(counts(at(played([0, 0]), 800), 'Checkmate')).toBe(true);
  expect(played([0]).ll).toHaveLength(GRID.length);
});

test('Echo plays at its label: like the other bots below 2000, and better at every level', async () => {
  const { pickEchoMove, pickHumanMove } = await loadSrc('weak-play.js'), legal = Array.from({ length: 30 }, (_, i) => 'a' + i);
  // How often each picks one of the three best moves, with the same dice.
  const good = (pick, elo) => { let x = 1, n = 0; const dice = () => (x = x * 48271 % 2147483647) / 2147483647; for (let i = 0; i < 4000; i++) if (['a0', 'a1', 'a2'].includes(pick(elo, dice))) n++; return n / 4000; };
  const echo = elo => good((e, dice) => pickEchoMove(lines, legal, e, [], () => false, dice), elo), bot = elo => good((e, dice) => pickHumanMove(lines, legal, e, [], () => false, null, dice), elo);
  for (const elo of [400, 1000, 1600, 1900]) expect(echo(elo)).toBeCloseTo(bot(elo), 2);
  const all = [100, 700, 1300, 1900, 2800].map(echo);
  expect(all).toEqual([...all].sort((a, b) => a - b));
});

test('a visitor picks a start, plays Echo, and gets no help', async ({ page }) => {
  await asGuest(page);
  await page.goto('/find-my-elo');
  await page.getByRole('link', { name: /I play often/ }).click();
  await ready(page);
  await expect(page.locator('#ladder-note')).toContainText('Echo is playing at 1200');
  await expect(page.locator('#hint')).toBeDisabled();
  await expect(page.locator('#coach-btn')).toBeHidden();
  await expect(page.locator('#pos-label')).toContainText('Find my Elo');
});

const QUIET = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3 g8f6 b1c3 d7d6 h2h3 h7h6';
test('Echo gets easier after bad moves', async ({ page }) => {
  await asGuest(page);
  await game(page, QUIET, 'white', played([9, 9]), 1000);
  await tap(page, 'c4', 'a6'); // gives a bishop away
  await expect.poll(() => level(page), { timeout: 30_000 }).toBeLessThan(1000);
  await expect.poll(() => app(page, () => window.__chessApp.state.moves.length), { timeout: 30_000 }).toBe(14);
  await expect(page.locator('#ladder-note')).toContainText(`Echo is playing at ${await level(page)}`);
  await page.reload();
  await ready(page);
  expect(await app(page, () => window.__chessApp.state.find.rec.n), 'the evidence survives a reload').toBe(3);
});

for (const member of [false, true]) test(`after a game ${member ? 'a player' : 'a visitor'} sees the estimate, and it is kept`, async ({ page }) => {
  if (member) await newAccount(page); else await asGuest(page);
  await game(page, 'f2f3 e7e5 g2g4', 'black', played(many(12, [0, 1, 4])));
  const saved = member ? page.waitForResponse(r => r.url().endsWith('/api/games') && r.request().method() === 'POST') : null;
  await tap(page, 'd8', 'h4');
  const note = page.locator('#ladder-note');
  await expect(note, 'one game is too little for a number').toContainText(/1 of 3 games played\. Echo can’t tell your Elo yet: it could be anywhere between \d+ and \d+\./);
  await expect(note).not.toContainText('Your Elo is about');
  if (member) expect((await (await saved).json()).rating, 'it doesn’t change the CheckBlitz rating').toBe(null);
  const [, lo, hi] = (await note.textContent()).match(/between (\d+) and (\d+)/);
  await page.goto('/find-my-elo');
  await expect(page.locator('#elo')).toHaveText('Not sure yet');
  await expect(page.locator('#dot')).toBeHidden();
  await expect(page.locator('#range')).toHaveText(`It could be anywhere between ${lo} and ${hi}`);
  await expect(page.locator('#sure')).toContainText('Play 2 more');
  await expect(page.locator('#games tr')).toHaveCount(1);
  await expect(page.locator('#guest')).toBeVisible({ visible: !member });
  await page.getByRole('link', { name: 'Play the next game' }).click();
  await ready(page);
  expect(await level(page), 'Echo goes on from the last game').toBeGreaterThanOrEqual(+lo);
  expect(await level(page)).toBeLessThanOrEqual(+hi);
});
