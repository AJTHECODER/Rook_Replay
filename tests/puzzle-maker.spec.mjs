// The puzzle maker (/puzzle-maker) and the page a friend opens (/p/<id>).
import { test, expect, newAccount, post, tap, square, drag, asGuest } from './helpers.mjs';

const tool = (page, name) => page.getByRole('button', { name, exact: true }).click();
const place = async (page, name, ...squares) => { await tool(page, name); for (const s of squares) await square(page, s).click(); };
const check = page => page.getByRole('button', { name: 'Check my puzzle' }).click();
const change = page => page.getByRole('button', { name: 'Change the board' }).click();
const goal = (page, name) => page.getByRole('button', { name, exact: true }).click();
const panel = page => page.locator('#panel');
const PUZZLE = { title: 'Back row trouble', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', moves: ['a1a8'], goal: 'mate' };
const make = async (page, more = {}) => (await post(page, '/api/player-puzzles', { ...PUZZLE, ...more })).id;
const mine = async page => (await (await page.request.get('/api/player-puzzles')).json()).puzzles;

test('making a puzzle: two answers are refused, one is accepted, and a friend without an account solves it', async ({ page, friend }) => {
  const maker = await newAccount(page);
  await page.goto('/puzzle-maker');
  await drag(page, 'e8', 'g8');
  await expect(page.locator('#board').getByRole('button', { name: 'g8 black king', exact: true })).toHaveCount(1);
  await place(page, 'black pawn', 'f7', 'g7', 'h7');
  await place(page, 'white rook', 'a1', 'b1');
  await check(page);
  await expect(panel(page)).toContainText('Two moves give checkmate: Ra8# and Rb8#.');
  await change(page);
  await place(page, 'white rook', 'b1'); // the same piece again takes it away
  await check(page);
  await expect(panel(page)).toContainText('It works!');
  await expect(panel(page)).toContainText('White to play and mate in 1. There is one clear answer:');
  await expect(panel(page)).toContainText('1. Ra8#');
  await page.getByLabel('Give it a name').fill('see www.bad-site.com');
  await page.getByRole('button', { name: 'Get the link' }).click();
  await expect(panel(page)).toContainText('Links to other websites');
  await page.getByLabel('Give it a name').fill('Tom & <b>Jerry</b>');
  await page.getByRole('button', { name: 'Get the link' }).click();
  const link = await page.getByLabel('Link to your puzzle').inputValue();
  expect(link).toMatch(/\/p\/[A-Za-z0-9_-]{12}$/);
  await expect(page.locator('#mine')).toContainText('nobody has tried it yet');

  await friend.goto(link);
  await expect(friend.getByRole('heading', { level: 1 })).toHaveText('Tom & <b>Jerry</b>');
  await expect(friend.locator('.panel')).toContainText(`A puzzle by ${maker}`);
  await expect(friend.locator('.task')).toHaveText('White to play and mate in 1');
  await expect(square(friend, 'a1')).toHaveCSS('border-radius', '0px'); // not shaped like the page's buttons
  await tap(friend, 'a1', 'a8');
  await expect(friend.locator('#status')).toHaveText('🎉 You solved it!');
  await expect(friend.getByRole('link', { name: 'Make your own puzzle' })).toBeVisible();
  await expect.poll(async () => (await mine(page))[0]).toMatchObject({ tries: 1, solves: 1 });
  // A second go in the same browser, and the maker's own try, don't count.
  await friend.reload(); await tap(friend, 'a1', 'a8');
  await expect(friend.locator('#status')).toHaveText('🎉 You solved it!');
  await page.goto(link); await tap(page, 'a1', 'a8');
  await expect(page.locator('#status')).toHaveText('🎉 You solved it!');
  expect((await mine(page))[0]).toMatchObject({ tries: 1, solves: 1 });
});

test('the goal can be to win material, and the engine says when a goal is not possible', async ({ page, friend }) => {
  test.slow();
  await newAccount(page);
  await page.goto('/puzzle-maker');
  await place(page, 'black queen', 'a8');
  await place(page, 'white knight', 'b5');
  await drag(page, 'e1', 'g1');
  await place(page, 'white pawn', 'f2', 'g2', 'h2');
  await expect(page.locator('#goal')).toHaveText('White plays first and has to give checkmate.');
  await check(page);
  await expect(panel(page)).toContainText('The engine found no checkmate for White here', { timeout: 30_000 });
  await change(page);
  await goal(page, 'win material');
  await page.reload(); // the goal is kept with the board
  await expect(page.getByRole('button', { name: 'win material' })).toHaveAttribute('aria-pressed', 'true');
  await check(page);
  await expect(panel(page)).toContainText('It works!', { timeout: 50_000 });
  await expect(panel(page)).toContainText('White to play and win material');
  await expect(panel(page)).toContainText('1. Nc7+');
  await page.getByRole('button', { name: 'Get the link' }).click();
  await friend.goto(await page.getByLabel('Link to your puzzle').inputValue());
  await expect(friend.locator('.task')).toHaveText('White to play and win material');
});

test('the goal can be a stalemate, also for Black', async ({ page, friend }) => {
  test.slow();
  await newAccount(page);
  // White gives the rook away, and has no move left when the king takes it.
  await page.goto('/puzzle-maker');
  await page.evaluate(() => localStorage.setItem('cb-puzzle-draft', JSON.stringify({ fen: '8/5k2/8/8/8/6Rp/5q1P/7K w - - 0 1', goal: 'stalemate', title: 'Save White', result: null })));
  await page.reload();
  await check(page);
  await expect(panel(page)).toContainText('White to play and get a stalemate', { timeout: 60_000 });
  await expect(panel(page)).toContainText('1. Rg7+ Kxg7');
  await page.getByRole('button', { name: 'Get the link' }).click();
  await friend.goto(await page.getByLabel('Link to your puzzle').inputValue());
  await tap(friend, 'g3', 'g7');
  await expect(friend.locator('#status')).toHaveText('🎉 You solved it!');

  // Black leaves White's king without a move. Checkmate is the wrong answer here.
  await page.getByRole('button', { name: 'Make another' }).click();
  await page.evaluate(() => localStorage.setItem('cb-puzzle-draft', JSON.stringify({ fen: '8/8/8/8/8/2k5/7q/K7 w - - 0 1', goal: 'stalemate', title: '', result: null })));
  await page.reload();
  await goal(page, 'Black to…');
  await check(page);
  await expect(panel(page)).toContainText('It works!', { timeout: 60_000 });
  await expect(panel(page)).toContainText('Black to play and get a stalemate');
  await page.getByRole('button', { name: 'Get the link' }).click();
  await friend.goto(await page.getByLabel('Link to your puzzle').inputValue());
  await tap(friend, 'h2', 'b2');
  await expect(friend.locator('#status')).toContainText('Not the best move');
});

test('mistakes on the board are explained in plain words', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzle-maker');
  await place(page, 'white pawn', 'a8');
  await expect(page.locator('#say')).toContainText('Pawns can’t stand');
  await place(page, 'white queen', 'e8');
  await expect(page.locator('#say')).toContainText('The kings have to stay');
  await check(page);
  await expect(panel(page)).toContainText('Nobody has enough pieces');
  await change(page);
  await place(page, 'white rook', 'e4');
  await check(page);
  await expect(panel(page)).toContainText('Black’s king is in check, but it’s White’s turn');
});

test('without an account the puzzle waits until you have one', async ({ page }) => {
  await page.goto('/puzzle-maker');
  await page.evaluate(() => localStorage.setItem('cb-puzzle-draft', JSON.stringify({ fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', title: 'Mine', result: null })));
  await page.reload();
  await check(page);
  await expect(page.getByRole('link', { name: 'Sign up or log in' })).toHaveAttribute('href', '/login?signup=1&next=/puzzle-maker');
  await newAccount(page);
  await page.goto('/puzzle-maker');
  await expect(page.getByLabel('Give it a name')).toHaveValue('Mine');
  await page.getByRole('button', { name: 'Get the link' }).click();
  await expect(panel(page)).toContainText('Your puzzle is ready');
});

test('a position from one of your games', async ({ page }) => {
  await newAccount(page);
  await post(page, '/api/games', { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'black', preset: 'e400', result: 'win', termination: 'Checkmate' });
  await page.goto('/puzzle-maker');
  await page.getByRole('button', { name: 'Use one of my games' }).click();
  await page.getByRole('button', { name: /Won against the 400 bot/ }).click();
  await expect(page.locator('#who')).toHaveText('Black plays next.');
  await page.getByRole('button', { name: 'Use this position' }).click();
  await check(page);
  await expect(panel(page)).toContainText('Black to play and mate in 1');
  await expect(panel(page)).toContainText('1… Qh4#');
});

const LEGAL = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6', 'f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'];
test('“Make one for me” finds a puzzle in your own game, ready to send', async ({ page }) => {
  test.slow();
  await newAccount(page);
  await post(page, '/api/games', { variant: 'standard', start_fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: LEGAL, player_color: 'white', preset: 'e400', result: 'win', termination: 'Checkmate' });
  await page.goto('/puzzle-maker');
  await page.getByRole('button', { name: 'Make one for me' }).click();
  await expect(panel(page)).toContainText('It works!', { timeout: 100_000 });
  await expect(panel(page)).toContainText('From your game on');
  await expect(page.getByRole('button', { name: 'Another one' })).toBeVisible();
  await page.getByRole('button', { name: 'Get the link' }).click();
  await expect(panel(page)).toContainText('Your puzzle is ready');
});

test('“Make one for me” uses a famous game for a visitor, and can be stopped', async ({ page }) => {
  test.slow();
  await page.route('**/data/famous.json', route => route.fulfill({ json: [{ white: 'Legall', black: 'Saint Brie', year: 1750, moves: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#' }] }));
  await page.goto('/puzzle-maker');
  const auto = page.getByRole('button', { name: 'Make one for me' });
  await auto.click();
  await page.getByRole('button', { name: 'Stop' }).click();
  await auto.click();
  await expect(panel(page)).toContainText('It works!', { timeout: 100_000 });
  await expect(panel(page)).toContainText('From Legall against Saint Brie, 1750.');
});

test('the server refuses bad puzzles and bad names, and only the maker can delete', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  const bad = async more => (await page.request.post('/api/player-puzzles', { data: { ...PUZZLE, ...more } })).status();
  expect(await bad({ moves: ['a1a9'] })).toBe(400);
  expect(await bad({ moves: ['a1a7'] })).toBe(400); // says mate, but it isn't
  expect(await bad({ moves: 'a1a8' })).toBe(400);
  expect(await bad({ fen: 'nonsense' })).toBe(400);
  expect(await bad({ goal: 'x' })).toBe(400);
  expect(await bad({ goal: 'stalemate' })).toBe(400);
  expect(await bad({ goal: 'material' })).toBe(400); // nothing is won
  expect(await bad({ goal: 'toString' })).toBe(400);
  expect(await bad({ title: 'f u c k' })).toBe(400);
  const id = await make(page);
  expect((await friend.request.delete('/api/player-puzzles/' + id)).status()).toBe(404);
  await page.goto('/puzzle-maker');
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.waitForTimeout(500); // a double tap is not a yes
  await page.getByRole('button', { name: 'Really delete?' }).click();
  await expect(page.locator('#mine')).toBeHidden();
  expect((await friend.request.get('/p/' + id)).status()).toBe(404);
});

test('a player can report a puzzle, and an admin takes it off', async ({ page, friend, browser, baseURL }) => {
  const maker = await newAccount(page), id = await make(page, { title: 'Report me' });
  await newAccount(friend);
  await friend.goto('/p/' + id);
  await friend.getByRole('button', { name: 'Report this puzzle' }).click();
  await friend.getByRole('checkbox').check();
  await friend.getByRole('button', { name: 'Send report' }).click();
  await expect(friend.getByRole('dialog')).toContainText(`You also blocked ${maker}`);
  expect((await friend.request.get('/p/' + id)).status(), 'blocked players don’t see each other’s puzzles').toBe(404);

  const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true, serviceWorkers: 'block' }), admin = await context.newPage();
  await newAccount(admin, { admin: true });
  await admin.goto('/admin');
  const report = admin.locator('#rep-list .msg', { hasText: maker });
  await expect(report).toContainText('About the puzzle');
  await report.getByRole('button', { name: 'Take the puzzle off the site' }).click();
  await expect(report).toContainText('the puzzle is gone');
  await expect(admin.locator('#pp-list tr', { hasText: maker }).getByRole('button', { name: 'Put it back' })).toBeVisible();
  await context.close();
  expect((await page.request.get('/p/' + id)).status()).toBe(404);
  expect((await mine(page))[0].hidden).toBe(true);
  expect((await page.request.delete('/api/player-puzzles/' + id)).status()).toBe(404);
  expect((await friend.request.post('/api/admin/player-puzzles', { data: { id, hidden: false } })).status()).toBe(403);
});

for (const path of ['/puzzle-maker', '/p/']) test(`${path} fits a small phone`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await newAccount(page);
  const id = await make(page, { title: 'W'.repeat(50) });
  await page.goto(path === '/p/' ? path + id : path);
  await expect(square(page, 'a1')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
