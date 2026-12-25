// The first puzzle: the link under Start playing on the opening screen of new visitors (src/first-puzzle.js).
import { test, expect, newAccount, asGuest } from './helpers.mjs';

const sq = (page, name) => page.locator(`#fp-board .mp-sq[data-s="${'abcdefgh'.indexOf(name[0]) + 8 * (name[1] - 1)}"]`);
const move = async (page, from, to) => { await sq(page, from).click(); await sq(page, to).click(); };
const link = page => page.getByRole('button', { name: 'Try a quick puzzle' });
const box = page => page.getByRole('dialog');

for (const [w, h] of [[1366, 650], [820, 1100], [390, 700], [360, 640]]) test(`a new visitor solves the first puzzle on a ${w} x ${h} screen`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/');
  await expect(page.locator('.choice')).toHaveCount(2);
  // It covers no other words or buttons, and is all on the screen.
  const b = await link(page).boundingBox();
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(w);
  for (const say of await page.locator('.choice .say > *:not(#boat):visible').all()) {
    const s = await say.boundingBox();
    expect(b.x + b.width <= s.x || b.x >= s.x + s.width || b.y + b.height <= s.y + 1 || b.y >= s.y + s.height).toBe(true);
  }
  await link(page).click();
  await expect(box(page)).toContainText('Can you win in one move?');
  await expect(page.getByRole('link', { name: 'Make an account' })).toBeHidden();
  await move(page, 'd1', 'd7');
  await expect(box(page)).toContainText('the king is still safe');
  await expect(sq(page, 'd1').locator('img')).toBeVisible();
  await move(page, 'd1', 'd8');
  await expect(box(page)).toContainText('Checkmate! You did it.');
  await expect(box(page)).toContainText('The rook attacks the whole back row');
  // Everything in the box is in view at once.
  expect(await box(page).evaluate(d => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(1);
  await expect(page.getByRole('link', { name: 'Make an account' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'No thanks, just look around' }).click();
  await expect(box(page)).toBeHidden();
  await expect(link(page)).toBeHidden();
  // Asked once: it doesn't come back, and playing needs no account.
  await page.reload();
  await expect(page.locator('.choice')).toHaveCount(2);
  await expect(link(page)).toBeHidden();
  await page.getByRole('link', { name: 'Start playing' }).click();
  await expect(page).toHaveURL('/playing');
});

test('two wrong moves bring a hint, and "Not now" leaves the link', async ({ page }) => {
  await page.goto('/');
  await link(page).click();
  await move(page, 'd1', 'd2');
  await expect(box(page)).toContainText('Not that one');
  await move(page, 'd1', 'd3');
  await expect(box(page)).toContainText('Here’s a hint');
  await expect(sq(page, 'd1')).toHaveAttribute('style', /122, ?63, ?242/);
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(box(page)).toBeHidden();
  await link(page).click();
  await move(page, 'd1', 'd8');
  await page.getByRole('link', { name: 'Make an account' }).click();
  await expect(page).toHaveURL('/login?signup=1');
});

test('players and guests don’t get the first puzzle, also after logging out', async ({ page }) => {
  await asGuest(page);
  await page.goto('/');
  await expect(page.locator('.choice')).toHaveCount(2);
  await expect(page.locator('#boat')).toHaveCount(0);
  await newAccount(page);
  await page.goto('/');
  await expect(page.locator('.choice')).toHaveCount(2);
  await expect(page.locator('#boat')).toHaveCount(0);
  await page.context().clearCookies();
  await page.goto('/');
  await expect(page.locator('.choice')).toHaveCount(2);
  await expect(link(page)).toBeHidden();
});

test('the dashboard counts the first puzzle', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  const row = async () => {
    const d = await (await page.request.get('/api/admin/dashboard?days=7')).json();
    const f = (d.features || []).find(f => f.name === 'First puzzle for new visitors');
    return [f.opened, f.done];
  };
  const [opened, solved] = await row();
  await friend.goto('/');
  await link(friend).click();
  await move(friend, 'd1', 'd8');
  await expect.poll(async () => (await row())[1]).toBeGreaterThan(solved);
  expect((await row())[0]).toBeGreaterThan(opened);
});
