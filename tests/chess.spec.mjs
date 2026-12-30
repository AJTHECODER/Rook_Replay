// Chess rules and chess knowledge that were wrong once: Chess960 castling, impossible positions, hints, names of openings, PGN.
import { test, expect, newAccount, asGuest, post, square, tap } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const TWO_QUEENS = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNQQKBNR w KQkq - 0 1'; // and all eight pawns
const app = async (page, url = '/board') => { await page.goto(url); await expect(square(page, 'e1')).toBeVisible(); };

test('Chess960: tapping the king twice does not castle when it stands on its castling square', async ({ page }) => {
  await asGuest(page);
  await app(page);
  await page.evaluate(() => window.__chessApp.startGame('chess960', 0, 'white', { mode: 'human', fen: '4k3/8/8/8/8/8/8/R5KR w HA - 0 1' }));
  await tap(page, 'g1', 'g1');
  expect(await page.evaluate(() => window.__chessApp.state.moves)).toEqual([]);
  await tap(page, 'g1', 'h1');
  expect(await page.evaluate(() => window.__chessApp.derived.history.map(h => h.san))).toEqual(['O-O']);
  await page.goto('/analysis?fen=' + encodeURIComponent('4k3/8/8/8/8/8/8/R5KR w HA - 0 1'));
  await tap(page, 'g1', 'g1');
  await expect(page.locator('#moves')).toContainText('Play a move');
});

test('a position with too many pieces does not stop the engine', async ({ page }) => {
  await asGuest(page);
  await app(page, '/board?fen=' + encodeURIComponent(TWO_QUEENS));
  await expect(page.locator('#flash')).toContainText('too many pieces');
  await page.goto('/analysis?fen=' + encodeURIComponent(TWO_QUEENS));
  await expect(page.locator('#eng-info')).toContainText('can’t look at this position');
  await page.locator('#fen').fill('4k3/8/8/8/8/8/PPPPPPP1/1QQ1K3 w - - 0 1'); // seven pawns: that is possible
  await page.locator('#fen-load').click();
  await expect(page.locator('#lines')).toContainText(/\d/, { timeout: 30_000 });
});

test('Flip on the analysis board never shows the lines of the position before', async ({ page }) => {
  await asGuest(page);
  await page.goto('/analysis');
  await expect(page.locator('#lines')).toContainText(/\d/, { timeout: 30_000 });
  const lines = await page.evaluate(() => { window.__an.play('e2e4'); document.getElementById('b-flip').click(); return document.getElementById('lines').textContent; });
  expect(lines).toBe('');
  await expect(page.locator('#evbar')).toHaveClass(/flip/);
});

test('setting up a position keeps lost castling rights lost', async ({ page }) => {
  await asGuest(page);
  const after = async (fen, change = '') => {
    await page.goto('/analysis?fen=' + encodeURIComponent(fen));
    await page.locator('#b-edit').click();
    if (change) await page.evaluate(k => { window.__an.setPiece(k); window.__an.edTap(18); }, change);
    await page.locator('#ed-done').click();
    return page.evaluate(() => window.__an.A.start.split(' ')[2]);
  };
  expect(await after('r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1')).toBe('-');
  expect(await after('r3k2r/8/8/8/8/8/8/R3K2R w Kq - 0 1', 'wN')).toBe('Kq');
  expect(await after('1r2k1r1/8/8/8/8/8/8/1R2K1R1 w GB - 0 1')).toMatch(/^(GB|KQ)$/); // Chess960
  await page.locator('#b-edit').click();
  await page.locator('#ed-start').click();
  await page.locator('#ed-done').click();
  expect(await page.evaluate(() => window.__an.A.start.split(' ')[2])).toBe('KQkq');
});

test('hints use the aim of the variant', async ({ page }) => {
  await asGuest(page);
  await app(page);
  for (const [variant, fen, words] of [
    ['antichess', '8/8/8/3p4/4P3/8/p7/7K w - - 0 1', 'You have to take when you can. Look for a capture with your pawn.'],
    ['kingofthehill', '7k/8/8/8/8/3K4/8/8 w - - 0 1', 'You can win right now! Look at your king.'],
    ['racingkings', '8/8/8/8/8/8/k6K/8 w - - 0 1', 'It is a race: bring your king closer to the 8th rank.'],
  ]) {
    await page.evaluate(([v, f]) => window.__chessApp.setPosition(f, 'white', v), [variant, fen]);
    await expect(page.locator('#hint')).toBeEnabled({ timeout: 45_000 });
    await page.locator('#hint').click();
    await expect(page.locator('#coach')).toContainText(words);
  }
});

test('an opening is named by its position, whatever the order of the moves', async ({ page }) => {
  await asGuest(page);
  await app(page);
  const name = sans => page.evaluate(s => { const o = window.__chessApp.openingFor(s.split(' ')); return o && o.name; }, sans);
  await expect.poll(() => name('e4'), { timeout: 30_000 }).toBe('King\'s Pawn Game');
  expect(await name('c4 e6 Nf3 d5 d4 Nf6 Nc3 Be7 Bg5 O-O e3 h6 Bh4 b6')).toBe('Queen\'s Gambit Declined: Tartakower Defense');
  expect(await name('e4 e6 Nf3 c5 d4 cxd4 Nxd4 a6')).toBe('Sicilian Defense: Kan Variation');
  expect(await name('a3 e5 h3 a6 b3')).toBe('Global Opening');
});

test('book moves do not lift the accuracy of a game', async ({ page }) => {
  await newAccount(page);
  await app(page);
  await page.evaluate(() => {
    const A = window.__chessApp, g = A.gamesFromPgn('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0')[0];
    A.startReview({ variant: 'standard', startFen: g.startFen, moves: g.moves, player: 'black', preset: null, tc: 'none', names: g.names });
  });
  await expect.poll(() => page.evaluate(() => window.__chessApp.review?.done), { timeout: 50_000 }).toBe(true);
  const { moves, acc } = await page.evaluate(() => { const R = window.__chessApp.review; return { moves: R.moves.map(m => ({ cls: m.cls, acc: m.acc })), acc: R.acc.black }; });
  const book = moves.filter(m => m.cls === 'book'), black = moves.filter((m, i) => i % 2 && m.acc != null);
  expect(book.length).toBeGreaterThan(1);
  expect(book.every(m => m.acc === null)).toBe(true);
  expect(acc).toBeCloseTo(black.reduce((t, m) => t + m.acc, 0) / black.length, 3);
  expect(acc).toBeLessThan(60); // 3...Nf6 allows mate
});

test('a copied PGN has the right date, clock and kind of game', async ({ page }) => {
  await newAccount(page);
  const { id } = await post(page, '/api/games', { variant: 'standard', start_fen: START, moves: ['e2e4', 'e7e5'], player_color: 'white', preset: null, result: 'win', termination: 'Resignation', time_control: '7.5+4',
    extra: JSON.stringify({ opponent: 'Ben', names: { white: 'Anna', black: 'Ben' } }) });
  await page.route('**/api/games/' + id, async r => { const response = await r.fetch(), json = await response.json(); json.game.created_at = Date.UTC(2024, 2, 5, 12); await r.fulfill({ response, json }); });
  await page.goto('/board?review=' + id);
  await expect.poll(() => page.evaluate(() => window.__chessApp?.review?.pgn || '')).toContain('[Date "2024.03.05"]');
  const pgn = await page.evaluate(() => window.__chessApp.review.pgn);
  expect(pgn).toContain('[TimeControl "450+4"]');
  expect(pgn).toContain('[Event "Casual game"]');
  const copied = text => page.evaluate(t => { window.__chessApp.loadPgnText(t); return window.__chessApp.pgnText(); }, text);
  expect(await copied('[Event "Wijk"]\n[Date "1999.01.20"]\n[White "A"]\n[Black "B"]\n\n1. e4 e5 *')).toContain('[Date "1999.01.20"]');
  expect(await copied('1. d4 d5 *')).toContain('[Date "????.??.??"]');
});

test('a GIF without review works for the kinds with their own start', async ({ page }) => {
  await newAccount(page);
  const kinds = { nocastling: START.replace('KQkq', '-'), pawnsonly: '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1', threecheck: START.replace(' - 0', ' - 3+3 0') };
  for (const [variant, start_fen] of Object.entries(kinds)) await post(page, '/api/games', { variant, start_fen, moves: ['e2e4', 'e7e5'], player_color: 'white', preset: 'e400', result: 'win', termination: 'Resignation' });
  await page.goto('/gif');
  const buttons = page.locator('[data-plain]');
  await expect(buttons).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { document.getElementById('rv-title').textContent = ''; });
    await buttons.nth(i).click();
    await expect(page.locator('#rv-title')).toContainText(/· 1 move$/); // both half moves could be played
    await expect(page.locator('#preview')).toBeVisible();
    await expect(page.locator('#msg')).not.toHaveClass(/bad/);
  }
});

test('the tablebase page calls a move that wins just as fast perfect', async ({ page }) => {
  await asGuest(page);
  const move = (uci, san, dtm) => ({ uci, san, category: 'loss', dtm, dtz: dtm, checkmate: false, stalemate: false, insufficient_material: false });
  await page.route('**/api/tablebase?*', r => r.fulfill({ json: { category: 'win', dtm: 19, dtz: 19, checkmate: false, stalemate: false, insufficient_material: false, moves: [move('a1a4', 'Ra4', -18), move('e1e2', 'Ke2', -18), move('a1b1', 'Rb1', -22)] } }));
  await page.goto('/endgames/tablebase?fen=8/8/8/4k3/8/8/8/R3K3_w_-_-_0_1');
  for (const [uci, words] of [['e1e2', 'is a perfect move'], ['a1b1', 'but not the fastest way']]) {
    await page.locator(`#moves [data-uci="${uci}"]`).click();
    await expect(page.locator('#hist')).toContainText(words);
    await page.locator('#b-back').click();
  }
});

test('review: a pinned queen that can still take the attacker is not said to be stuck', async () => {
  const { describeTactic } = await loadSrc('tactics.js');
  const text = (fen, from, to) => describeTactic(Chess.fromSetup(parseFen(fen).unwrap()).unwrap(), { from, to }).text;
  expect(text('r5k1/8/8/8/4Q3/8/8/4K3 b - - 0 1', 56, 60)).toBe('a pin: the queen on e4 can’t leave the line, because the king is behind it');
  expect(text('r5k1/8/8/8/4N3/8/8/4K3 b - - 0 1', 56, 60)).toBe('a pin: the knight on e4 can’t move, because the king is behind it');
});

test('the import window: Escape closes it, and Tab stays inside', async ({ page }) => {
  await asGuest(page);
  await app(page);
  await page.locator('#open-explorer').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Open Explorer' })).toBeVisible();
  await expect(page.locator('#ex-text')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#ex-cancel')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#ex-text')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#ex-dialog')).toBeHidden();
  await expect(page.locator('#open-explorer')).toBeFocused();
});

test('choice boxes on the board pages have a name, and locked ladder steps are not faded', async ({ page }) => {
  await asGuest(page);
  for (const url of ['/board', '/analysis', '/endgames/tablebase', '/play']) {
    await page.goto(url);
    const unnamed = await page.evaluate(() => [...document.querySelectorAll('select')].filter(e => !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map(e => e.id || e.outerHTML.slice(0, 80)));
    expect(unnamed, url).toEqual([]);
  }
  await page.goto('/ladder');
  await expect(page.locator('.rung.locked').first()).toHaveCSS('opacity', '1');
});
