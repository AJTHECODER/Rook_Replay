// "Explain this move" in game review: the answers, and that they show under a move without asking any other server.
import { devices } from '@playwright/test';
import { test, expect, newAccount } from './helpers.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
async function review(page, moves, { startFen = START, player = 'white', at = moves.length, pro = true, extra = {} } = {}) {
  await newAccount(page, { free: !pro });
  await page.goto('/board');
  await expect.poll(() => page.evaluate(() => window.__chessApp && window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
  await page.evaluate(g => { window.__chessApp.startReview(g); }, { variant: 'standard', startFen, moves, player, tc: 'none', notes: [], ...extra });
  await expect(page.locator('#rv-summary')).toBeVisible({ timeout: 45_000 });
  await page.evaluate(i => window.__chessApp.reviewGo(i), at);
}
const box = page => page.locator('#rv-explain');
const ask = (page, words) => box(page).getByRole('button', { name: words }).click();
const answer = page => box(page).locator('.xp-out');

// 1.e4 e5 2.Qh5 Nc6 3.Qxe5+ gives the queen for a pawn.
const QUEEN = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'h5e5', 'c6e5'];

test('a lost queen: why, what was better, and what to look for next time', async ({ page }) => {
  await review(page, QUEEN, { at: 5 });
  await expect(box(page).getByRole('button')).toHaveText(['Why was my move bad?', 'What should I have played?', 'What was the threat?', 'How do I spot it next time?']);
  await ask(page, 'Why was my move bad?');
  await expect(answer(page)).toContainText('The queen went to e5, where the knight on c6 can take it. Nothing is guarding it.');
  await expect(answer(page)).toContainText('Qxe5+ Your queen takes your opponent’s pawn with check.');
  await box(page).getByRole('button', { name: 'Next move' }).click();
  await expect(answer(page)).toContainText('Nxe5 Your opponent’s knight takes your queen.');
  await expect(box(page).locator('[data-at="e5"] .pc')).toHaveCount(1);
  await expect(box(page).locator('[data-at="c6"] .pc')).toHaveCount(0);
  await ask(page, 'What should I have played?');
  await expect(answer(page)).not.toContainText('Nxe5 Your opponent');
  await ask(page, 'How do I spot it next time?');
  await expect(answer(page)).toContainText('look at the square it is going to');
  await expect(answer(page).getByRole('link')).toHaveAttribute('href', '/puzzles?mode=themes&theme=hangingPiece');
  // Asking the same thing again closes it, and another move has its own questions.
  await ask(page, 'How do I spot it next time?');
  await expect(answer(page)).toBeHidden();
  await page.evaluate(() => window.__chessApp.reviewGo(6));
  await expect(box(page).getByRole('button', { name: 'Why was this move good?' })).toBeVisible();
  await page.evaluate(() => window.__chessApp.reviewGo(0));
  await expect(box(page)).toBeHidden();
});

test('the threat is worked out by Stockfish on the page, and nothing is sent anywhere', async ({ page }) => {
  // Scholar's mate: 3...Nf6 overlooks Qxf7#.
  await review(page, ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'], { player: 'black', at: 6 });
  const sent = [];
  page.on('request', r => { if (/^http/.test(r.url())) sent.push(r.url()); });
  await ask(page, 'What was the threat?');
  await expect(answer(page)).toContainText('Your opponent was threatening checkmate with Qxf7#. Nf6 didn’t stop it.');
  await expect(answer(page)).toContainText('Your opponent gives checkmate.');
  await ask(page, 'Why was my move bad?');
  await expect(answer(page)).toContainText('It allows Qxf7#, which is checkmate.');
  expect(sent.filter(u => !/\/(pieces|data|icons)\//.test(u))).toEqual([]);
});

test('somebody else’s game says White and Black', async ({ page }) => {
  await review(page, QUEEN, { at: 5, extra: { names: { white: 'Ann', black: 'Bob' } } });
  await expect(box(page).getByRole('button')).toHaveText(['Why was this move bad?', 'What was better?', 'What does it threaten?']);
  await ask(page, 'Why was this move bad?');
  await box(page).getByRole('button', { name: 'Next move' }).click();
  await expect(answer(page)).toContainText('Black’s knight takes White’s queen.');
});

// White has let 1...Nc2+ fork the king and the rook.
const FORK = { startFen: 'r3k3/ppp2ppp/8/8/1n6/8/PPP2PPP/R3K3 w - - 0 1', moves: ['h2h3', 'b4c2'], at: 1 };
for (const pro of [true, false]) test(`the tactic is named only for Pro (${pro ? 'Pro' : 'Free'})`, async ({ page }) => {
  await review(page, FORK.moves, { ...FORK, pro });
  await ask(page, 'Why was my move bad?');
  await expect(answer(page)).toContainText('Nxc2+');
  if (pro) await expect(answer(page)).toContainText('knight fork');
  else { await expect(answer(page)).not.toContainText('fork'); await expect(answer(page).getByRole('link', { name: 'Pro' })).toBeVisible(); }
});

test('chess variants have no questions', async ({ page }) => {
  await review(page, ['e2e4', 'e7e5'], { extra: { variant: 'kingofthehill' } });
  await expect(page.locator('#rv-note')).toContainText('e5');
  await expect(box(page)).toBeHidden();
});

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 15'];
  test.use({ viewport, userAgent, deviceScaleFactor });
  test('the questions and the small board fit', async ({ page }) => {
    await review(page, QUEEN, { at: 5 });
    await ask(page, 'Why was my move bad?');
    await expect(box(page).locator('.xp-board')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
});
