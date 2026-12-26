// "Confirm every move": on every board where a game is played, a move waits for a press on Confirm once this is switched on.
import { test, expect, tap, drag, pieceOn, asGuest, newAccount, post, square, pickSquare } from './helpers.mjs';
import { onlineGame } from './boards.mjs';

const KEY = 'rook-replay-settings';
const switchOn = page => page.addInitScript(k => { if (!sessionStorage.getItem('set')) { sessionStorage.setItem('set', '1'); localStorage.setItem(k, JSON.stringify({ confirmMoves: true })); } }, KEY);
const bar = page => page.locator('.cfm:visible');
const yes = page => bar(page).getByRole('button', { name: 'Confirm' }), no = page => bar(page).getByRole('button', { name: 'Cancel' });
const wait = page => page.waitForTimeout(550); // a press right after the move is taken for a slip
const confirm = async page => { await expect(yes(page)).toBeVisible(); await wait(page); await yes(page).click(); };
const moves = page => page.evaluate(() => window.__chessApp.state.moves);
// Black's king can only go back and forth between a8 and b8.
const SHUFFLE = 'k7/5R2/8/7P/8/8/8/2R1K2R w K - 0 1';
async function bot(page, fen, on = true) {
  if (on) await switchOn(page);
  await asGuest(page);
  await page.goto('/board?side=white&fen=' + encodeURIComponent(fen));
  await expect(page.locator('#status')).toHaveText('Your move', { timeout: 30_000 });
}

test('it is off to begin with, and the switch turns it on and off during a game', async ({ page }) => {
  await bot(page, SHUFFLE, false);
  await expect(bar(page)).toHaveCount(0);
  const flip = () => page.locator('#confirm-moves').evaluate(el => el.click());
  await flip();
  await expect(bar(page)).toContainText('Choose a move');
  await tap(page, 'h5', 'h6');
  await expect(bar(page)).toContainText('Play h6?');
  await flip();
  await expect(bar(page)).toHaveCount(0);
  expect(await pieceOn(page, 'h6')).toBe('');
  await tap(page, 'h5', 'h6');
  await expect.poll(async () => (await moves(page))[0]).toBe('h5h6');
  await flip(); await page.reload();
  await expect(bar(page)).toBeVisible();
});

for (const [how, move] of [['tapping', tap], ['dragging', drag]]) test(`bot, ${how}: shown first, a double click doesn't confirm, Cancel takes it back`, async ({ page }) => {
  await bot(page, SHUFFLE);
  const pawn = await pieceOn(page, 'h5');
  await move(page, 'h5', 'h6');
  expect(await pieceOn(page, 'h6')).toBe(pawn); expect(await pieceOn(page, 'h5')).toBe('');
  await square(page, 'h6').click();
  await yes(page).click(); // too soon
  await expect(yes(page)).toBeVisible();
  expect(await moves(page)).toEqual([]);
  await no(page).click();
  expect(await pieceOn(page, 'h5')).toBe(pawn);
  await move(page, 'h5', 'h6');
  await square(page, 'd4').click(); // another square calls it off too
  await expect(yes(page)).toHaveCount(0);
  await move(page, 'h5', 'h6');
  await move(page, 'c1', 'c5'); // and another piece can be moved at once
  await expect(bar(page)).toContainText('Play Rc5?');
  await confirm(page);
  await expect.poll(async () => (await moves(page)).length).toBe(2);
  expect((await moves(page))[0]).toBe('c1c5');
  await expect(bar(page)).toContainText('Choose a move');
});

test('bot: castling, a chosen promotion, en passant and the keyboard', async ({ page }) => {
  await bot(page, '1k6/7P/8/3pP3/8/8/8/R3K2R w KQ d6 0 1');
  await tap(page, 'e5', 'd6');
  expect(await pieceOn(page, 'd5')).toBe(''); expect(await pieceOn(page, 'd6')).not.toBe('');
  await no(page).click();
  expect(await pieceOn(page, 'd5')).not.toBe('');
  await tap(page, 'e1', 'g1');
  expect(await pieceOn(page, 'f1')).toBe(await pieceOn(page, 'a1'));
  await expect(bar(page)).toContainText('Play O-O?');
  await page.keyboard.press('Escape');
  await expect(yes(page)).toHaveCount(0);
  await pickSquare(page, '#board', 'h7'); await pickSquare(page, '#board', 'h8');
  await page.locator('#promo button[aria-label="rook"]').press('Enter');
  await expect(bar(page)).toContainText('Play h8=R+?');
  await expect(yes(page)).toBeFocused();
  await page.keyboard.press('Enter'); // a key that bounces
  expect(await moves(page)).toEqual([]);
  await wait(page); await page.keyboard.press('Enter');
  await expect.poll(async () => (await moves(page))[0]).toBe('h7h8r');
  await expect(page.locator('#board .bk [aria-label^="h8"]')).toBeFocused();
});

test('bot: a pre-move waits for its yes too', async ({ page }) => {
  let go; const held = new Promise(r => { go = r; });
  await page.route(/stockfish/i, async route => { await held; await route.continue(); });
  await switchOn(page); await asGuest(page);
  await page.goto('/board?side=white&fen=' + encodeURIComponent(SHUFFLE));
  await tap(page, 'f7', 'e7'); await confirm(page);
  await tap(page, 'h5', 'h6'); await tap(page, 'h6', 'h7');
  await expect(page.locator('#status')).toContainText('2 pre-moves');
  go();
  await expect(bar(page)).toContainText('Play h6?', { timeout: 30_000 });
  await confirm(page);
  await expect(bar(page)).toContainText('Play h7?', { timeout: 30_000 });
  await no(page).click();
  await expect(page.locator('#board .sq.pre')).toHaveCount(0);
  expect((await moves(page)).length).toBe(4);
});

test('bot: the coach looks at a move after its yes', async ({ page }) => {
  await bot(page, '3qk3/4p3/8/8/8/8/4P3/3QK3 w - - 0 1');
  await page.locator('#coach-btn').click();
  await tap(page, 'd1', 'd7'); await confirm(page); // gives the queen away
  await expect(page.locator('#coach-go')).toBeInViewport({ timeout: 30_000 });
  expect(await pieceOn(page, 'd7')).toBe('');
  await page.locator('#coach-go').click();
  await expect.poll(async () => (await moves(page))[0]).toBe('d1d7');
});

const online = async (page, id) => (await (await page.request.get('/api/online/' + id)).json()).moves;
test('friend: the server hears of a move only after the yes, and a game that ends calls it off', async ({ page, friend }) => {
  await switchOn(page);
  const { id } = await onlineGame(page, friend, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5']);
  await tap(page, 'e1', 'g1');
  expect(await pieceOn(page, 'f1')).toBe(await pieceOn(page, 'a1'));
  await page.waitForTimeout(4500); // the page asks the server for news meanwhile
  await expect(bar(page)).toContainText('Play O-O?');
  expect((await online(page, id)).length).toBe(6);
  await yes(page).click();
  await expect.poll(async () => (await online(page, id))[6]).toBe('e1h1');
  await tap(page, 'h2', 'h3'); // a pre-move
  await expect(page.locator('#status-text')).toContainText('1 pre-move');
  const g = await (await friend.request.get('/api/online/' + id)).json();
  await post(friend, `/api/online/${id}/move`, { uci: 'a7a6', ver: g.ver, ply: 7 });
  await expect(bar(page)).toContainText('Play h3?');
  await confirm(page);
  await expect.poll(async () => (await online(page, id))[8]).toBe('h2h3');
  const g2 = await (await friend.request.get('/api/online/' + id)).json();
  await post(friend, `/api/online/${id}/move`, { uci: 'b7b6', ver: g2.ver, ply: 9 });
  await expect(page.locator('#status-text')).toHaveText('Your move');
  await drag(page, 'd2', 'd4');
  await expect(yes(page)).toBeVisible();
  await post(friend, `/api/online/${id}/resign`);
  await expect(page.locator('#over')).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  expect((await online(page, id)).length).toBe(10);
});

test('two players: each one confirms on their own side', async ({ page }) => {
  await page.goto('/two-players');
  await page.getByText('Facing each other', { exact: true }).click();
  await page.getByLabel(/Confirm every move/).check();
  await page.getByRole('button', { name: 'Start the game' }).click();
  const press = (seat, name) => page.locator(seat).getByRole('button', { name, exact: true }).click();
  const played = () => page.evaluate(() => window.__two.G.moves);
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#seat-bottom')).toContainText('Play e4?');
  await square(page, 'e4').click();
  await press('#seat-bottom', 'Confirm'); // too soon
  expect(await played()).toEqual([]);
  await press('#seat-bottom', 'Cancel');
  await tap(page, 'e2', 'e4');
  await drag(page, 'd2', 'd4'); // another piece instead
  await expect(page.locator('#seat-bottom')).toContainText('Play d4?');
  await wait(page); await press('#seat-bottom', 'Confirm');
  expect(await played()).toEqual(['d2d4']);
  await pickSquare(page, '#board', 'd7'); await pickSquare(page, '#board', 'd5');
  await expect(page.locator('#seat-top [data-act="sure"]')).toBeFocused();
  await wait(page); await page.keyboard.press('Enter');
  expect(await played()).toEqual(['d2d4', 'd7d5']);
});

test('Bughouse: a move and a piece from the pocket', async ({ page }) => {
  await switchOn(page); await newAccount(page);
  await page.goto('/bughouse');
  await page.locator('#b-color').selectOption('white'); await page.locator('#b-time').selectOption('0'); await page.locator('#b-new').click();
  const on = name => page.locator(`#board-a .sq[data-sq="${name}"]`);
  await on('e2').click(); await on('e4').click();
  await expect(bar(page)).toContainText('Play e4?');
  await expect(on('e4').locator('.pc')).toHaveCount(1);
  await expect(page.locator('#moves-a')).toHaveText('—');
  await confirm(page);
  await expect(page.locator('#moves-a')).toContainText('1. e4');
  await page.evaluate(() => { for (const B of __bug.G.boards) B.thinking = true; __bug.setFen(0, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[N] w KQkq - 0 1'); });
  await page.locator('#a-bot .pk[data-role="knight"]').click(); await on('f3').click();
  await expect(bar(page)).toContainText('Play N@f3?');
  await on('d4').click();
  await expect(yes(page)).toHaveCount(0);
  await page.locator('#a-bot .pk[data-role="knight"]').click(); await on('f3').click();
  await confirm(page);
  await expect(page.locator('#moves-a')).toContainText('N@f3');
});

test('the switch in the settings is the same one', async ({ page }) => {
  await newAccount(page);
  await page.goto('/settings');
  await page.getByLabel('Confirm every move on this device').check();
  await page.goto('/board?side=white&fen=' + encodeURIComponent(SHUFFLE));
  await expect(bar(page)).toBeVisible();
  await expect(page.locator('#confirm-moves')).toBeChecked();
});

for (const [name, size] of [['a small phone', { width: 360, height: 640 }], ['a small laptop', { width: 1366, height: 650 }]]) test(`the buttons are on the screen on ${name}`, async ({ page }) => {
  await page.setViewportSize(size);
  await bot(page, SHUFFLE);
  await page.locator('#board').evaluate(el => el.scrollIntoView({ block: 'start' }));
  await page.evaluate(() => scrollBy(0, -70));
  await tap(page, 'h5', 'h6');
  await expect(yes(page)).toBeInViewport({ ratio: 1 }); await expect(no(page)).toBeInViewport({ ratio: 1 });
  await expect(square(page, 'h6')).toBeInViewport();
});
