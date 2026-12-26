// Stats and Profile: every kind of move is free but Brilliant and Speculative, and the ratings for normal chess, Chess960
// and Atomic are free. The others are Pro, and the server doesn't send them. Speculative lists its games, like Brilliant.
import { test, expect, newAccount, post } from './helpers.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const save = (page, variant = 'standard', change = {}) => post(page, '/api/games', { variant, start_fen: variant === 'threecheck' ? START.replace(' 0 1', ' 3+3 0 1') : START, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'black', preset: 'e400', result: 'win', termination: 'Checkmate', extra: JSON.stringify({ clock: 1, [variant === 'standard' ? 'rated' : 'vrated']: true }), ...change });
const count = (page, id, counts) => post(page, '/api/reviewed', { id, brilliant: counts.brilliant || 0, great: 0, counts });
const cell = (page, box, name) => page.locator(box + ' .mv-cell', { hasText: name });

test('a free player sees their moves and four ratings, and Pro in place of the rest', async ({ page, friend }) => {
  const me = await newAccount(page, { free: true });
  const a = await save(page, 'atomic'), b = await save(page, 'threecheck');
  expect(a.variantRating).toMatchObject({ variant: 'atomic', before: 1000 });
  expect(b.variantRating).toEqual({ variant: 'threecheck', locked: true });
  const g = await save(page);
  const done = await count(page, g.id, { brilliant: 1, speculative: 1 });
  expect(done.totals).toMatchObject({ brilliant: null, locked: true });
  const look = async (box, table) => {
    await expect(cell(page, box, 'Best')).toContainText('0');
    for (const name of ['Brilliant', 'Speculative']) {
      await expect(cell(page, box, name)).toContainText('Pro');
      await expect(cell(page, box, name)).toHaveAttribute('href', '/pro');
    }
    await expect(page.locator('[data-brilliant]')).toHaveCount(0);
    await expect(page.locator(table + ' tr', { hasText: 'Atomic' })).toContainText(/\d{3,4}\?/);
    await expect(page.locator(table + ' tr', { hasText: 'Three-check' })).toContainText('Pro');
    await expect(page.locator(table + ' tr', { hasText: 'Three-check' })).not.toContainText(/\d{3}/);
  };
  await page.goto('/stats');
  await look('#mv-totals', '#vratings');
  await expect(page.locator('#moves-card .lockbox, #vratings-card .lockbox')).toHaveCount(0);
  await expect(page.locator('.lockbox')).toHaveCount(2); // By variant and By Stockfish level stay Pro
  await page.goto('/profile');
  await look('#pf-moves', '#pf-vr');
  await expect(page.locator('#pf-tiles')).toContainText('Pro');
  // Nothing of it is in what the server sends.
  const stats = await (await page.request.get('/api/stats')).json(), profile = await (await page.request.get('/api/profile/' + me)).json();
  for (const s of [stats, profile]) {
    expect([s.moves.brilliant, s.moves.counts.brilliant, s.moves.counts.speculative]).toEqual([null, null, null]);
    expect(s.variantRatings.find(v => v.variant === 'threecheck')).toEqual({ variant: 'threecheck', games: 1, locked: true });
  }
  expect((await page.request.get('/api/brilliant-games?kind=speculative')).status()).toBe(403);
  // It goes by who is looking: a Pro member sees all of it on this player's profile.
  await newAccount(friend);
  const seen = await (await friend.request.get('/api/profile/' + me)).json();
  expect(seen.moves.counts.speculative).toBe(1);
  expect(seen.variantRatings.find(v => v.variant === 'threecheck').rating).toBeGreaterThan(1000);
});

test('Speculative opens the list of its games, and a game opens looking for the move', async ({ page }) => {
  await newAccount(page);
  const plain = await save(page), one = await save(page), two = await save(page, 'standard', { preset: 'max' });
  await count(page, plain.id, { brilliant: 1 }); await count(page, one.id, { speculative: 1 }); await count(page, two.id, { speculative: 2 });
  for (const [url, box] of [['/stats', '#mv-totals'], ['/profile', '#pf-moves']]) {
    await page.goto(url);
    await expect(cell(page, box, 'Speculative')).toContainText('3');
    await cell(page, box, 'Speculative').click();
    const list = page.getByRole('dialog', { name: 'Your speculative moves' });
    await expect(list.getByRole('link')).toHaveCount(2);
    await expect(list.locator('.bg-n').first()).toContainText('2');
    await expect(list.getByRole('link').nth(1)).toHaveAttribute('href', `/board?review=${one.id}&show=speculative`);
    if (url === '/stats') { await page.keyboard.press('Escape'); await expect(list).toHaveCount(0); await cell(page, box, 'Brilliant').click(); await expect(page.getByRole('dialog', { name: 'Your brilliant moves' }).getByRole('link')).toHaveCount(1); }
    else await list.getByRole('link').nth(1).click();
  }
  // Fool's mate has no gamble in it: it says so, and the game stays on the list.
  await expect(page.locator('#flash')).toContainText('came out as speculative', { timeout: 50_000 });
  expect((await (await page.request.get('/api/brilliant-games?kind=speculative')).json()).games.map(x => x.id)).toEqual([two.id, one.id]);
});
