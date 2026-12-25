// On a phone, dragging a piece must move the piece, not scroll the page.
import { devices } from '@playwright/test';
import { test, expect, asGuest, centre, newAccount, pieceOn, post, square } from './helpers.mjs';
import { boards } from './boards.mjs';

const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 15'];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile: true, hasTouch: true });

async function fingerDrag(page, from, to) {
  const touch = await page.context().newCDPSession(page);
  const a = await centre(page, from), b = await centre(page, to);
  const send = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [a]);
  for (let i = 1; i <= 10; i++) await send('touchMove', [{ x: a.x + (b.x - a.x) * i / 10, y: a.y + (b.y - a.y) * i / 10 }]);
  await send('touchEnd', []);
}

// A pawn or knight move up the board that every one of these positions allows.
for (const [name, from, to] of [
  ['game against a bot', 'a2', 'a4'], ['analysis board', 'a2', 'a4'], ['opening repertoire', 'a2', 'a4'],
  ['game against a friend', 'a2', 'a4'],
]) test(`${name}: a finger drag moves the piece and not the page`, async ({ page, friend }) => {
  await boards[name](page, friend);
  await square(page, 'd4').evaluate(el => el.scrollIntoView({ block: 'center' }));
  const pawn = await pieceOn(page, from), before = await page.evaluate(() => scrollY);
  expect(pawn).not.toBe('');
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 'the page can scroll').toBeGreaterThan(100);
  await fingerDrag(page, from, to);
  await expect.poll(() => pieceOn(page, to)).toBe(pawn);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test('game against a friend: finger drags line up pre-moves', async ({ page, friend }) => {
  await boards['game against a friend'](page, friend);
  await square(page, 'd4').evaluate(el => el.scrollIntoView({ block: 'center' }));
  const before = await page.evaluate(() => scrollY), pawn = await pieceOn(page, 'a2');
  for (const [from, to] of [['a2', 'a3'], ['a3', 'a4'], ['e1', 'g1']]) await fingerDrag(page, from, to);
  await expect(page.locator('#status-text')).toContainText('2 pre-moves');
  expect(await pieceOn(page, 'a4')).toBe(pawn);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test('puzzle maker: a finger drags pieces on the board and from the list to it', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzle-maker');
  const king = await pieceOn(page, 'e1'), before = await page.evaluate(() => scrollY);
  await fingerDrag(page, 'e1', 'c3');
  await expect.poll(() => pieceOn(page, 'c3')).toBe(king);
  expect(await pieceOn(page, 'e1')).toBe('');
  const from = await page.getByRole('button', { name: 'white rook', exact: true }).boundingBox(), to = await centre(page, 'f5');
  const touch = await page.context().newCDPSession(page), send = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  const a = { x: from.x + 20, y: from.y + 20 };
  await send('touchStart', [a]);
  for (let i = 1; i <= 10; i++) await send('touchMove', [{ x: a.x + (to.x - a.x) * i / 10, y: a.y + (to.y - a.y) * i / 10 }]);
  await send('touchEnd', []);
  await expect(page.locator('#board').getByRole('button', { name: 'f5 white rook', exact: true })).toHaveCount(1);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

// Boards where only the right answer stays on the board: check that the finger belongs to the board.
for (const url of ['/board', '/analysis', '/lessons', '/puzzles', '/endgames', '/endgames/tablebase', '/coords', '/vision', '/opening-quiz', '/puzzle-maker', '/duel/']) {
  test(`${url}: the board keeps the finger`, async ({ page }) => {
    if (url === '/duel/') { // a duel has a link of its own, and its board is there once the clock runs
      await newAccount(page);
      const { id } = await post(page, '/api/duels', { level: 'easy' });
      await post(page, `/api/duels/${id}/start`);
      await page.goto(url + id);
    } else { await asGuest(page); await page.goto(url); }
    await expect(page.locator('#board')).toHaveCSS('touch-action', 'none');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'page wider than the phone').toBeLessThanOrEqual(0);
  });
}

test('starting a new game from the form brings the board back on the screen', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await page.locator('#color').selectOption('black');
  await page.locator('#new-game').tap();
  await expect(page.locator('#board')).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('#status')).toBeInViewport({ ratio: 0.99 });
});
