// The pop-up message at the bottom of the bot board lies over the last row on short screens.
// Pieces under it must still move, and its own buttons must still work.
import { test, expect, tap, drag, centre, pieceOn, asGuest, newAccount } from './helpers.mjs';
import { CASTLE_BOTH } from './boards.mjs';

for (const how of ['drag', 'tap']) test(`${how} a piece under the message`, async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 640 }); // a board that is taller than the screen
  await asGuest(page);
  await page.goto('/board?side=white&fen=' + encodeURIComponent(CASTLE_BOTH));
  await expect(page.locator('#flash')).toBeVisible();
  // Keep the message up: it normally fades after about 3 seconds.
  await page.evaluate(() => {
    const f = document.getElementById('flash');
    new MutationObserver(() => { if (f.hidden) f.hidden = false; }).observe(f, { attributes: true });
  });
  await page.evaluate(() => { const middle = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; }; scrollBy(0, middle(document.querySelector('#board .sq[data-sq="e1"]')) - middle(document.getElementById('flash'))); });
  const at = await centre(page, 'e1'), box = await page.locator('#flash').boundingBox();
  expect(at.x > box.x && at.x < box.x + box.width && at.y > box.y && at.y < box.y + box.height, 'the message covers the king').toBe(true);
  const king = await pieceOn(page, 'e1');
  if (how === 'drag') await drag(page, 'e1', 'g1');
  else for (const sq of ['e1', 'g1']) { const { x, y } = await centre(page, sq); await page.mouse.click(x, y); }
  await expect.poll(() => pieceOn(page, 'g1')).toBe(king);
});

test('“Try again” in the message saves the game', async ({ page }) => {
  await newAccount(page);
  let offline = true;
  await page.route('**/api/games', (route, req) => req.method() === 'POST' && offline ? route.abort() : route.continue());
  await page.goto('/board');
  await page.locator('#color').selectOption('white');
  await page.locator('#new-game').click();
  await tap(page, 'e2', 'e4');
  page.on('dialog', d => d.accept());
  await page.locator('#resign').click();
  await expect(page.locator('#save-again')).toBeVisible();
  offline = false;
  await page.locator('#save-again').click();
  await expect.poll(async () => (await (await page.request.get('/api/games')).json()).games.length).toBe(1);
});
