// Guess the move (/games/guess): playing a famous game through, wrong and other good moves, and that results are saved.
import { test, expect, newAccount, asGuest, tap, post, square } from './helpers.mjs';
import { GUESS, cleanBest, maxPoints } from '../src/guess-core.js';
import { readFileSync } from 'fs';

const GAMES = JSON.parse(readFileSync(new URL('../src/guess-data.json', import.meta.url)));
const now = page => page.evaluate(() => window.__guess.now);
const button = (page, name) => page.locator('#main').getByRole('button', { name, exact: true });
const open = async (page, id = '') => { await page.goto('/learning'); await page.goto('/games/guess' + (id && '#' + id)); await page.waitForFunction(() => window.__guess && document.querySelector('.tiles, .play')); };
const until = (page, wait) => page.waitForFunction(w => window.__guess.now.wait === w, wait, { timeout: 15000 });
const guess = (page, u) => tap(page, u.slice(0, 2), u.slice(2, 4));
// Finds every move of the game that is open, until the result is there.
async function playOut(page) {
  for (let i = 0; i < 10; i++) {
    await until(page, 'guess');
    await guess(page, (await now(page)).want);
    await until(page, 'why');
    const last = button(page, 'See how it ended');
    if (await last.count()) { await last.click(); await until(page, 'end'); return; }
    await button(page, 'Go on').click();
  }
  throw new Error('the game never ended');
}

test('the games, the points and the words fit together', () => {
  expect(Object.fromEntries(GAMES.map(g => [g.id, g.moments.length]))).toEqual(GUESS);
  for (const g of GAMES) for (const m of g.moments) expect(m.at % 2, g.id).toBe(g.side === 'white' ? 0 : 1);
  expect(cleanBest({ opera: 21, short: 22, nothing: 3, fischer: -1, anand: '5', __proto__: 1 })).toEqual({ opera: 21 });
  expect(cleanBest(null)).toEqual({});
});

test('a visitor plays the opera game, and keeps the result after signing up', async ({ page }) => {
  test.slow();
  await asGuest(page);
  await open(page);
  await expect(page.locator('.next h2')).toHaveText('A game at the opera');
  await button(page, 'Take the chair').click();
  await expect(page).toHaveURL('/games/guess#opera');
  await playOut(page);
  await expect(page.locator('#st')).toHaveText('You got 21 of 21 points.');
  await expect(page.locator('#say')).toContainText('checkmate');
  await button(page, 'Next game').click();
  await expect(page.locator('h1')).toHaveText('The king that crossed the board');

  await newAccount(page);
  await open(page);
  await expect(page.locator('[data-pick="opera"]')).toContainText('21 of 21');
  expect((await (await page.request.get('/api/guess')).json()).best).toEqual({ opera: 21 });
  expect(await page.evaluate(() => localStorage.getItem('cb-guess'))).toBe(null);
});

test('a wrong move shows the answer to it and can be tried again', async ({ page }) => {
  await asGuest(page);
  await open(page, 'opera');
  await until(page, 'guess');
  await guess(page, 'c4f7'); // gives the bishop away
  await until(page, 'back');
  await expect(page.locator('#say')).toContainText('You played Bxf7+');
  await button(page, 'Try again').click();
  await until(page, 'guess');
  await expect(square(page, 'c4').locator('img')).toHaveCount(1);
  await guess(page, 'f3b3');
  await expect(page.locator('#st')).toContainText('1 point.');
});

test('another good move counts, a hint marks the piece, and a move can be shown', async ({ page }) => {
  await asGuest(page);
  await open(page, 'kinghunt');
  await until(page, 'guess');
  await button(page, 'Hint').click();
  await expect(page.locator('.sq.hint')).toHaveAttribute('data-sq', 'h5');
  await page.waitForTimeout(450); // a quicker click on the same place is taken for a double tap
  await button(page, 'Show me').click();
  await expect(page.locator('#say')).toContainText('The queen pulls the king out');
  await expect(page.locator('.dots .p0')).toHaveCount(1);
  await page.waitForTimeout(450);
  for (let i = 0; i < 2; i++) { await button(page, 'Go on').click(); await until(page, 'guess'); await guess(page, (await now(page)).want); await until(page, 'why'); }
  await button(page, 'Go on').click(); await until(page, 'guess');
  await guess(page, 'f2f4'); // mates just as quickly as h4
  await expect(page.locator('#st')).toHaveText('f4+ is just as good! 3 points.');
  await expect(page.locator('#say')).toContainText('Edward Lasker played h4+.');
});

test('a player with the black pieces sees the board from their side', async ({ page }) => {
  await asGuest(page);
  await open(page, 'fischer');
  await until(page, 'guess');
  await expect(page.locator('#board .sq').first()).toHaveAttribute('data-sq', 'h1');
  await expect(page.locator('#st')).toHaveText('Byrne played Bg5. Your move!');
});

test('the server keeps the best result, and refuses results that can’t be', async ({ page }) => {
  await newAccount(page);
  await post(page, '/api/guess', { best: { marshall: 12 } });
  expect((await post(page, '/api/guess', { best: { marshall: 5, opera: 0 } })).best).toEqual({ marshall: 12, opera: 0 });
  for (const best of [{ marshall: maxPoints('marshall') + 1 }, { chess: 3 }, null]) expect((await page.request.post('/api/guess', { data: { best } })).status()).toBe(400);
  await open(page);
  await expect(page.locator('[data-pick="marshall"]')).toContainText('12 of 18');
});

for (const width of [360, 1280]) test(`the pages fit a ${width} px wide screen`, async ({ page }) => {
  await page.setViewportSize({ width, height: 740 });
  await asGuest(page);
  for (const id of ['', 'marshall']) {
    await open(page, id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('leaving a game keeps the place, and playing again starts from the beginning', async ({ page }) => {
  await asGuest(page);
  await open(page, 'opera');
  await until(page, 'guess');
  await guess(page, (await now(page)).want);
  await until(page, 'why');
  await button(page, 'Go on').click();
  await until(page, 'guess');
  await button(page, 'Hint').click();
  await page.locator('[data-back]').click();
  await expect(page.locator('[data-pick="opera"]')).toContainText('Move 2 of 7');
  await page.reload();
  await page.waitForFunction(() => window.__guess && document.querySelector('.tiles'));
  await button(page, 'Go on').click();
  await until(page, 'guess');
  expect((await now(page)).n).toBe(1);
  await expect(page.locator('.dots .p3')).toHaveCount(1);
  await expect(button(page, 'Hint'), 'it was used before').toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('cb-guess-open', JSON.stringify({ opera: { got: [3, 3, 3, 3, 3, 3, 3], helped: false } })));
  await page.reload(); // left just before the result
  await until(page, 'end');
  await expect(page.locator('#st')).toHaveText('You got 21 of 21 points.');
  await button(page, 'Play again').click();
  await until(page, 'guess');
  expect((await now(page)).n).toBe(0);
});
