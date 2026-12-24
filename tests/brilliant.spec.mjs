// Clicking the number of brilliant moves lists the games they were played in, and a game opens at the move.
import { test, expect, newAccount, post } from './helpers.mjs';

// The smothered mate: 1.Qg8+ gives up the queen, 1...Rxg8 2.Nf7 is mate. Nothing else wins as fast, so a slow computer finds the same.
const GAME = { start_fen: 'r6k/6pp/7N/8/2Q5/8/1q4PP/6K1 w - - 0 1', moves: ['c4g8', 'a8g8', 'h6f7'], player_color: 'white' };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const save = (page, change = {}) => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'black', preset: 'e400', result: 'win', termination: 'Checkmate', ...change });
const count = (page, id, brilliant) => post(page, '/api/reviewed', { id, brilliant, great: 0 });
const list = page => page.getByRole('dialog', { name: 'Your brilliant moves' });

test('the number of brilliant moves opens the list of games, on Stats and Profile', async ({ page, friend }) => {
  const me = await newAccount(page);
  await page.goto('/stats');
  await page.locator('#rt-tiles [data-brilliant]').click();
  await expect(list(page)).toContainText('None yet');
  const plain = await save(page), one = await save(page), two = await save(page, { preset: 'max' });
  await count(page, plain.id, 0); await count(page, one.id, 1); await count(page, two.id, 2);
  await page.request.put(`/api/games/${one.id}/name`, { data: { name: 'Queen <i>gone</i>' } });
  await page.goto('/stats');
  await expect(page.locator('#rt-tiles [data-brilliant] b')).toContainText('3');
  await page.locator('#rt-tiles [data-brilliant]').click();
  const rows = list(page).getByRole('link');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Won against Stockfish Max');
  await expect(rows.nth(0).locator('.bg-n')).toContainText('2');
  await expect(rows.nth(1)).toContainText('Queen <i>gone</i>');
  await expect(rows.nth(1)).toHaveAttribute('href', `/board?review=${one.id}&show=brilliant`);
  await list(page).getByRole('button', { name: 'Close' }).click();
  await expect(list(page)).toHaveCount(0);
  await page.goto('/profile');
  for (const place of ['#pf-tiles', '#pf-moves']) {
    await page.locator(place + ' [data-brilliant]').click();
    await expect(list(page).getByRole('link')).toHaveCount(2);
    await page.keyboard.press('Escape');
  }
  // Other players see the number, not the games.
  await newAccount(friend);
  await friend.goto('/profile?u=' + me);
  await expect(friend.locator('#pf-tiles')).toContainText('Brilliant moves');
  await expect(friend.locator('[data-brilliant]')).toHaveCount(0);
  expect((await (await friend.request.get('/api/brilliant-games')).json()).games).toEqual([]);
});

test('a game from the list opens at the brilliant move', async ({ page }) => {
  await newAccount(page);
  const g = await save(page, GAME);
  await count(page, g.id, 1);
  await page.goto('/stats');
  await page.locator('#rt-tiles [data-brilliant]').click();
  await list(page).getByRole('link').click();
  await expect(page.locator('#rv-note')).toContainText('Brilliant', { timeout: 45_000 });
  await expect(page.locator('#rv-note')).toContainText('Qg8+');
});

test('a second review that finds nothing brilliant leaves the game on the list', async ({ page }) => {
  await newAccount(page);
  const g = await save(page);
  await count(page, g.id, 1);
  await page.goto(`/board?review=${g.id}&show=brilliant`);
  await expect(page.locator('#flash')).toContainText('did not call a move brilliant', { timeout: 45_000 });
  expect((await (await page.request.get('/api/brilliant-games')).json()).games.map(x => x.id)).toEqual([g.id]);
});
