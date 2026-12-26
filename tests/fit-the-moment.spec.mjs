// Things wait for a good moment: no bars or news on top of a game, and what matters now comes first.
import { test, expect, newAccount, post, tap } from './helpers.mjs';

const MATE = '/board?side=white&fen=' + encodeURIComponent('7k/8/6K1/8/8/8/8/R7 w - - 0 1');

test('messages at the top wait on games, puzzles and lessons, and come on the next page', async ({ page }) => {
  await newAccount(page);
  const { user } = await (await page.request.get('/api/me')).json(), seen = [], extra = { notice: { id: 7, kind: 'invite', title: 'You won 7 days of Pro!', body: 'Thank you!' } };
  await page.route('**/api/me', r => r.fulfill({ json: { user: { ...user, ...extra } } }));
  await page.route('**/api/notices/seen', r => { seen.push(1); return r.fulfill({ json: { ok: true } }); });
  const { id } = await post(page, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  const bars = page.locator('#cb-notice, #rc-banner');
  for (const kind of ['notice', 'recovery code']) {
    if (kind !== 'notice') Object.assign(extra, { notice: null, recovery: false });
    for (const url of ['/play/' + id, '/board', '/puzzles?mode=rush', '/won-game', '/two-minute-lesson']) {
      await page.goto(url);
      await expect(page.locator('#ub-name')).not.toBeEmpty(); // the menu knows the player, so the message has come
      await expect(bars, `${kind} on ${url}`).toHaveCount(0);
    }
    await page.goto('/other');
    await expect(bars, kind).toBeVisible();
  }
  expect(seen).toEqual([]);
});

test('news about the last game waits until the next one is over', async ({ page }) => {
  await newAccount(page);
  await page.goto(MATE);
  await tap(page, 'a1', 'a8'); // the first win brings a badge, 3 seconds later
  await expect(page.locator('#flash')).toHaveText('Game saved to your stats.');
  await page.locator('#new-game').click();
  await expect(page.locator('#status')).toHaveText('Your move');
  await page.waitForTimeout(5000);
  await expect(page.locator('#flash')).toBeHidden();
  await tap(page, 'e2', 'e4');
  page.on('dialog', d => d.accept());
  await page.locator('#resign').click();
  await expect(page.locator('#flash')).toContainText('Badge earned: First game!');
});

test('during a game its moves come before the form for a new one, and after it the review comes first', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  const top = async id => (await page.locator(id).boundingBox()).y;
  await expect(page.locator('#status')).toHaveText('Your move');
  expect(await top('#moves-card')).toBeGreaterThan(await top('#new-card'));
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#moves')).toContainText('e4');
  expect(await top('#moves-card')).toBeLessThan(await top('#new-card'));
  await page.goto(MATE);
  await tap(page, 'a1', 'a8');
  await expect(page.locator('#review-btn')).toBeVisible();
  await expect(page.locator('#game-btns button:visible').first()).toHaveText('Review game');
});

test('a game that is going on comes first on Play a friend', async ({ page }) => {
  await newAccount(page);
  const first = page.locator('#lobby h2').first();
  await page.goto('/play');
  await expect(page.locator('#mygames')).toContainText('No games in progress.');
  await expect(first).toHaveText('Invite a friend');
  await post(page, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  await page.reload();
  await expect(first).toHaveText('Your games');
  page.on('dialog', d => d.accept());
  await page.locator('#mygames [data-cancel]').click();
  await expect(first).toHaveText('Invite a friend');
});
