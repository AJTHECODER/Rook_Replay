// Checkmate patterns (/mates): looking at one, finding it, the mixed round, and that progress is saved.
import { test, expect, newAccount, asGuest, tap } from './helpers.mjs';

const now = page => page.evaluate(() => window.__mates.now);
const button = (page, name) => page.locator('#main').getByRole('button', { name, exact: true });
const open = async (page, id = '') => { await page.goto('/learning'); await page.goto('/mates' + (id && '#' + id)); await page.waitForFunction(() => window.__mates && document.querySelector('.board')); };
const wants = page => page.waitForFunction(() => window.__mates.now.want);
// Plays the right moves until the round is over.
async function solve(page, count) {
  for (let i = 0; i < count; i++) {
    for (;;) {
      await wants(page);
      const { want } = await now(page);
      await tap(page, want.slice(0, 2), want.slice(2, 4));
      if ((await now(page)).over) break;
    }
    await expect(page.locator('#st')).toContainText('Checkmate!');
    await page.locator('[data-a="go"]').click();
  }
}

test('a visitor learns a pattern, and keeps it after signing up', async ({ page }) => {
  await asGuest(page);
  await page.goto('/learning');
  await page.locator('main').getByRole('link', { name: 'Checkmate patterns' }).click();
  await expect(page.locator('.next h2')).toHaveText('The ladder');
  await expect(page.locator('.list button')).toHaveCount(12);
  await button(page, 'Learn this one').click();
  await expect(page).toHaveURL('/mates#ladder');
  await button(page, 'Show me the checkmate').click();
  await expect(page.locator('#say')).toContainText('The rook on b8 gives check.');
  await expect(page.locator('.why .held path')).toHaveCount(3);
  await button(page, 'Now you try').click();
  await solve(page, 5);
  await expect(page.locator('#say')).toContainText('You found 5 of 5 without help.');
  await page.waitForTimeout(450); // a second tap in the same place, right after "Finish", is a double tap and does nothing
  await button(page, 'Next pattern').click();
  await expect(page.locator('h1')).toHaveText('The back rank');
  await newAccount(page);
  await open(page);
  await expect(page.locator('.list button').first()).toContainText('done');
  expect((await (await page.request.get('/api/mates')).json()).done).toEqual(['ladder']);
});

test('a wrong move is taken back with a reason, and hints don’t count as found alone', async ({ page }) => {
  await asGuest(page);
  await open(page, 'back-rank');
  await page.evaluate(() => window.__mates.act.find());
  await wants(page);
  // 1.Qxd7+ is check, but the king's bishop takes the queen.
  await tap(page, 'd5', 'd7');
  await expect(page.locator('#st')).toHaveText('Not that one. Try again.');
  await expect(page.locator('#say')).toContainText('Qxd7+ is check, but not checkmate');
  await wants(page);
  await tap(page, 'd5', 'd4');
  await expect(page.locator('#say')).toContainText('Qd4 doesn’t give check');
  await wants(page);
  await button(page, 'Hint').click();
  await expect(page.locator('.sq.hint')).toHaveAttribute('data-sq', 'f1');
  await solve(page, 5);
  await expect(page.locator('#say')).toContainText('You found 4 of 5 without help.');
});

test('the mixed round opens after three patterns', async ({ page }) => {
  await newAccount(page);
  await open(page);
  await expect(button(page, 'Mix them up')).toHaveCount(0);
  expect((await page.request.post('/api/mates', { data: { ids: ['nothing'] } })).status()).toBe(400);
  expect((await page.request.post('/api/mates', { data: { ids: ['ladder', 'opera', 'boden'] } })).ok()).toBe(true);
  await open(page);
  await button(page, 'Mix them up').click();
  await expect(page.locator('#say')).toContainText('Which pattern is hiding here?');
  await solve(page, 6);
  await expect(page.locator('#say')).toContainText('You found 6 of 6 without help.');
});

test('every exercise can be played to checkmate', async ({ page }) => {
  await newAccount(page);
  await page.clock.install();
  await open(page);
  for (const { id, find } of await page.evaluate(() => window.__mates.MATES)) {
    await page.evaluate(x => { location.hash = x; }, id);
    await expect.poll(async () => (await now(page)).id).toBe(id);
    await page.evaluate(() => window.__mates.act.find());
    for (let i = 0; i < find.length; i++) {
      expect((await now(page)).i).toBe(i);
      for (let k = 0; k < 4 && !(await now(page)).over; k++) { await page.evaluate(() => window.__mates.act.show()); await page.clock.runFor(1000); }
      await expect(page.locator('#st'), `${id} ${i + 1}`).toHaveText('Checkmate!');
      await page.evaluate(() => window.__mates.act.go());
    }
  }
  await expect.poll(async () => (await (await page.request.get('/api/mates')).json()).done.length).toBe(12);
});

test('eight patterns are free, and Pro opens the rare ones', async ({ page, friend }) => {
  await newAccount(page, { free: true });
  await open(page, 'bishop-knight');
  await expect(page.locator('.next')).toContainText('This pattern is part of Pro');
  await expect(page.locator('.list button', { hasText: 'Pro' })).toHaveCount(4);
  expect((await page.request.post('/api/mates', { data: { ids: ['bishop-knight'] } })).ok()).toBe(false);
  expect((await page.request.post('/api/mates', { data: { ids: ['boden'] } })).ok()).toBe(true);
  await newAccount(friend);
  await open(friend, 'bishop-knight');
  await expect(friend.locator('h1')).toHaveText('Bishop and knight');
});

test('it fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await asGuest(page);
  for (const id of ['', 'smothered']) {
    await open(page, id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});
