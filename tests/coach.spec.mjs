// Games with a coach rate your moves and the coach's, on the board, in the coach's words and in the move list.
import { devices } from '@playwright/test';
import { test, expect, tap, square, asGuest, newAccount } from './helpers.mjs';
import { OPTIONS, cleanCoach, coachSvg } from '../src/coach-avatar.js';

const ratings = page => page.evaluate(() => window.__chessApp.state.ratings);
const moves = page => page.evaluate(() => window.__chessApp.state.moves.length);
const ready = page => expect.poll(() => page.evaluate(() => window.__chessApp && window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
const LABELS = /Brilliant|Great|Speculative|Best|Excellent|Good|Book|Forced|Inaccuracy|Mistake|Miss|Blunder/;

// A game against your own coach, as White.
async function coachGame(page, help = {}, extra = '') {
  await asGuest(page);
  await page.goto('/coach');
  await page.evaluate(help => localStorage.setItem('cb-coach', JSON.stringify({ name: 'Coach Rook', elo: 400, help })), help);
  await page.goto('/board?coach=white' + extra);
  await ready(page);
}

test('your own coach rates each move, and a take-back removes the rating', async ({ page }) => {
  await coachGame(page);
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#ct-rate')).toContainText('e4 · Book', { timeout: 30_000 });
  await expect(square(page, 'e4').locator('.sq-rate')).toHaveAttribute('title', 'Book');
  await expect(page.locator('#moves .mv').first().locator('.badge')).toHaveCount(1);
  await expect.poll(() => moves(page), { timeout: 30_000 }).toBe(2);
  await expect(page.locator('#ct-rate'), 'it stays while you think').toContainText('e4 · Book');
  await page.reload();
  await expect(page.locator('#ct-rate'), 'and after a reload').toContainText('e4 · Book');
  await ready(page);
  await page.locator('#undo').click();
  await expect(page.locator('.sq-rate')).toHaveCount(0);
  expect(await ratings(page)).toEqual({});
});

// The square the last move went to.
const lastTo = page => page.evaluate(() => window.__chessApp.state.moves.at(-1).slice(2, 4));

test('the coach’s own moves are rated too', async ({ page }) => {
  await coachGame(page);
  await tap(page, 'e2', 'e4');
  await expect.poll(() => moves(page), { timeout: 30_000 }).toBe(2);
  await expect(page.locator('#ct-rate-bot')).toContainText(LABELS, { timeout: 30_000 });
  await expect(page.locator('#ct-rate-bot')).toContainText('Coach');
  await expect(page.locator('#ct-rate')).toContainText('e4 · Book');
  await expect(square(page, await lastTo(page)).locator('.sq-rate')).toHaveCount(1);
  await expect(page.locator('#moves .mv .badge')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('#ct-rate-bot'), 'and after a reload').toContainText(LABELS);
});

test('when the coach starts, its first move is rated, and a take-back at once leaves nothing behind', async ({ page }) => {
  await coachGame(page);
  await page.goto('/board?coach=black');
  await ready(page);
  await expect(page.locator('#ct-rate-bot')).toContainText('Book', { timeout: 30_000 });
  await expect(page.locator('#ct-rate')).toBeHidden();
  await tap(page, 'e7', 'e5');
  await expect.poll(() => moves(page), { timeout: 30_000 }).toBe(3);
  await page.locator('#undo').click();
  await page.waitForTimeout(1500); // longer than the coach looks at a move
  expect(Object.keys(await ratings(page))).toEqual(['0']);
});

test('no rating is lost when you answer straight away', async ({ page }) => {
  await coachGame(page, { warn: false });
  await page.evaluate(() => { window.__chessApp.state.think = 'instant'; });
  const todo = [['a2', 'a3'], ['h2', 'h3'], ['a3', 'a4'], ['h3', 'h4'], ['c2', 'c3'], ['d2', 'd3'], ['f2', 'f3'], ['b2', 'b3']];
  const count = (n, timeout) => page.waitForFunction(n => window.__chessApp.state.moves.length >= n, n, { polling: 20, timeout });
  for (let i = 0; i < 4; i++) {
    // The bot sometimes takes one of these pawns or stands in front of it: then the next one on the list moves.
    for (let played = false; !played && todo.length;) { await tap(page, ...todo.shift()); played = await count(2 * i + 1, 1500).then(() => true, () => false); }
    await count(2 * i + 2, 30_000);
  }
  await expect.poll(async () => Object.keys(await ratings(page)).length, { timeout: 30_000 }).toBe(8);
});

test('the ratings can be turned off on the coach page', async ({ page }) => {
  await coachGame(page);
  await page.goto('/coach');
  await expect(page.locator('#h-rate')).toBeChecked();
  await page.locator('#h-rate').uncheck();
  await page.goto('/board?coach=white');
  await ready(page);
  await tap(page, 'e2', 'e4');
  await expect.poll(() => moves(page), { timeout: 30_000 }).toBe(2);
  await page.waitForTimeout(1500); // longer than the coach looks at a move
  await expect(page.locator('#ct-rates')).toBeHidden();
  await expect(page.locator('.sq-rate')).toHaveCount(0);
  expect(await ratings(page)).toEqual({});
});

// The 🎓 Coach button switched on, from a position with White to move.
async function coachButton(page, fen) {
  await asGuest(page);
  await page.goto('/board');
  await ready(page);
  await page.locator('#coach-btn').click();
  await page.goto('/board?side=white&fen=' + encodeURIComponent(fen));
  await ready(page);
}

test('a warned move is rated only if you play it anyway', async ({ page }) => {
  await coachButton(page, 'rnbqkbnr/pppp1p1p/6p1/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3');
  await tap(page, 'f3', 'f5'); // the pawn on g6 takes the queen
  await expect(page.locator('#coach-go')).toBeVisible({ timeout: 30_000 });
  expect(await ratings(page)).toEqual({});
  await expect(page.locator('.sq-rate')).toHaveCount(0);
  await page.locator('#coach-go').click();
  await expect.poll(async () => ((await ratings(page))[0] || {}).cls).toBe('blunder');
  await expect(page.locator('#coach')).toContainText('Qf5 · Blunder');
  await expect(page.locator('#coach')).toContainText('Better was');
});

for (const [name, to, label] of [['checkmate', 'c8', 'best'], ['stalemate', 'c7', 'miss']]) test(`${name} is rated “${label}”`, async ({ page }) => {
  await coachButton(page, 'k7/8/1K6/8/8/8/2Q5/8 w - - 0 1');
  await tap(page, 'c2', to);
  if (label === 'miss') await page.locator('#coach-go').click({ timeout: 30_000 });
  await expect.poll(async () => ((await ratings(page))[0] || {}).cls, { timeout: 30_000 }).toBe(label);
});

test('with the Coach button, the bot’s moves are rated too', async ({ page }) => {
  await coachButton(page, 'k7/8/1K6/8/8/8/2Q5/8 w - - 0 1');
  await tap(page, 'c2', 'd2'); // leaves Black one move
  await expect(page.locator('#coach')).toContainText('Opponent', { timeout: 30_000 });
  await expect(page.locator('#coach')).toContainText('Kb8 · Forced');
  await expect(square(page, 'b8').locator('.sq-rate')).toHaveAttribute('title', 'Forced');
});

test('a checkmate by the bot is rated “best”', async ({ page }) => {
  await coachButton(page, 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2');
  await page.evaluate(() => { window.__chessApp.state.preset = 'max'; });
  await tap(page, 'g2', 'g4');
  await page.locator('#coach-go').click({ timeout: 30_000 });
  await expect.poll(async () => ((await ratings(page))[1] || {}).cls, { timeout: 30_000 }).toBe('best');
});

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 15'];
  test.use({ viewport, userAgent, deviceScaleFactor });
  test('both ratings fit on one line, under a long coach name', async ({ page }) => {
    await coachGame(page);
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('cb-coach')); c.name = 'Grandmaster Rookwell'; localStorage.setItem('cb-coach', JSON.stringify(c)); });
    await page.goto('/board?coach=white');
    await ready(page);
    await tap(page, 'g1', 'h3');
    await expect(page.locator('#ct-rate')).toContainText(LABELS, { timeout: 30_000 });
    await expect(page.locator('#ct-rate-bot')).toContainText(LABELS, { timeout: 30_000 });
    // The longest label for both still fits on one line, so the board stays where it is.
    for (const id of ['#ct-rate', '#ct-rate-bot']) await page.locator(id).evaluate(el => { el.lastChild.textContent = 'Speculative'; });
    const box = await page.locator('#ct-rate').boundingBox(), its = await page.locator('#ct-rate-bot').boundingBox(), link = await page.locator('.ct-name a').boundingBox();
    expect(its.y).toBe(box.y);
    expect(its.x + its.width).toBeLessThanOrEqual(viewport.width);
    expect(link.x + link.width).toBeLessThanOrEqual(viewport.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
});

// A coach made before the portraits were drawn again: the saved look must stay exactly as the player chose it.
const OLD_LOOK = { kind: 'person', bg: '#2ba9bf', skin: '#8d5524', face: 'square', hair: 'curly', hairColor: '#e76fb3', eyes: 'wink', mouth: 'smirk', facial: 'goatee', glasses: 'monocle', hat: 'none', top: 'suit', topColor: '#f2c94c' };
test('a coach that was saved earlier keeps its look', async ({ page }) => {
  await newAccount(page);
  const saved = async () => (await (await page.request.get('/api/coach')).json()).coach;
  expect((await page.request.put('/api/coach', { data: { coach: { name: 'Old Friend', elo: 1100, look: OLD_LOOK } } })).ok()).toBe(true);
  await page.goto('/coach');
  await expect(page.locator('#pv-name')).toHaveText('Old Friend');
  await page.getByRole('button', { name: 'Clothes' }).click();
  await expect(page.locator('.sw.on')).toHaveCount(2);
  await expect(page.locator('.sw.on[data-v="#f2c94c"]')).toHaveCount(1);
  await page.locator('#c-name').fill('Old Friend 2');
  await expect(page.locator('#pv-saved')).toContainText('Saved to your account');
  expect((await saved()).name).toBe('Old Friend 2');
  expect((await saved()).look).toEqual(OLD_LOOK);
});
test('every choice of look can be seen in the portrait', () => {
  // The names of the colours in a drawing count up, so leave the numbers out.
  const draw = look => coachSvg(cleanCoach({ look }).look).replace(/art\d+/g, 'art');
  for (const kind of ['person', 'robot']) for (const [key, list] of Object.entries(OPTIONS)) {
    if (key === 'kind' || key === (kind === 'robot' ? 'skin' : 'metal') || (kind === 'robot' && ['face', 'hair', 'hairColor', 'facial'].includes(key))) continue;
    const all = list.map(o => draw({ kind, ...(kind === 'robot' ? { skin: OPTIONS.metal[0] } : {}), [key === 'metal' ? 'skin' : key]: Array.isArray(o) ? o[0] : o }));
    expect(new Set(all).size, `${kind}: ${key}`).toBe(list.length);
    for (const svg of all) expect(svg).not.toMatch(/undefined|NaN/);
  }
});
