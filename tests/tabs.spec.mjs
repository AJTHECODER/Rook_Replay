// The bot board in two tabs: neither loses its unfinished game to the other.
import { test, expect, newAccount, square, tap } from './helpers.mjs';

const KEY = 'chess960-vs-stockfish-v1';
const moves = p => p.evaluate(() => window.__chessApp.state.moves.join(' '));
const kept = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)).moves.join(' '), KEY);
// A game against an easy bot with your first move made and answered.
async function start(p, from, to) {
  await p.goto('/board?story=1&color=white');
  await expect(square(p, 'e1')).toBeVisible();
  await p.evaluate(() => { const a = window.__chessApp; a.startGame('standard', 518, 'white', { mode: 'engine' }); });
  await tap(p, from, to);
  await expect.poll(async () => (await moves(p)).split(' ').length, { timeout: 30_000 }).toBe(2);
  return moves(p);
}

test('two games in two tabs: each tab keeps its own, and a closed one can be gone on with', async ({ page }) => {
  await newAccount(page);
  const one = await start(page, 'e2', 'e4');
  const tab = await page.context().newPage(), two = await start(tab, 'a2', 'a3');
  // The second tab played last, but the first one opens its own game again.
  expect(await kept(page)).toBe(two);
  await page.reload();
  await expect.poll(() => moves(page)).toBe(one);
  await page.close();
  await tab.reload();
  await expect.poll(() => moves(tab)).toBe(two);
  await expect(tab.locator('#other-game')).toBeVisible();
  await tab.locator('#other-go').click();
  await expect.poll(() => moves(tab).catch(() => '')).toBe(one);
  // And back again, with nothing lost.
  await expect(tab.locator('#other-game')).toBeVisible();
  await tab.locator('#other-go').click();
  await expect.poll(() => moves(tab).catch(() => '')).toBe(two);
  await tab.locator('#other-no').click();
  await expect(tab.locator('#other-game')).toBeHidden();
  await tab.reload();
  await expect.poll(() => moves(tab)).toBe(two);
  await expect(tab.locator('#other-game')).toBeHidden();
});

test('the same game in two tabs stays the same in both', async ({ page }) => {
  await newAccount(page);
  const one = await start(page, 'e2', 'e4');
  const tab = await page.context().newPage();
  await tab.goto('/board');
  await expect.poll(() => moves(tab)).toBe(one);
  await tap(tab, 'g1', 'f3');
  await expect.poll(async () => (await moves(tab)).split(' ').length, { timeout: 30_000 }).toBe(4);
  const both = await moves(tab);
  await expect.poll(() => moves(page)).toBe(both);
  await expect(page.locator('#other-game')).toBeHidden();
  await page.evaluate(() => { window.confirm = () => true; });
  await page.locator('#resign').click();
  await expect(tab.locator('#status')).toContainText('Resignation');
  expect((await (await page.request.get('/api/games')).json()).games).toHaveLength(1);
});

test('a new game in one tab leaves nothing to go on with', async ({ page }) => {
  await newAccount(page);
  await start(page, 'e2', 'e4');
  await start(page, 'd2', 'd4');
  await page.reload();
  await expect(square(page, 'e1')).toBeVisible();
  await expect(page.locator('#other-game')).toBeHidden();
});

test('a legend, or a position from the analysis board, leaves the bot game that was going on to go back to', async ({ page }) => {
  await newAccount(page);
  const one = await start(page, 'e2', 'e4');
  // As Black, so that the bot has made a move that you haven't answered.
  await page.addInitScript(() => { Math.random = () => 0.9; });
  await page.goto('/board?legend=tal&level=600');
  await page.waitForFunction(() => window.__chessApp && window.__chessApp.state.legend === 'tal' && window.__chessApp.state.moves.length === 1);
  await expect(page.locator('#other-game')).toBeVisible();
  await page.reload();
  await expect(page.locator('#other-game')).toBeVisible();
  await page.locator('#other-go').click();
  await expect.poll(() => moves(page).catch(() => '')).toBe(one);
  await page.goto('/analysis');
  await expect(async () => { // the page may still be filling in its own position
    await page.locator('#fen').fill('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
    await page.locator('#fen-load').click();
    expect(await page.evaluate(() => window.__an.A.start)).toMatch(/^4k3/);
  }).toPass();
  await page.locator('#play-here').click();
  await page.waitForFunction(() => window.__chessApp && window.__chessApp.state.startFen.startsWith('4k3'));
  await expect(page.locator('#other-game')).toBeVisible();
  // Forgotten, it doesn't come back; and a board without a move of yours is nothing to go back to.
  await page.locator('#other-no').click();
  await expect(page.locator('#other-game')).toBeHidden();
  await page.goto('/board?legend=morphy&level=600');
  await page.waitForFunction(() => window.__chessApp && window.__chessApp.state.legend === 'morphy');
  await expect(page.locator('#other-game')).toBeHidden();
});
