// The engines must start and answer a move, also in browsers where the page can't use threads.
import { test, expect, tap, drag, asGuest } from './helpers.mjs';

const moves = page => page.evaluate(() => window.__chessApp.state.moves.length);

async function antichess(page) {
  await page.goto('/board');
  await page.locator('#variant').selectOption('antichess');
  await page.locator('#color').selectOption('white');
  await page.locator('#new-game').click();
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.variant)).toBe('antichess');
  await tap(page, 'g1', 'h3');
  await expect.poll(() => moves(page), { timeout: 45_000 }).toBe(2);
}

test('Stockfish answers your move in a normal game', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?strength=e1000');
  await expect.poll(() => page.evaluate(() => window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
  // The colour is random here: as Black, the bot moves first.
  if (await page.evaluate(() => window.__chessApp.state.player) === 'white') await drag(page, 'e2', 'e4');
  else { await expect.poll(() => moves(page), { timeout: 30_000 }).toBe(1); await drag(page, 'a7', 'a6'); }
  const mine = await moves(page);
  await expect.poll(() => moves(page), { timeout: 30_000 }).toBeGreaterThan(mine);
});

test('antichess: the variant engine answers', async ({ page }) => {
  await asGuest(page);
  await antichess(page);
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  expect(await page.evaluate(() => window.__chessApp.engineName)).toContain('Fairy');
});

test.describe('page without threads', () => {
  test.use({ expectedProblems: [/not cross-origin isolated/] });
  test('antichess: the stand-in engine answers', async ({ page }) => {
    await asGuest(page);
    await page.route(url => url.pathname === '/board', async route => {
      const response = await route.fetch(), headers = response.headers();
      delete headers['cross-origin-opener-policy']; delete headers['cross-origin-embedder-policy'];
      await route.fulfill({ response, headers });
    });
    await antichess(page);
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  });
});

test('the analysis board shows Stockfish’s lines', async ({ page }) => {
  await asGuest(page);
  await page.goto('/analysis');
  await expect(page.locator('#lines')).toContainText(/\d/, { timeout: 30_000 });
});
