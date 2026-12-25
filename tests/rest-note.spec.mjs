// After three quick losses in a row: one kind card next to the board, once in a sitting, never during a game, and off for good when asked.
import { test, expect, newAccount, asGuest, post, tap } from './helpers.mjs';
import { LANGUAGES } from '../src/i18n/phrases.mjs';
import { phrases } from '../tools/languages.mjs';

const card = page => page.locator('.rest-card');
const LOST = ['f2f3', 'e7e5', 'g2g4', 'd8h4'], WON = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'];
// Plays a whole game as White in one go, so the bot has no time to move.
const game = (page, moves, opts = {}) => page.evaluate(([moves, opts]) => {
  const A = window.__chessApp;
  A.settings.autoReview = !!opts.review;
  A.startGame('standard', 518, 'white', { tc: 'none', mode: 'engine', odds: 'none', ...opts });
  for (const m of moves) A.applyMove(m);
}, [moves, opts]);
const lose = async (page, n, opts) => { for (let i = 0; i < n; i++) await game(page, LOST, opts); };
const open = async page => { await page.goto('/board'); await expect(page.locator('#status')).toHaveText(/^(Your move|You win|Stockfish wins)/); };
// Moves everything that is remembered into the past.
const wait = (page, minutes) => page.evaluate(ms => {
  const s = JSON.parse(localStorage.getItem('cb-rest')); s.last -= ms; for (const x of s.lost) x.t -= ms;
  localStorage.setItem('cb-rest', JSON.stringify(s));
}, minutes * 60e3);

test('it shows after the third loss in a row, goes with the next game, and comes once in a sitting', async ({ page }) => {
  await asGuest(page);
  await open(page);
  await lose(page, 2);
  await expect(card(page)).toHaveCount(0);
  await lose(page, 1);
  await expect(card(page)).toContainText('Time for a little break?');
  await expect(card(page)).toBeInViewport({ ratio: 1 }); // seen without scrolling
  await expect(card(page)).not.toContainText(/los[ets]|lost|bad/i);
  await expect(page.getByRole('link', { name: 'Try a puzzle' })).toHaveAttribute('href', '/puzzles');
  await page.locator('#new-game').click(); // the next game starts as always
  await expect(card(page)).toHaveCount(0);
  await lose(page, 4);
  await expect(page.locator('#status')).toContainText('Stockfish wins');
  await expect(card(page)).toHaveCount(0);
  await wait(page, 180); // the same evening, a new sitting
  await lose(page, 3);
  await expect(card(page)).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(card(page)).toHaveCount(0);
});

test('a win starts the count again, and slow, given-up or practice games don’t add to it', async ({ page }) => {
  await asGuest(page);
  await open(page);
  await lose(page, 2);
  await game(page, WON);
  await lose(page, 2);
  await expect(card(page)).toHaveCount(0);
  page.on('dialog', d => d.accept());
  await game(page, ['e2e4']); // given up after one move
  await page.locator('#resign').click();
  await expect(page.locator('#status')).toContainText('Resignation');
  await expect(card(page)).toHaveCount(0);
  await game(page, ['g2g4', 'd8h4'], { fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2' }); // a position of one's own
  await game(page, LOST, { mode: 'human' }); // two players
  await expect(card(page)).toHaveCount(0);
  await wait(page, 61); // more than an hour since those two
  await lose(page, 1);
  await expect(page.locator('#status')).toContainText('Stockfish wins');
  await expect(card(page)).toHaveCount(0);
});

test('taking the last move back hides it, and the same game doesn’t count twice', async ({ page }) => {
  await asGuest(page);
  await open(page);
  await lose(page, 3);
  await expect(card(page)).toBeVisible();
  await page.locator('#undo').click();
  await expect(card(page)).toHaveCount(0);
  // Play on from there and resign: still the same lost game, not a fourth one, and the card doesn't come again.
  page.on('dialog', d => d.accept());
  const lost = () => page.evaluate(() => JSON.parse(localStorage.getItem('cb-rest')).lost.length);
  await page.evaluate(() => { const A = window.__chessApp; for (const m of ['e2e4', 'd8g5', 'd2d3', 'g5c1', 'd1c1']) A.applyMove(m); });
  await page.locator('#resign').click();
  await expect(page.locator('#status')).toContainText('Resignation');
  expect(await lost()).toBe(3);
  await expect(card(page)).toHaveCount(0);
  await game(page, WON);
  expect(await lost()).toBe(0);
});

test('it stays when the review opens by itself', async ({ page }) => {
  await newAccount(page);
  await open(page);
  await lose(page, 3, { review: true });
  await expect(page.locator('#review-wrap')).toBeVisible();
  await expect(card(page)).toBeVisible();
});

test('one tap switches it off for good, and Settings brings it back', async ({ page }) => {
  await newAccount(page);
  await open(page);
  await lose(page, 3);
  await page.getByRole('button', { name: 'Don’t suggest breaks' }).click();
  await expect(card(page)).toContainText('no more break suggestions');
  await wait(page, 180);
  await lose(page, 3);
  await expect(page.locator('#status')).toContainText('Stockfish wins');
  await expect(card(page)).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  await page.goto('/settings');
  const box = page.getByLabel('Suggest a break on this device');
  await expect(box).not.toBeChecked();
  await box.check();
  await page.waitForLoadState('networkidle');
  await open(page);
  await wait(page, 180);
  await lose(page, 3);
  await expect(card(page)).toBeVisible();
});

for (const lang of Object.keys(LANGUAGES)) test(`the card is in ${lang} on the bot board`, async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?lang=' + lang);
  await expect(page.locator('#status')).toHaveText(phrases.find(p => p.en === 'Your move')[lang]);
  await lose(page, 3);
  const say = en => phrases.find(p => p.en === en)[lang];
  await expect(card(page)).toContainText(say('Time for a little break?'));
  await expect(card(page)).toContainText(say('Tough games happen to everyone, champions too. A short break or a quick puzzle can feel good, and the board will still be here.'));
  await card(page).getByRole('button', { name: say('Don’t suggest breaks') }).click();
  await expect(card(page)).toContainText(say('OK, no more break suggestions on this device.'));
});

test('friend games count together with bot games, for the player who lost and only when seen ending', async ({ page, friend }) => {
  await newAccount(page);
  await open(page);
  await lose(page, 2);
  await page.waitForLoadState('networkidle');
  const { id } = await post(page, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  await page.goto('/play/' + id);
  await friend.goto('/play/' + id);
  await friend.locator('#b-join').click();
  for (const [who, from, to] of [[page, 'f2', 'f3'], [friend, 'e7', 'e5'], [page, 'g2', 'g4'], [friend, 'd8', 'h4']]) {
    await expect(who.locator('#status-text')).toHaveText('Your move');
    await expect(card(who)).toHaveCount(0);
    await tap(who, from, to);
  }
  await expect(page.locator('#over-text')).toContainText('You lost');
  await expect(card(page)).toBeVisible();
  await expect(page.locator('#b-rematch')).toBeEnabled();
  await expect(friend.locator('#over-text')).toContainText('You won');
  await expect(card(friend)).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('cb-rest', JSON.stringify({ last: Date.now(), lost: [1, 2].map(i => ({ id: 'x' + i, t: Date.now() })), shown: false })));
  await page.reload(); // an old game that is looked at again is not another loss
  await expect(page.locator('#over-text')).toContainText('You lost');
  await expect(card(page)).toHaveCount(0);
});
