// After a win the player can make a picture of the final position, with their accuracy, to share.
import { readFile } from 'node:fs/promises';
import { test, expect, newAccount, asGuest, tap } from './helpers.mjs';
import { onlineGame } from './boards.mjs';

const MATE_IN_1 = '/board?side=white&fen=' + encodeURIComponent('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
const picture = page => page.locator('.wc-pic');
const ready = async page => {
  await expect(page.getByRole('button', { name: 'Save picture' })).toBeEnabled();
  expect(await picture(page).evaluate(i => [i.naturalWidth, i.naturalHeight])).toEqual([1080, 1350]);
};
async function saved(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save picture' }).click()]);
  expect(download.suggestedFilename()).toBe('checkblitz-win.png');
  return readFile(await download.path());
}

test('a win against a bot: the picture has the accuracy from the review, and it can be left out', async ({ page }) => {
  await newAccount(page);
  await page.goto(MATE_IN_1);
  await expect(page.locator('#win-btn')).toBeHidden();
  await tap(page, 'a1', 'a8');
  await expect(page.locator('#rv-win')).toBeVisible({ timeout: 45_000 }); // the review starts by itself
  await expect(page.locator('.wc'), 'offered, never opened by itself').toHaveCount(0);
  await page.locator('#rv-win').click();
  await ready(page);
  await expect(picture(page)).toHaveAttribute('alt', /beat Stockfish.*with \d+% accuracy.*https:\/\/checkblitz\.com/);
  const withAccuracy = await saved(page);
  await page.getByLabel('Show my accuracy').uncheck();
  await expect(picture(page)).not.toHaveAttribute('alt', /accuracy/);
  await ready(page);
  expect((await saved(page)).equals(withAccuracy)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc')).toHaveCount(0);
  // Back on the finished game, the accuracy is remembered.
  await page.locator('#rv-exit').click();
  await page.locator('#win-btn').click();
  await expect(picture(page)).toHaveAttribute('alt', /% accuracy/);
});

test('without an account: the picture works, without an accuracy', async ({ page }) => {
  await asGuest(page);
  await page.goto(MATE_IN_1);
  await tap(page, 'a1', 'a8');
  await page.locator('#win-btn').click();
  await ready(page);
  await expect(page.getByLabel('Show my accuracy')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add my accuracy' })).toBeHidden();
});

test('the share button hands over the picture and the site’s address', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async d => { window.shared = { text: d.text, name: d.files[0].name, type: d.files[0].type, size: d.files[0].size }; };
  });
  await asGuest(page);
  await page.goto(MATE_IN_1);
  await tap(page, 'a1', 'a8');
  await page.locator('#win-btn').click();
  await page.getByRole('button', { name: 'Share…' }).click();
  const shared = await page.evaluate(() => window.shared);
  expect(shared).toMatchObject({ name: 'checkblitz-win.png', type: 'image/png' });
  expect(shared.text).toContain('https://checkblitz.com');
  expect(shared.size).toBeGreaterThan(20_000);
});

test('no picture is offered after a loss', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await page.locator('#color').selectOption('white');
  await page.locator('#new-game').click();
  await tap(page, 'e2', 'e4');
  page.on('dialog', d => d.accept());
  await page.locator('#resign').click();
  await expect(page.locator('#review-btn')).toBeVisible();
  await expect(page.locator('#win-btn')).toBeHidden();
});

test('a win against a friend: only the winner is offered it, the friend is not named, and the accuracy can be added', async ({ page, friend }) => {
  const { id, white } = await onlineGame(page, friend, ['f2f3', 'e7e5']);
  await friend.goto('/play/' + id);
  await tap(page, 'g2', 'g4');
  await expect(friend.locator('#status-text')).toHaveText('Your move');
  await tap(friend, 'd8', 'h4');
  await expect(page.locator('#over')).toBeVisible();
  await expect(page.locator('#b-win')).toBeHidden();
  await friend.locator('#b-win').click();
  await ready(friend);
  await expect(picture(friend)).toHaveAttribute('alt', /beat a friend!/);
  expect(await picture(friend).getAttribute('alt')).not.toContain(white);
  await friend.getByRole('button', { name: 'Add my accuracy' }).click();
  await expect(picture(friend)).toHaveAttribute('alt', /beat a friend with \d+% accuracy/, { timeout: 45_000 });
});
