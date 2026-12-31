// Story mode: one island at a time, a boss on each, and the crew that comes back on board.
import { devices } from '@playwright/test';
import { test, expect, newAccount, asGuest, post } from './helpers.mjs';
import { STORY, bossElo, easierBy, islandsWon } from '../src/story-data.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const title = page => page.locator('#bar h1');
const crew = page => page.locator('#ship image');
const saveWin = (page, i, more = {}, extra = {}) => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: ['e2e4', 'e7e5'], player_color: 'white', preset: 'e' + STORY[i].elo, result: 'win', extra: JSON.stringify({ story: i, rated: false, odds: 'none', ...extra }), ...more });
const won = async page => (await (await page.request.get('/api/story')).json()).won;
// Plays a very short game to its end, before the boss has time to move.
const finish = (page, win) => page.evaluate(win => {
  const A = window.__chessApp, white = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'], black = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  A.state.moves = []; // in the same step as the moves below, so the boss can't move in between
  for (const m of (A.state.player === 'white') === win ? white : black) A.applyMove(m);
}, win);
async function playBoss(page, win) {
  await expect(page.locator('#ladder-note')).toBeVisible();
  await expect(page.locator('#nv-login:not([hidden]), #nv-member:not([hidden])')).toHaveCount(1); // the page knows who is playing, so it can save the game
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.moves.length + (window.__chessApp.thinking ? 1 : 0))).toBeLessThan(2);
  await finish(page, win);
}

test('the rules: islands are won in order, and an easier game counts too', () => {
  const w = (i, elo = STORY[i].elo) => ({ i, elo });
  expect(islandsWon([])).toBe(0);
  expect(islandsWon([w(0), w(1), w(3)])).toBe(2);
  expect(islandsWon([w(2)], 2)).toBe(3);
  expect(islandsWon([w(0, 100), w(1, 400)])).toBe(2);
  expect(islandsWon([w(0, 250)])).toBe(0);
  expect(islandsWon(STORY.map((_, i) => w(i)))).toBe(6);
  STORY.forEach((s, i) => { for (let e = 0; e < 12; e++) expect(easierBy(i, bossElo(i, e))).toBeLessThanOrEqual(e); expect(bossElo(i, 99)).toBe(100); });
});

test('a visitor starts the story, wins the first island and sails on', async ({ page }) => {
  await asGuest(page);
  await page.goto('/playing');
  await page.locator('main').getByRole('link', { name: 'Story mode' }).click();
  await expect(title(page)).toHaveText('The Storm King took your crew');
  await expect(crew(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Set sail' }).click();
  await expect(title(page)).toHaveText('Pawn Beach');
  await page.getByRole('link', { name: 'Play One-Eyed Pip' }).click();
  await expect(page.locator('#ladder-note')).toContainText('One-Eyed Pip');
  expect(await page.evaluate(() => window.__chessApp.state.preset)).toBe('e300');
  await playBoss(page, true);
  await page.getByRole('link', { name: 'Bring your pawn on board' }).click();
  await expect(title(page)).toHaveText('Your pawn is back on board');
  await expect(crew(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Sail to Gallop Hills' }).click();
  await expect(title(page)).toHaveText('Gallop Hills');
  await page.reload();
  await expect(title(page)).toHaveText('Gallop Hills');
  // Islands already won can be played again; the ones ahead can't be seen yet.
  await expect(page.getByRole('button', { name: 'The next island' })).toHaveCount(0);
  await page.getByRole('button', { name: 'The island before' }).click();
  await expect(page.getByRole('link', { name: 'Play again' })).toHaveAttribute('href', '/board?story=1');

  // A new account keeps the island.
  await newAccount(page);
  await page.goto('/story');
  await expect(title(page)).toHaveText('Gallop Hills');
  expect(await won(page)).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('cb-story'))).toBeNull();
});

test('after a loss the player can ask for an easier game, and a win is saved to the account', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?story=1');
  await playBoss(page, false);
  await expect(page.locator('#ladder-note')).toContainText('Try again if you dare');
  await expect(page.getByRole('link', { name: 'Play again' })).toHaveAttribute('href', '/board?story=1');
  await page.getByRole('link', { name: 'Play an easier game' }).click();
  await expect.poll(() => page.evaluate(() => window.__chessApp && window.__chessApp.state.preset)).toBe('e100');
  await playBoss(page, true);
  await page.getByRole('link', { name: 'Bring your pawn on board' }).click();
  await expect(page.locator('#bar')).toBeVisible();
  expect(await won(page)).toBe(1);
  await expect(crew(page)).toHaveCount(1);
});

test('the server counts only real wins, in order, and never goes back', async ({ page }) => {
  await newAccount(page);
  await saveWin(page, 1);
  expect(await won(page)).toBe(0);
  await saveWin(page, 0, { result: 'loss' }); await saveWin(page, 0, { preset: 'e200' }); await saveWin(page, 0, { variant: 'atomic' });
  expect(await won(page)).toBe(0);
  await saveWin(page, 0, {}, { takebacks: 2, hints: 1 });
  expect(await won(page)).toBe(2);
  for (const bad of [-1, 7, 'x', null]) expect((await page.request.post('/api/story', { data: { won: bad } })).status()).toBe(400);
  expect((await post(page, '/api/story', { won: 1 })).won).toBe(2);
});

test('the end of the story', async ({ page }) => {
  await newAccount(page);
  for (let i = 0; i < 6; i++) await saveWin(page, i);
  await page.goto('/story');
  await expect(title(page)).toHaveText('Your whole crew is home');
  await expect(page.locator('#bar')).toContainText('You beat the Storm King');
  await page.getByRole('button', { name: 'The island before' }).click();
  await page.getByRole('button', { name: 'The next island' }).click();
  await expect(page.getByRole('link', { name: 'Play again' })).toHaveAttribute('href', '/board?story=6');
  await page.reload();
  await expect(crew(page)).toHaveCount(6);
});

for (const [w, h] of [[1366, 650], [1280, 720], [1920, 1000], [820, 1100], [390, 700], [360, 640], [844, 390]]) test(`story mode fits a ${w} x ${h} screen, with the text about it below`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await newAccount(page);
  await saveWin(page, 0);
  await page.goto('/story');
  const fits = async () => {
    const r = await page.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect(), bar = box('#bar'), says = box('#says'), D = document.documentElement;
      return { over: D.scrollWidth - innerWidth, down: document.querySelector('main').getBoundingClientRect().bottom - innerHeight, bar: bar.bottom - innerHeight, apart: says.bottom <= bar.top, inside: says.left >= 0 && says.right <= innerWidth && says.top >= 50 };
    });
    expect(r.over).toBeLessThanOrEqual(0); expect(r.down).toBeLessThanOrEqual(0); expect(r.bar).toBeLessThanOrEqual(0); expect(r.apart).toBe(true); expect(r.inside).toBe(true);
  };
  await expect(title(page)).toHaveText('Gallop Hills'); await fits();
});

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 15'];
  test.use({ viewport, userAgent, deviceScaleFactor, hasTouch: true });
  test('the boss above the board fits', async ({ page }) => {
    await asGuest(page);
    await page.goto('/board?story=6');
    await expect(page.locator('#ladder-note')).toContainText('The Storm King');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
});
