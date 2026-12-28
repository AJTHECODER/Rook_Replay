// Fix my game: after a loss, playing on from the move that lost it.
import { test, expect, newAccount, asGuest, tap, pieceOn, PASSWORD } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';
import { phrases } from '../tools/languages.mjs';

// White gives the queen away on move 3 (Qxe5+), plays on for a while and gives up.
const LOST = 'e2e4 e7e5 d1h5 b8c6 h5e5 c6e5 b1c3 g8f6 d2d4 e5g6'.split(' ');
const app = (page, f, arg) => page.evaluate(f, arg);
const ready = page => page.waitForFunction(() => window.__chessApp && window.__chessApp.engineReady);
// Plays the lost game on the board. How it ends is up to the test.
async function lose(page, moves = LOST) {
  await ready(page);
  await app(page, moves => {
    const a = window.__chessApp; a.state.preset = 'e700'; a.startGame('standard', 518, 'white', { tc: '10+0', mode: 'engine', bot: null });
    for (const m of moves) a.applyMove(m);
  }, moves);
  page.once('dialog', d => d.accept());
  await page.locator('#resign').click();
}
const play = (page, moves) => app(page, moves => { for (const m of moves) window.__chessApp.applyMove(m); }, moves);
const board = page => app(page, () => { const s = window.__chessApp.state; return { moves: s.moves.length, fen: s.startFen, preset: s.preset, tc: s.tc, player: s.player, fix: s.fix }; });

test('the move that lost the game is found', async () => {
  const { turningPoint } = await loadSrc('fix-game.js');
  // White moves in the even positions. Positions are asked for one by one, from the end.
  const find = ws => { const seen = [], known = []; for (;;) { const t = turningPoint(Object.assign(Array(ws.length), known), ws.map((_, i) => i).filter(i => i % 2 === 0 && i < ws.length - 1)); if (t.need === undefined) return { ...t, looked: seen.length }; seen.push(t.need); known[t.need] = ws[t.need]; } };
  expect(find([50, 50, 50, 50, 50, 8, 8, 5, 5, 0])).toMatchObject({ at: 4, kind: 'move' });
  expect(find([50, 5, 90, 90, 90, 10, 10, 0]), 'the first mistake was made good').toMatchObject({ at: 4, kind: 'move' });
  expect(find([90, 90, 90, 48, 48, 35, 35, 0]), 'the bigger one of two in a row').toMatchObject({ at: 2, kind: 'move' });
  expect(find([50, 48, 48, 44, 44, 38, 38, 3, 3, 0]), 'a slow slide and then a blunder').toMatchObject({ at: 6, kind: 'move' });
  expect(find([50, 45, 45, 38, 38, 30, 28, 20, 18, 10])).toMatchObject({ at: 2, kind: 'slow' });
  expect(find([20, 15, 25, 5, 5, 0]), 'lost from the start').toMatchObject({ at: 2, kind: 'slow' });
  expect(find([50, 50, 50, 50, 85])).toEqual({ at: 4, kind: 'end', looked: 1 });
  expect(find([...Array(80).fill(50), 50, 5, 5, 0]).looked, 'it does not look at the whole game').toBeLessThan(25);
});

test('a visitor plays on from the losing move, loses, tries again and wins', async ({ page }) => {
  test.slow();
  await asGuest(page);
  await page.goto('/board');
  await lose(page);
  const go = page.getByRole('button', { name: 'Fix my game' }), note = page.locator('#fix-note');
  await expect(note).toBeHidden();
  await go.click();
  await expect(note).toContainText('Your move here was 3. Qxe5+, and it lost the game.', { timeout: 40_000 });
  expect(await pieceOn(page, 'h5')).toContain('wQ');
  await expect(go).toBeHidden();
  const start = await board(page);
  expect(start).toMatchObject({ moves: 0, preset: 'e700', tc: 'none', player: 'white', fix: { kind: 'move', move: '3. Qxe5+' } });
  expect(start.fen).toMatch(/ w KQkq - 2 3$/);
  // It is still there after a reload.
  await tap(page, 'f1', 'c4');
  await page.reload(); await ready(page);
  await expect(note).toContainText('Your move here was 3. Qxe5+');
  page.once('dialog', d => d.accept());
  await page.locator('#resign').click();
  await expect(note).toHaveText('Not this time. Try again');
  await expect(go).toBeHidden();
  await note.getByRole('button').click();
  await expect(note).toContainText('Your move here was 3. Qxe5+');
  expect(await board(page)).toEqual(start);
  await play(page, ['f1c4', 'g8f6', 'h5f7']);
  await expect(note).toContainText('You fixed it! This time you won.');
  await expect(page.locator('#win-btn')).toBeHidden();
  await expect(page.locator('#review-btn')).toBeVisible();
});

test('the review of a lost game offers it, and the fixed game changes nothing', async ({ page }) => {
  test.slow();
  await newAccount(page);
  await page.goto('/board');
  await lose(page);
  const games = async () => (await (await page.request.get('/api/games')).json()).games, rating = async () => (await page.request.get('/api/rating')).json();
  await expect.poll(async () => (await games()).length).toBe(1);
  const before = await rating(), [{ id }] = await games();
  // Another game is on the board when the lost one is opened from Stats.
  await expect(page.locator('#review-wrap')).toBeVisible();
  await page.locator('#rv-exit').click();
  await app(page, () => { window.__chessApp.startGame('standard', 518, 'white', { tc: 'none', mode: 'engine' }); window.__chessApp.applyMove('d2d4'); });
  await page.goto('/board?review=' + id);
  const offer = page.locator('#rv-fix');
  await expect(offer).toContainText('It went wrong with 3. Qxe5+.', { timeout: 60_000 });
  await offer.getByRole('button', { name: 'Fix my game' }).click();
  await expect(page.locator('#review-wrap')).toBeHidden();
  await expect(page).toHaveURL(/\/board$/);
  await expect(page.locator('#fix-note')).toContainText('Your move here was 3. Qxe5+');
  await expect(page.locator('#pos-label')).toContainText('Unrated (fixing a lost game)');
  await expect(page.locator('#other-game')).toBeVisible();
  await play(page, ['f1c4', 'g8f6', 'h5f7']);
  await expect(page.locator('#fix-note')).toContainText('You fixed it!');
  await page.waitForTimeout(1500); // time for a game to be saved, if it were
  expect(await games()).toHaveLength(1);
  expect(await rating()).toEqual(before);
  // Unless the player wants to keep it. It still counts for nothing.
  const day = async () => { const p = await (await page.request.get('/api/progress?tz=0')).json(); return [p.streak, p.goals]; }, was = await day();
  await page.locator('#fix-note').getByRole('button', { name: 'Save this game' }).click();
  await expect(page.locator('#fix-note').getByRole('link', { name: 'See your games' })).toBeVisible();
  expect((await games()).map(g => g.result).sort()).toEqual(['loss', 'win']);
  expect(await rating()).toEqual(before);
  expect(await day()).toEqual(was);
  await page.locator('#other-go').click();
  await expect.poll(() => app(page, () => window.__chessApp && window.__chessApp.state.moves[0])).toBe('d2d4');
});

test('a game given up too early goes on from the end, and a win has nothing to fix', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await lose(page, ['e2e4', 'e7e5', 'g1f3', 'b8c6']);
  await page.locator('#fix-btn').click();
  await expect(page.locator('#fix-note')).toContainText('You were still in this game when it ended.', { timeout: 40_000 });
  expect((await board(page)).fen).toMatch(/ 3$/);
  await app(page, () => window.__chessApp.startGame('standard', 518, 'white', { tc: 'none', mode: 'engine' }));
  await expect(page.locator('#fix-note')).toBeHidden();
  await play(page, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']);
  await expect(page.locator('#review-btn')).toBeVisible();
  await expect(page.locator('#fix-btn')).toBeHidden();
});

for (const lang of ['hi', 'ta', 'de', 'it']) test(`it is translated (${lang})`, async ({ page }) => {
  const say = en => phrases.find(p => p.en === en)[lang];
  await asGuest(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/board?lang=' + lang);
  await lose(page);
  await expect(page.locator('#fix-btn')).toContainText(say('Fix my game'));
  await page.locator('#fix-btn').click();
  await expect(page.locator('#fix-note')).toContainText(say('Your move here was [], and it lost the game. Find something better and win this time.').replace('[]', '3. Qxe5+'), { timeout: 40_000 });
  await expect(page.locator('#fix-note b').first()).toHaveText(say('Fix my game'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  page.once('dialog', d => d.accept());
  await play(page, ['f1c4', 'g8f6', 'h5f7']);
  await expect(page.locator('#fix-note')).toContainText(say('You fixed it!') + ' ' + say('This time you won.'));
});

test('a lost game against a friend goes on against a bot, also in Chess960 and as Black', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board'); await ready(page);
  const key = 'fix-friend-game', fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const moves = ['e2e4', 'e7e5', 'g1f3', 'd8h4', 'f3h4', 'b8c6', 'h4f3', 'g8f6', 'b1c3', 'f8b4'];
  const { id } = await (await page.request.post('/api/games', { data: { key, variant: 'chess960', pos_id: 518, start_fen: fen, moves, player_color: 'black', result: 'loss', termination: 'Resignation', extra: '{}' } })).json();
  await page.evaluate(([id, fen, moves]) => { window.__chessApp.startReview({ variant: 'chess960', startFen: fen, moves, player: 'black', preset: null, tc: 'none', outcome: { winner: 'white', termination: 'Resignation' }, names: { white: 'Friend', black: 'Me' }, gameId: id, mine: true, notes: [], extra: { online: 'x' } }); }, [id, fen, moves]);
  await expect(page.locator('#rv-fix')).toContainText('It went wrong with 2… Qh4.', { timeout: 40_000 });
  await page.locator('#rv-fix-go').click();
  expect(await board(page)).toMatchObject({ moves: 0, player: 'black', preset: 'e1000', fix: { move: '2… Qh4' } });
  await expect(page.locator('#pos-label')).toContainText('Unrated (fixing a lost game)');
  await play(page, ['b8c6']);
  await expect.poll(async () => (await board(page)).moves, { message: 'the bot answers' }).toBeGreaterThan(1);
});

test('a visitor’s fixed game can be saved after logging in', async ({ page, friend }) => {
  test.slow();
  const name = await newAccount(friend);
  await asGuest(page);
  await page.goto('/board');
  await lose(page);
  await page.locator('#fix-btn').click();
  await expect(page.locator('#fix-note')).toContainText('Your move here was 3. Qxe5+', { timeout: 40_000 });
  await play(page, ['f1c4', 'g8f6', 'h5f7']);
  await expect(page.locator('#fix-note')).toContainText('You fixed it!');
  await expect(page.locator('#fix-save')).toBeHidden();
  await page.goto('/login?login=1&next=/board');
  await page.locator('#l-user').fill(name);
  await page.locator('#l-pass').fill(PASSWORD);
  await page.locator('#f-login button[type=submit]').click();
  await page.locator('#fix-save').click();
  await expect(page.locator('#fix-note')).toContainText('See your games');
  const { games } = await (await page.request.get('/api/games')).json();
  expect(games.map(g => [g.result, g.ply_count])).toEqual([['win', 3]]);
  await page.reload();
  await expect(page.locator('#fix-note')).toContainText('See your games');
  await expect(page.locator('#nv-mine')).toContainText('Is it yours?'); // the game that was lost first
});
