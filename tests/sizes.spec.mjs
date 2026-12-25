// The board on the screens that people really have: small Windows laptops and Android phones.
import { test, expect, asGuest, newAccount, square, tap, pieceOn } from './helpers.mjs';
import { onlineGame } from './boards.mjs';

const inView = (page, what) => expect(page.locator(what)).toBeInViewport({ ratio: 0.99 });
const top = page => page.locator('#board').evaluate(el => el.getBoundingClientRect().top + scrollY);

// 1366 x 768, and 1920 x 1080 at 150%, without the browser's bars and the taskbar.
for (const [width, height] of [[1366, 641], [1280, 585]]) test.describe(`a laptop, ${width} x ${height}`, () => {
  test.use({ viewport: { width, height } });
  test('a game against a bot: the whole board and the player’s name fit', async ({ page }) => {
    await asGuest(page);
    await page.goto('/board');
    await expect(square(page, 'e1')).toBeVisible();
    await inView(page, '#board'); await inView(page, '#cap-bot');
  });
  test('a game against a friend: the whole board and both clocks fit', async ({ page, friend }) => {
    await onlineGame(page, friend, ['e2e4', 'e7e5']);
    for (const what of ['#board', '#pl-top', '#pl-bot']) await inView(page, what);
  });
  test('the analysis board and the endgame ladder fit', async ({ page }) => {
    await asGuest(page);
    for (const path of ['/analysis', '/endgames/ladder']) { await page.goto(path); await expect(square(page, 'e1')).toBeVisible(); await inView(page, '#board'); }
  });
});

test.describe('an Android phone, 360 x 800', () => {
  test.use({ viewport: { width: 360, height: 688 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/161.0.0.0 Mobile Safari/537.36' });
  test('the board stays where it is when the opening gets its name', async ({ page }) => {
    await asGuest(page);
    await page.goto('/board?strength=e400');
    await expect.poll(() => page.evaluate(() => window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
    const before = await top(page);
    await tap(page, 'e2', 'e4');
    await expect(page.locator('#pos-label')).toContainText(/[A-E]\d\d /, { timeout: 30_000 });
    expect(await top(page)).toBe(before);
  });
  test('Bughouse: a new game brings the board onto the screen', async ({ page }) => {
    await newAccount(page);
    await page.goto('/bughouse');
    await page.locator('#b-new').click();
    await inView(page, '#board-a');
  });
  test('endgame studies: the board comes before the long explanation', async ({ page }) => {
    await asGuest(page);
    await page.goto('/endgames');
    await expect(page.locator('#explain')).toContainText('The idea');
    expect(await top(page)).toBeLessThan(500);
    expect(await page.locator('#explain').evaluate(el => el.getBoundingClientRect().top + scrollY)).toBeGreaterThan(await top(page));
  });
  test('a game with a friend: the result comes onto the screen', async ({ page, friend }) => {
    await onlineGame(page, friend, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6']);
    await tap(page, 'h5', 'f7');
    await expect(page.locator('#over-text')).toContainText('You won');
    await inView(page, '#over');
    expect(await pieceOn(page, 'f7')).toContain('wQ');
  });
  test('installing the app: the steps are the ones of an Android phone', async ({ page }) => {
    await page.goto('/login');
    await page.locator('.install-app').first().click();
    await expect(page.locator('#install-sheet')).toContainText('Add to Home screen');
    await expect(page.locator('#install-sheet')).not.toContainText('address bar');
  });
});
