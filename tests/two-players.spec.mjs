// Two players, one device (/two-players): sitting opposite, taking turns, clocks, asking each other, and without internet.
import { test, expect, tap, drag, square, asGuest, newAccount } from './helpers.mjs';

const named = (page, name) => page.locator('#board').getByRole('button', { name, exact: true }); // what a screen reader calls a square

const top = page => page.locator('#seat-top'), low = page => page.locator('#seat-bottom');
const press = (seat, name) => seat.getByRole('button', { name, exact: true }).click();
const upsideDown = l => l.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a === -1);
async function start(page, { seat = 'Facing each other', time = '10 min', names = ['Asha', 'Ravi'] } = {}) {
  await page.goto('/two-players');
  await page.getByLabel('White', { exact: true }).fill(names[0]); await page.getByLabel('Black', { exact: true }).fill(names[1]);
  await page.getByText(seat, { exact: true }).click();
  await page.getByText(time, { exact: true }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page.locator('#game')).toBeVisible();
}
// The board may still be turning: wait until it takes a move.
const settled = page => page.waitForTimeout(550);
async function moves(page, ...list) { for (const m of list) { await tap(page, m.slice(0, 2), m.slice(2)); await settled(page); } }

test('two people opposite each other play to checkmate, swap colours and review the game', async ({ page }) => {
  await newAccount(page);
  await page.setViewportSize({ width: 390, height: 700 });
  await start(page);
  await expect(page.locator('#cb-nav')).toBeHidden();
  expect(await upsideDown(top(page))).toBe(true);
  expect(await upsideDown(low(page))).toBe(false);
  expect(await upsideDown(square(page, 'e8').locator('img'))).toBe(true);
  expect(await upsideDown(square(page, 'e1').locator('img'))).toBe(false);
  await drag(page, 'f2', 'f3');
  await expect(top(page)).toContainText('Your move');
  await drag(page, 'e7', 'e5');
  await moves(page, 'g2g4', 'd8h4');
  await expect(top(page)).toContainText('You won: checkmate!');
  await expect(low(page)).toContainText('Ravi won: checkmate');
  await press(low(page), 'Play again');
  await expect(low(page)).toContainText('Asha'); // same seats, other colours
  await expect(top(page)).toContainText('Ravi1Your move');
  expect(await upsideDown(square(page, 'e1').locator('img'))).toBe(true);
  await moves(page, 'e2e4', 'e7e5');
  await press(low(page), 'Resign'); await press(low(page), 'Yes, resign');
  await press(top(page), 'New game');
  const played = page.locator('#played-list button');
  await expect(played).toHaveCount(2);
  await expect(played.nth(0)).toContainText('Ravi – Asha'); await expect(played.nth(0)).toContainText('1–0');
  await played.nth(1).click();
  await expect(page).toHaveURL('/board');
  await expect.poll(() => page.evaluate(() => window.__chessApp.review?.history.map(m => m.san).join(' '))).toBe('f3 e5 g4 Qh4#');
});

test('without an account the finished game opens on the board, to go through it', async ({ page }) => {
  await asGuest(page);
  await start(page);
  await moves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await press(low(page), 'Review');
  await expect(page).toHaveURL('/board');
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.explore?.game.length)).toBe(4);
  await expect(page.getByText('Create a free account to use game reviews')).toBeVisible();
});

test('taking turns: the board goes round after each move, and castling and pawns becoming pieces work', async ({ page }) => {
  await start(page, { seat: 'Taking turns', time: 'No clock' });
  await expect(page.locator('.time')).toHaveCount(0);
  const first = () => page.locator('#board .sq').first().getAttribute('data-sq');
  expect(await first()).toBe('a8');
  await moves(page, 'e2e4');
  expect(await first()).toBe('h1');
  await expect(low(page)).toContainText('RaviYour move');
  expect(await upsideDown(top(page))).toBe(false);
  await moves(page, 'a7a5', 'g1f3', 'a5a4', 'f1c4', 'a4a3', 'e1g1', 'a3b2', 'h2h3');
  await expect(named(page, 'g1 white king')).toHaveCount(1);
  await tap(page, 'b2', 'a1');
  await page.getByRole('button', { name: 'Knight', exact: true }).click();
  await expect(named(page, 'a1 black knight')).toHaveCount(1);
});

test('a draw and a move back need the other player’s yes', async ({ page }) => {
  await start(page, { seat: 'Side by side' });
  await moves(page, 'e2e4', 'e7e5');
  await press(top(page), 'Take back');
  await expect(low(page)).toContainText('Ravi wants a move back');
  await press(low(page), 'No');
  await expect(named(page, 'e5 black pawn')).toHaveCount(1);
  await press(low(page), 'Take back'); await press(top(page), 'Allow');
  await expect(named(page, 'e4')).toHaveCount(1);
  await expect(low(page)).toContainText('Your move');
  await moves(page, 'd2d4', 'd7d5');
  await press(top(page), 'Draw'); await press(low(page), 'Agree');
  await expect(low(page)).toContainText('Draw: you both agreed');
  await expect(top(page)).toContainText('Ravi½');
});

test('the clocks: they start after the first move, wait during a pause and a reload, and end the game', async ({ page }) => {
  await start(page, { time: '1 min' });
  await page.waitForTimeout(500);
  await expect(low(page).locator('.time')).toHaveText('1:00');
  await moves(page, 'e2e4');
  await expect(top(page).locator('.time')).toHaveText('0:58');
  await expect(low(page).locator('.time')).toHaveText('1:00');
  await press(top(page), 'Pause');
  expect(await upsideDown(page.locator('#over'))).toBe(true); // it faces the player who asked
  const left = await page.evaluate(() => window.__two.G.left[1]);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__two.G.left[1])).toBe(left);
  await page.reload();
  await expect(page.locator('#over')).toContainText('Paused');
  await page.getByRole('button', { name: 'Leave the game' }).click();
  await page.getByRole('button', { name: 'Carry on: Asha – Ravi, move 1' }).click();
  await page.evaluate(() => { window.__two.G.left[1] = 300; });
  await expect(low(page)).toContainText('You won: out of time!');
  await expect(top(page).locator('.time')).toHaveText('0.0');
});

test('nothing is sent to the player’s account', async ({ page }) => {
  await newAccount(page);
  const sent = [];
  page.on('request', r => { if (r.method() !== 'GET') sent.push([new URL(r.url()).pathname, r.postData()]); });
  await start(page);
  await moves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await expect(top(page)).toContainText('You won');
  expect(sent).toEqual([['/api/count', '{"what":"two-players"}']]);
  expect((await (await page.request.get('/api/games')).json()).games).toEqual([]);
});

for (const [w, h] of [[360, 560], [390, 700], [667, 331], [820, 1100], [1366, 650]]) test(`everything fits a ${w} x ${h} screen`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await start(page, { names: ['Maximiliana Rodrigue', 'Ravi'] });
  await moves(page, 'e2e4');
  const check = () => page.evaluate(() => {
    const out = [], box = el => el.getBoundingClientRect(), parts = [...document.querySelectorAll('.seat, .mid, .seat button, .time')];
    for (const el of parts) { const b = box(el); if (b.left < 0 || b.top < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || el.scrollWidth > el.clientWidth + 1) out.push(el.outerHTML.slice(0, 80)); }
    const [a, m, c] = ['#seat-top', '.mid', '#seat-bottom'].map(s => box(document.querySelector(s)));
    for (const [p, q] of [[a, m], [m, c], [a, c]]) if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push('overlap');
    return out;
  });
  expect(await check()).toEqual([]);
  expect(await page.locator('.mid').evaluate(el => el.clientWidth)).toBeGreaterThan(280);
  await press(top(page), 'Resign'); expect(await check()).toEqual([]);
  await press(top(page), 'Yes, resign'); expect(await check()).toEqual([]);
});

test('the internet can go away once the page is open', async ({ page, context }) => {
  await asGuest(page);
  await page.goto('/two-players');
  await page.evaluate(() => document.fonts.ready);
  await context.setOffline(true);
  await page.getByText('Facing each other', { exact: true }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await moves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await expect(top(page)).toContainText('You won: checkmate!');
  await press(low(page), 'Review');
  await expect(page.locator('#flash')).toContainText('needs internet the first time');
  await context.setOffline(false);
});
