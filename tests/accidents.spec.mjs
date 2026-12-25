// Things that go wrong in real life: a lost connection, impatient taps, going back, a refresh in the middle.
import { test, expect, newAccount, asGuest, post, tap, square } from './helpers.mjs';

const text = page => page.locator('#status-text');
const results = async page => (await (await page.request.get('/api/games')).json()).games.map(g => g.result);
// Opens the board with White to move, a queen and a king against a king: Qf7 is stalemate, Qg7 and Qa8 are checkmate.
async function queenEnding(page, url) {
  await page.goto(url);
  await expect(square(page, 'e1')).toBeVisible();
  await page.evaluate(() => {
    const k = 'chess960-vs-stockfish-v1', s = Object.assign(JSON.parse(localStorage.getItem(k)), { startFen: '7k/Q7/7K/8/8/8/8/8 w - - 0 1', moves: [], player: 'white', saved: false, savedId: null });
    addEventListener('pagehide', () => localStorage.setItem(k, JSON.stringify(s)));
  });
  await page.reload();
  await expect(square(page, 'a7').locator('.pc')).toBeVisible();
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1); // logged in, so the game can be saved
}

test('story: a win after taking back a draw is saved and wins the island', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page, '/board?story=1');
  await tap(page, 'a7', 'f7');
  await expect.poll(() => results(page)).toEqual(['draw']);
  await page.locator('#undo').click();
  await tap(page, 'a7', 'a8');
  await expect.poll(() => results(page)).toEqual(['win', 'draw']);
  expect((await (await page.request.get('/api/story')).json()).won).toBe(1);
  await expect(page.locator('#ladder-note')).toContainText('Bring your pawn on board');
});

test('a second ending that is no better is not added to the stats', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board'); // reviews start by themselves otherwise
  await page.evaluate(() => { const k = 'rook-replay-settings'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), autoReview: false })); });
  await queenEnding(page, '/board?story=1');
  for (let i = 0; i < 2; i++) {
    await tap(page, 'a7', 'f7');
    await expect.poll(() => results(page)).toEqual(['draw']);
    await page.locator('#undo').click();
  }
  await tap(page, 'a7', 'f7');
  await page.waitForTimeout(800);
  expect(await results(page)).toEqual(['draw']);
});

test('puzzles: without internet the page says so, and tries again when asked', async ({ page }) => {
  await newAccount(page);
  let off = true;
  await page.context().route('**/data/puzzles/*.json', r => off ? r.abort() : r.fallback());
  for (const mode of ['rated', 'daily', 'themes']) {
    off = true;
    await page.goto('/puzzles?mode=' + mode);
    await expect(text(page)).toContainText('Check your internet');
    off = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(text(page)).toContainText('Your turn');
  }
  off = true;
  await page.goto('/school#level');
  await expect(page.locator('#st')).toContainText('could not be loaded');
  off = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#st')).not.toContainText('could not be loaded');
});

test('vision trainer: without internet the round ends with a message', async ({ page }) => {
  await asGuest(page);
  await page.context().route('**/data/puzzles/*.json', r => r.abort());
  await page.goto('/vision');
  await page.locator('#b-start').click();
  await expect(page.locator('#b-start')).toBeEnabled();
});

test('puzzles: a slow puzzle does not appear under another tab', async ({ page }) => {
  await newAccount(page);
  await page.context().route('**/data/puzzles/*.json', async r => { await new Promise(done => setTimeout(done, 1000)); await r.fallback(); });
  await page.goto('/puzzles?mode=daily');
  await page.waitForTimeout(200);
  await page.locator('#t-rush').click();
  await page.waitForTimeout(1800);
  await expect(text(page)).toContainText('Press Start');
  expect(await page.evaluate(() => window.__pz.P)).toBe(null);
});

test('Sprint: two quick taps on Start use one of the day’s goes', async ({ page }) => {
  await newAccount(page, { free: true });
  await page.goto('/puzzles?mode=rush');
  await expect(text(page)).toContainText('Press Start');
  let goes = 0;
  page.on('request', r => { if (r.url().endsWith('/api/quota') && r.postData().includes('rush')) goes++; });
  await page.locator('#rush-start').dblclick();
  await expect(text(page)).toContainText('Your turn');
  expect(goes).toBe(1);
  expect(await page.evaluate(() => window.__pz.rush.used.size)).toBe(1);
});

test('a puzzle battle goes on after a refresh where it was', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  const { id } = await post(page, '/api/battles', { minutes: 3 });
  await post(friend, `/api/battles/${id}/join`);
  await page.goto('/puzzles?battle=' + id);
  await expect.poll(() => page.evaluate(() => window.__pz && window.__pz.P && window.__pz.P.idx), { timeout: 20_000 }).toBe(1);
  const first = await page.evaluate(() => window.__pz.P.id);
  const wrong = () => page.evaluate(() => { const P = window.__pz.P, s = window.__pz.solutionMove(); return window.__pz.tryMove(window.__pz.legalMoves().find(m => { const q = P.pos.clone(); if ((m.to < 8 || m.to > 55) && P.pos.board.get(m.from).role === 'pawn') return false; q.play(m); return !(m.from === s.from && m.to === s.to) && !q.isCheckmate(); })); });
  await wrong();
  await expect.poll(() => page.evaluate(() => window.__pz.P && window.__pz.P.id)).not.toBe(first);
  await expect.poll(async () => (await (await page.request.get('/api/battles/' + id)).json()).c.misses).toBe(1);
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__pz && window.__pz.P && window.__pz.P.idx)).toBe(1);
  expect(await page.evaluate(() => window.__pz.P.id)).not.toBe(first);
});

test('reviewing the same game again keeps what was practised', async ({ page }) => {
  await newAccount(page);
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  const items = [{ fen, posKey: fen.split(' ').slice(0, 4).join(' '), moves: ['h5f7'], played: 'd2d3', playedSan: 'd3', bestSan: 'Qxf7#', cls: 'blunder', moveNo: 4, color: 'white', label: 'Test game', date: Date.now() }];
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const due = async () => (await (await page.request.get('/api/mistakes?today=' + day(0))).json()).counts.due;
  expect(await post(page, '/api/mistakes', { items, game: 'g1', today: day(-1) })).toMatchObject({ added: 1 });
  const { items: [m] } = await (await page.request.get('/api/mistakes?today=' + day(0))).json();
  await post(page, `/api/mistakes/${m.id}/result`, { ok: true, today: day(0) });
  expect(await due()).toBe(0);
  expect(await post(page, '/api/mistakes', { items, game: 'g1', today: day(-1) })).toMatchObject({ added: 0, repeated: 0 });
  expect(await due()).toBe(0);
  // The same mistake in another game does come back.
  expect(await post(page, '/api/mistakes', { items, game: 'g2', today: day(-1) })).toMatchObject({ added: 0, repeated: 1 });
  expect(await due()).toBe(1);
});

test('a deleted player’s games are called off', async ({ page, friend }) => {
  await newAccount(friend, { admin: true });
  const name = await newAccount(page);
  const { id } = await post(page, '/api/online', { variant: 'standard', color: 'white', minutes: 0, increment: 0 });
  await post(friend, `/api/online/${id}/join`);
  const { users } = await (await friend.request.get('/api/admin/users')).json();
  const r = await friend.request.delete('/api/admin/users/' + users.find(u => u.username === name).id);
  expect(r.ok()).toBe(true);
  expect((await (await friend.request.get('/api/online/' + id)).json()).status).toBe('aborted');
});

test('a game played on a page opened without internet is saved later', async ({ page }) => {
  await newAccount(page);
  let off = true;
  await page.context().route('**/api/**', r => off ? r.abort() : r.fallback());
  await page.goto('/board?side=white&fen=' + encodeURIComponent('7k/Q7/7K/8/8/8/8/8 w - - 0 1'));
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#flash')).toContainText('This game is not saved yet');
  off = false;
  await page.locator('#save-again').click();
  await expect.poll(() => results(page)).toEqual(['win']);
});

test('pages say so in plain words when the internet is away', async ({ page }) => {
  await newAccount(page);
  await page.context().route('**/api/**', r => r.abort());
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
  for (const url of ['/friends', '/stats', '/profile']) {
    await page.goto(url);
    await expect(page.getByText('No internet connection.').first()).toBeVisible();
    await expect(page.locator('#nv-login')).toBeHidden();
  }
});

test('a game that ends before the page knows who is playing is saved', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page, '/board?strength=e800');
  let slow = true;
  await page.route('**/api/me', async r => { if (slow) await new Promise(done => setTimeout(done, 2500)); await r.fallback(); });
  await page.reload();
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#status')).toContainText('You win');
  await expect(page.locator('#flash')).not.toContainText('Make a free account');
  await expect.poll(() => results(page)).toEqual(['win']);
  slow = false;
});

test('choosing another strength in the middle of a game is for the next game', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?strength=e100');
  await page.locator('#color').selectOption('white');
  await page.locator('#new-game').click();
  await page.locator('#difficulty').selectOption('e800'); // not moved yet: this game
  const preset = () => page.evaluate(() => JSON.parse(localStorage.getItem('chess960-vs-stockfish-v1')).preset);
  expect(await preset()).toBe('e800');
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#moves')).toContainText('e4');
  await page.locator('#difficulty').selectOption('max');
  await expect(page.locator('#flash')).toContainText('next game');
  expect(await preset()).toBe('e800');
  await page.locator('#new-game').click();
  await expect.poll(preset).toBe('max');
});

test('friend: a move made just after a draw offer counts, and the offer lapses', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  const { id } = await post(page, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  await post(friend, `/api/online/${id}/join`);
  await page.goto('/play/' + id);
  await expect(text(page)).toHaveText('Your move');
  await page.route(`**/api/online/${id}?*`, r => r.abort()); // the page hasn't heard of the offer
  await post(friend, `/api/online/${id}/draw`, { action: 'offer' });
  await tap(page, 'e2', 'e4');
  const game = async () => (await page.request.get('/api/online/' + id)).json();
  await expect.poll(async () => (await game()).moves).toEqual(['e2e4']);
  expect((await game()).drawOffer).toBeFalsy();
  // An answer to a position that is no longer on the board is still refused.
  await post(friend, `/api/online/${id}/move`, { uci: 'e7e5', ver: (await game()).ver });
  expect(await post(page, `/api/online/${id}/move`, { uci: 'd2d4', ver: 1, ply: 0 })).toMatchObject({ stale: true });
});
