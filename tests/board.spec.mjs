// The bot board: its clock, saving a game once, the keyboard, and other small things that went wrong once.
import { test, expect, newAccount, asGuest, square, tap, pieceOn } from './helpers.mjs';

const KEY = 'chess960-vs-stockfish-v1';
const QUEEN = '7k/Q7/7K/8/8/8/8/8 w - - 0 1'; // Qf7 is stalemate, Qg7 and Qa8 are checkmate
const results = async page => (await (await page.request.get('/api/games')).json()).games.map(g => g.result);
const saved = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
// Opens the board on a changed copy of the game it keeps in the browser.
async function board(page, url, change, settings = {}) {
  await page.goto(url);
  await expect(square(page, 'e1')).toBeVisible();
  await page.evaluate(([k, change, settings]) => {
    const s = JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(k)), change)), o = 'rook-replay-settings';
    localStorage.setItem(o, JSON.stringify({ ...JSON.parse(localStorage.getItem(o) || '{}'), ...settings }));
    addEventListener('pagehide', () => localStorage.setItem(k, s));
  }, [KEY, change, settings]);
  await page.reload();
  await expect(square(page, 'e1')).toBeVisible();
}
const queenEnding = async (page, url = '/board?strength=e800', settings = { autoReview: false }) => {
  await board(page, url, { startFen: QUEEN, moves: [], player: 'white', saved: false, savedId: null }, settings);
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
};
// Leaving Bughouse while its engine is still loading counts as an error in Safari.
const bughouseReady = page => expect(page.locator('#b-status')).not.toContainText('Loading');
// The keys sent with the finished games.
const watchKeys = page => { const keys = []; page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/api/games')) keys.push(r.postDataJSON().key); }); return keys; };

test('the running clock can be read in the Day and the Night look', async ({ page }) => {
  await newAccount(page);
  for (const url of ['/board', '/bughouse']) for (const look of ['light', 'dark']) {
    await page.goto(url);
    if (url === '/bughouse') await bughouseReady(page);
    const contrast = await page.evaluate(look => {
      document.documentElement.setAttribute('data-theme', look);
      const el = document.querySelector('.clock'); el.hidden = false; el.className = 'clock run';
      const light = c => { const [r, g, b] = c.match(/[\d.]+/g).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const s = getComputedStyle(el), [a, b] = [light(s.color), light(s.backgroundColor)].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    }, look);
    expect(contrast, url + ' ' + look).toBeGreaterThan(4.5);
  }
});

test('the bot does not lose on time while the page is closed, but you do', async ({ page }) => {
  await newAccount(page);
  const long = Date.now() - 10 * 60_000, clock = { white: 60_000, black: 60_000, started: true, lastTs: long };
  const url = '/board?strength=e800';
  await page.route('**/engine/**', r => r.abort()); // the bot stays thinking
  await board(page, url, { moves: ['e2e4'], player: 'white', tc: '1+0', clock });
  await page.waitForTimeout(600);
  await expect(page.locator('#clock-top')).toHaveText(/^0:5\d|1:00$/);
  await expect(page.locator('#status')).not.toContainText('Time out');
  await board(page, url, { moves: ['e2e4', 'e7e5'], player: 'white', tc: '1+0', clock });
  await expect(page.locator('#status')).toContainText('Stockfish wins — Time out');
});

test('the bot’s clock waits while the page is asleep', async ({ page }) => {
  await page.clock.install();
  await newAccount(page);
  await page.route('**/engine/**', r => r.abort());
  await page.goto('/board?strength=e800');
  await page.locator('#color').selectOption('white');
  await page.locator('#tc').selectOption('1+0');
  await page.locator('#new-game').click();
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#clock-top')).toHaveClass(/run/);
  await page.clock.fastForward('10:00'); // the timers fire once, as after a phone wakes up
  await page.clock.runFor(1000);
  await expect(page.locator('#clock-top')).toHaveText(/^0:5\d|1:00$/);
});

test('a try again sends the same key, and a new ending another one', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page);
  const keys = watchKeys(page);
  let lost = true;
  await page.route('**/api/games', (r, q) => q.method() === 'POST' && lost ? r.abort() : r.fallback());
  await tap(page, 'a7', 'f7');
  await expect(page.locator('#save-again')).toBeVisible();
  lost = false;
  await page.locator('#save-again').click();
  await expect.poll(() => results(page)).toEqual(['draw']);
  expect(keys[0]).toMatch(/^[0-9a-f]{32}$/);
  expect(keys[1]).toBe(keys[0]);
  await page.locator('#undo').click();
  await tap(page, 'a7', 'a8');
  await expect.poll(() => results(page)).toEqual(['win', 'draw']);
  expect(keys[2]).toMatch(/^[0-9a-f]{32}$/);
  expect(keys[2]).not.toBe(keys[0]);
});

test('win, take back, draw, take back, win: the game is saved once', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page);
  const keys = watchKeys(page);
  await tap(page, 'a7', 'a8');
  await expect.poll(() => results(page)).toEqual(['win']);
  await page.locator('#undo').click();
  await tap(page, 'a7', 'f7');
  await expect(page.locator('#status')).toContainText('Stalemate');
  await page.locator('#undo').click();
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#status')).toContainText('You win');
  await page.waitForTimeout(800);
  expect(await results(page)).toEqual(['win']);
  expect(keys.length).toBe(1);
});

test('a win that could not be saved and is taken back: no broken button, and the next win is saved', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page);
  const keys = watchKeys(page);
  let off = true;
  await page.route('**/api/games', (r, q) => q.method() === 'POST' && off ? r.abort() : r.fallback());
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#save-again')).toBeVisible();
  await page.locator('#undo').click();
  await expect(page.locator('#flash')).toBeHidden();
  await page.evaluate(() => document.getElementById('save-again').click()); // a tap at the same moment
  off = false;
  await tap(page, 'a7', 'g7');
  await expect.poll(() => results(page)).toEqual(['win']);
  expect(new Set(keys).size).toBe(1); // the first try may have arrived after all
});

test('taking back just after a win does not open the review', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page, '/board?strength=e800', { autoReview: true });
  await tap(page, 'a7', 'a8');
  await expect.poll(() => results(page)).toEqual(['win']);
  await page.locator('#undo').click();
  await page.waitForTimeout(2200);
  await expect(page.locator('#rv-nav')).toBeHidden();
  await expect(page.locator('#status')).toHaveText('Your move');
});

test('blindfold training: a win after taking back a draw counts', async ({ page }) => {
  await newAccount(page);
  await queenEnding(page, '/board?bf=1');
  const levels = async () => (await (await page.request.get('/api/blindfold')).json()).levels[1];
  await tap(page, 'a7', 'f7');
  await expect.poll(levels).toEqual({ wins: 0, draws: 1, losses: 0 });
  await page.locator('#undo').click();
  await tap(page, 'a7', 'a8');
  await expect.poll(levels).toEqual({ wins: 1, draws: 1, losses: 0 });
});

test('three-check: the same position with fewer checks left is not a repetition', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await page.locator('#mode').selectOption('human');
  await page.locator('#variant').selectOption('threecheck');
  await page.locator('#new-game').click();
  for (const m of ['e2e4', 'f7f6', 'a2a3', 'e8f7', 'd1h5', 'f7e6', 'h5d1', 'e6f7', 'd1h5', 'f7e6', 'h5d1', 'e6f7']) await tap(page, m.slice(0, 2), m.slice(2));
  await expect(page.locator('#moves')).toContainText('6.');
  await expect(page.locator('#status')).toHaveText('White to move');
});

test('the hint is gone after resigning', async ({ page }) => {
  await newAccount(page);
  await board(page, '/board?strength=e800', { moves: ['e2e4', 'e7e5'], player: 'white' }, { autoReview: false });
  page.on('dialog', d => d.accept());
  await expect(page.locator('#hint')).toBeEnabled();
  await page.locator('#hint').click();
  await expect(page.locator('#coach')).toContainText('Show move');
  await page.locator('#resign').click();
  await expect(page.locator('#status')).toContainText('Resignation');
  await expect(page.locator('#coach')).toBeHidden();
  await expect(page.locator('#hint')).toHaveText('Hint');
});

test('the words on the buttons are not replaced each time the board is drawn', async ({ page }) => {
  await asGuest(page);
  for (const lang of ['en', 'hi']) {
    await page.goto('/board?lang=' + lang);
    await page.locator('#mode').selectOption('human');
    await page.locator('#new-game').click();
    await page.evaluate(() => { window.words = ['coach-btn', 'blind-btn', 'hint'].map(id => document.getElementById(id).firstChild); });
    await tap(page, 'e2', 'e4');
    await expect(page.locator('#moves')).toContainText('e4');
    expect(await page.evaluate(() => window.words.every(w => w && w.isConnected)), lang).toBe(true);
  }
});

test('a visitor who beats the school bot is told how to keep it', async ({ page }) => {
  await asGuest(page);
  await board(page, '/board?school=1', { startFen: QUEEN, moves: [], player: 'white', saved: false });
  await tap(page, 'a7', 'a8');
  await expect(page.locator('#ladder-note')).toContainText('Make a free account to save your wins');
});

test('a PGN with chess symbols and no date is read right, on the board and in the GIF maker', async ({ page }) => {
  await newAccount(page);
  const pgn = '[White "♘ Anna"]\n[Black "Ben"]\n\n1. e4 e5 2. ♘f3 {♘ is a knight} ♞c6 3. ♗\uFE0Ec4 ♟a6 4. O-O';
  await page.goto('/board?explorer=1');
  await page.locator('#ex-text').fill(pgn);
  await page.locator('#ex-open').click();
  await expect(page.locator('#pos-label')).toContainText('♘ Anna – Ben');
  await expect(page.locator('#moves')).toHaveText('1.e4e52.Nf3Nc63.Bc4a64.O-O');
  await page.goto('/gif');
  await page.locator('#pgn').fill(pgn);
  await expect(page.locator('#info')).toHaveText('♘ Anna vs Ben · 4 moves');
});

test('a game can be played with the keyboard', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await page.locator('#color').selectOption('white');
  await page.locator('#new-game').click();
  const at = name => page.locator('#board').getByRole('button', { name, exact: true });
  await expect(page.locator('#board').getByRole('button')).toHaveCount(64);
  await page.locator('#board [tabindex="0"]').focus();
  await expect(at('e1 white king')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(at('e2 white pawn · picked up')).toBeFocused();
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  await expect(at('e4 · can move here')).toBeFocused();
  await page.keyboard.press(' ');
  await expect(at('e4 white pawn')).toBeFocused();
  expect(await pieceOn(page, 'e4')).toContain('P');
  await expect(page.locator('#board [role=status]')).toHaveText(/ played (pawn|knight) .*to [a-h][1-8]$/, { timeout: 30_000 });
  await expect(at('e4 white pawn')).toBeFocused(); // still there after the bot's move
  // As Black the board is turned, and so are the arrows.
  await page.locator('#color').selectOption('black');
  await page.locator('#new-game').click();
  await expect(page.locator('#board')).toHaveClass(/flipped/);
  await expect(page.locator('#board').getByRole('button').first()).toHaveAttribute('aria-label', /^h1 white rook/);
  await expect(page.locator('#board').getByRole('button').last()).toHaveAttribute('aria-label', /^a8 black rook/);
});

test('choosing a piece for a pawn with the keyboard, and hidden pieces are not named', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?side=white&fen=' + encodeURIComponent('8/4P3/8/8/8/k7/8/4K3 w - - 0 1'));
  const first = page.locator('#board').getByRole('button', { name: 'e7 white pawn' });
  await page.locator('#board [tabindex="0"]').focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
  await expect(first).toBeFocused();
  await page.keyboard.press('Enter'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
  await expect(page.locator('.promo-btn[aria-label="queen"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#board').getByRole('button', { name: 'e8 white queen' })).toBeFocused();
  await page.locator('#blind-btn').click();
  await expect(page.locator('#board [role=button][aria-label*="white"]')).toHaveCount(0);
});

test.describe('Bughouse', () => {
test.use({ expectedProblems: [/Variant engine: Load failed/] }); // the page opens itself again for the next player, while the engine is loading
test('a Bughouse game finished without internet is saved later, for the player who played it', async ({ page }) => {
  await newAccount(page);
  await page.goto('/bughouse');
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
  await page.locator('#b-color').selectOption('white');
  await page.locator('#b-new').click();
  for (const sq of ['e2', 'e4']) await page.locator(`#board-a .sq[data-sq="${sq}"]`).click();
  const keys = watchKeys(page);
  let off = true;
  await page.context().route('**/api/games', (r, q) => q.method() === 'POST' && off ? r.abort() : r.fallback());
  page.on('dialog', d => d.accept());
  await page.locator('#b-resign').click();
  await expect(page.locator('#b-save')).toContainText('Your game is not saved yet');
  await page.locator('#b-save-again').click();
  await expect(page.locator('#b-save-again')).toBeVisible();
  await bughouseReady(page);
  off = false;
  await newAccount(page); // someone else on the same computer
  await page.goto('/bughouse');
  await bughouseReady(page);
  await page.waitForTimeout(1500);
  expect(await results(page)).toEqual([]);
  const mine = await page.evaluate(() => JSON.parse(localStorage.getItem('cb-bughouse-unsaved')));
  expect(mine.length).toBe(1);
  // Back to the first player: the same as if they had logged in again.
  const id = (await (await page.request.get('/api/me')).json()).user.id;
  await page.evaluate(([l, id]) => localStorage.setItem('cb-bughouse-unsaved', JSON.stringify(l.map(g => ({ ...g, who: String(id) })))), [mine, id]);
  await page.reload();
  await expect.poll(() => results(page)).toEqual(['loss']);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cb-bughouse-unsaved'))).toBe(null);
  await bughouseReady(page);
  expect(keys.length).toBe(3);
  expect(new Set(keys).size).toBe(1);
});
});
