// Problems found by the daily check of 29 December 2026 (PR 160 and later): whose game is it?
import { test, expect, newAccount, PASSWORD, square, tap } from './helpers.mjs';

const KEY = 'chess960-vs-stockfish-v1', START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const mateIn1 = { startFen: START, moves: ['f2f3', 'e7e5', 'g2g4'], player: 'black', saved: false, savedId: null, saveKey: null };
const get = async (page, url) => (await page.request.get(url)).json();
const games = async page => (await get(page, '/api/games')).games;
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('cb-unsaved-games') || '[]'));
const bar = page => page.locator('#nv-mine');
const knownPlayer = page => expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
let n = 0;
async function board(page, change = {}, url = '/board?strength=e800') {
  await page.goto(url);
  await expect(square(page, 'e1')).toBeVisible();
  await page.evaluate(([k, change]) => {
    const s = JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(k)), change)), o = 'rook-replay-settings';
    localStorage.setItem(o, JSON.stringify({ ...JSON.parse(localStorage.getItem(o) || '{}'), autoReview: false }));
    addEventListener('pagehide', () => { localStorage.setItem(k, s); sessionStorage.removeItem('cb-board-mine'); });
  }, [KEY, { ...mateIn1, gid: 'daily29' + Date.now() + n++, ...change }]);
  await page.goto('/board');
  await expect(square(page, 'e1')).toBeVisible();
}
async function winAsVisitor(page, change, url) {
  await board(page, change, url);
  await tap(page, 'd8', 'h4');
  await expect(page.locator('#flash')).toContainText('log in to save it');
}
async function logIn(page, name, next = '/playing') {
  await page.goto('/login?login=1&next=' + next);
  await page.locator('#l-user').fill(name);
  await page.locator('#l-pass').fill(PASSWORD);
  await page.locator('#f-login button[type=submit]').click();
  await page.waitForURL(url => url.pathname !== '/login');
  await knownPlayer(page);
}
// Like the button in the menu.
async function logOut(page) {
  await page.request.post('/api/logout');
  await page.evaluate(() => localStorage.setItem('cb-logged-out', '1'));
  await page.goto('/login?login=1');
}
const older = async friend => { const name = await newAccount(friend); await friend.waitForTimeout(20); return name; };

test('a rated win that was being sent when the page was closed stays the player’s, and rated', async ({ page }) => {
  await newAccount(page);
  await board(page);
  await knownPlayer(page);
  await page.route('**/api/games', r => (r.request().method() === 'POST' ? undefined : r.fallback())); // no answer
  await tap(page, 'd8', 'h4');
  await expect.poll(async () => (await kept(page)).map(g => !!g.who)).toEqual([true]);
  // The browser is closed just now: what it had written down is what is found the next time.
  await page.evaluate(k => {
    const was = [k, 'cb-unsaved-games'].map(x => [x, localStorage.getItem(x)]);
    addEventListener('pagehide', () => { for (const [x, v] of was) localStorage.setItem(x, v); sessionStorage.removeItem('cb-board-mine'); });
  }, KEY);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.context().route(url => /^https?:$/.test(url.protocol) && url.hostname !== 'localhost', r => r.abort());
  await page.goto('/board');
  await expect.poll(async () => (await get(page, '/api/rating')).games).toBe(1);
  await expect(bar(page)).toHaveCount(0);
  expect((await games(page)).length).toBe(1);
  await expect.poll(() => kept(page)).toEqual([]); // the server has it a moment before the answer is here
});

test('“Yes, save” without internet: the game is saved when it is back, and the message says so', async ({ page, friend, context }) => {
  const name = await older(friend);
  await winAsVisitor(page);
  await logIn(page, name, '/board');
  await expect(bar(page)).toContainText('Is it yours?');
  await context.setOffline(true);
  await bar(page).getByRole('button', { name: 'Yes, save' }).click();
  await expect(bar(page)).toContainText('Not saved yet');
  await context.setOffline(false);
  await expect(bar(page)).toContainText('Saved.');
  expect((await games(page)).length).toBe(1);
  expect((await get(page, '/api/rating')).games).toBe(0);
});

test('a shared computer: a saved game is not offered to the next player', async ({ page, friend }) => {
  const a = await older(friend); await friend.context().clearCookies(); const b = await older(friend);
  await winAsVisitor(page);
  await logIn(page, a);
  await bar(page).getByRole('button', { name: 'Yes, save' }).click();
  await expect(bar(page)).toContainText('Saved.');
  await logOut(page);
  await logIn(page, b, '/board');
  await page.waitForTimeout(1200);
  await expect(bar(page)).toHaveCount(0);
  await expect(square(page, 'd8').locator('.pc')).toHaveCount(1); // not the other player's game on the board either
  expect(await games(page)).toEqual([]);
});

test('“Not mine”, and then its owner saves it: nobody is asked again', async ({ page, friend }) => {
  const a = await older(friend); await friend.context().clearCookies(); const b = await older(friend);
  await winAsVisitor(page);
  await logIn(page, a, '/board');
  await bar(page).getByRole('button', { name: 'Not mine' }).click();
  await logOut(page);
  await logIn(page, b);
  await bar(page).getByRole('button', { name: 'Yes, save' }).click();
  await expect(bar(page)).toContainText('Saved.');
  await logOut(page);
  await logIn(page, a, '/board');
  await page.waitForTimeout(1200);
  await expect(bar(page)).toHaveCount(0);
  expect(await kept(page)).toEqual([]);
});

test('a visitor’s game that ends after logging in in another tab: asked, not “You are logged out”', async ({ page, friend, context }) => {
  const name = await older(friend);
  await board(page);
  const other = await context.newPage();
  await logIn(other, name);
  await tap(page, 'd8', 'h4');
  await expect(bar(page)).toContainText('Is it yours?');
  await bar(page).getByRole('button', { name: 'Yes, save' }).click();
  await expect(bar(page)).toContainText('Saved.');
  expect((await games(page)).length).toBe(1);
});

test('a visitor’s story win that isn’t theirs doesn’t go on saying “Saving your game…”', async ({ page, friend }) => {
  const name = await older(friend);
  await winAsVisitor(page, {}, '/board?story=1');
  await logIn(page, name, '/board');
  await bar(page).getByRole('button', { name: 'Not mine' }).click();
  await expect(page.locator('#ladder-note')).toContainText('not saved to your account');
});

test('a visitor’s draw and then a move taken back: the next ending knows where it went on', async ({ page }) => {
  // Taking the last rook is a draw: only the kings are left.
  await board(page, { startFen: 'k7/8/8/8/8/8/2r5/K7 w - - 0 1', moves: ['a1b1', 'a8a7'], player: 'white' });
  await tap(page, 'b1', 'c2');
  await expect.poll(async () => (await kept(page)).length).toBe(1);
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k)).resumedAt, KEY)).toBe(2);
});

// ------------------------------------------------------------ the smaller ones
test('a second finger on the board doesn’t play the move', async ({ page }) => {
  await page.goto('/two-players');
  const start = page.getByRole('button', { name: /start/i }).first(); if (await start.count()) await start.click();
  await expect(page.locator('.sq[data-sq="e2"]')).toBeVisible();
  const played = await page.evaluate(() => {
    const at = s => { const r = document.querySelector(`.sq[data-sq="${s}"]`).getBoundingClientRect(); return { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }; };
    const fire = (type, id, s, on) => document.elementFromPoint(at(on || s).clientX, at(on || s).clientY).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1, button: type === 'pointermove' ? -1 : 0, ...at(s) }));
    fire('pointerdown', 1, 'e2'); fire('pointermove', 1, 'e3'); // the piece is held over e3
    fire('pointerup', 2, 'e4'); // another finger leaves e4
    const early = !!document.querySelector('.sq[data-sq="e4"] img, .sq[data-sq="e4"] .pc');
    fire('pointerup', 1, 'e3');
    return { early, e3: !!document.querySelector('.sq[data-sq="e3"] img, .sq[data-sq="e3"] .pc') };
  });
  expect(played).toEqual({ early: false, e3: true });
});

test('Pawn to Queen and story mode: the whole board is on a small laptop’s screen', async ({ page }) => {
  await newAccount(page);
  await page.request.post('/api/school', { data: { today: new Date().toISOString().slice(0, 10), ev: { kind: 'start', lvl: 900, key: 'z1' } } }); // placed in a land
  await page.setViewportSize({ width: 1366, height: 641 });
  for (const url of ['/school#homework-2-1', '/board?story=1', '/board?legend=tal', '/board?school=1']) {
    await page.goto('about:blank'); await page.goto(url);
    const last = page.locator('.sq[data-sq="a1"], .sq[data-sq="h1"]').first();
    await expect(last).toBeVisible();
    await expect.poll(async () => { const b = await last.boundingBox(); return !b ? 9999 : Math.round(b.y + b.height + await page.evaluate(() => scrollY)); }, { message: url }).toBeLessThanOrEqual(641);
  }
});

test('analysis: the note and the FEN follow the board, also while the cursor is in them', async ({ page }) => {
  await page.goto('/analysis');
  await page.evaluate(() => window.__an.play('e2e4'));
  await page.locator('#note').fill('Kings pawn');
  await page.evaluate(() => window.__an.play('e7e5'));
  await expect(page.locator('#note')).toHaveValue('');
  await page.locator('#fen').focus();
  await page.evaluate(() => window.__an.play('g1f3'));
  await expect(page.locator('#fen')).toHaveValue(/5N2/);
  await page.evaluate(() => window.__an.go(1));
  await expect(page.locator('#note')).toHaveValue('Kings pawn');
});

test('analysis: “Set up a position” without a change keeps en passant, and Chess960 castling is castling', async ({ page }) => {
  await page.goto('/analysis');
  await page.evaluate(() => { for (const u of ['e2e4', 'a7a6', 'e4e5', 'd7d5']) window.__an.play(u); window.__an.openEditor(); window.__an.edDone(); });
  await expect(page.locator('#fen')).toHaveValue(/ d6 0 3$/);
  await page.goto('/analysis?fen=' + encodeURIComponent('r3kb1r/ppp2ppp/2n5/3Np3/8/5N2/PPPP1PPP/R1BQ1K1R w KQkq - 0 1') + '&moves=f1h1');
  await expect(page.locator('#moves')).toContainText('O-O');
});

test('importing a game with German or small piece letters', async ({ page }) => {
  await page.goto('/board');
  await expect(square(page, 'e1')).toBeVisible();
  await page.getByRole('button', { name: /Import a game/ }).first().click();
  await page.locator('#ex-text').fill('1. d4 d5 2. Sf3 nf6 3. Lg5 e6 1/2-1/2');
  await page.locator('#ex-dialog button:visible').filter({ hasText: /open|load|explore/i }).first().click();
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.explore && window.__chessApp.state.explore.line.join(' '))).toBe('d2d4 d7d5 g1f3 g8f6 c1g5 e7e6');
});

test.describe('a tournament that is gone', () => {
  test.use({ expectedProblems: [/^404 for \/api\/tournaments\//] });
  test('a cancelled tournament says so to those who joined', async ({ page, friend }) => {
    await newAccount(page); await newAccount(friend);
    const { id } = await (await friend.request.post('/api/tournaments', { data: { name: 'Class cup', minutes: 10, increment: 0, maxPlayers: 5, variant: 'standard', double: false } })).json();
    await page.request.post(`/api/tournaments/${id}/join`, { data: {} });
    await page.goto('/tournaments/' + id);
    await expect(page.locator('#t-joinbox')).toContainText('You\'re in!');
    await page.route(`**/api/tournaments/${id}`, r => r.fulfill({ status: 404, json: { error: 'Tournament not found.' } }));
    await expect(page.locator('#t-name')).toHaveText('This tournament was cancelled.');
    await expect(page.locator('#t-joinbox')).toBeHidden();
    await expect(page.locator('#t-back')).toBeVisible();
  });
});
