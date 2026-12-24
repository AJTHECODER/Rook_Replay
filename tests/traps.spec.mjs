// Opening traps (/traps): learning one, trying it on a bot, what is free, and that progress is saved.
import { test, expect, newAccount, asGuest, tap } from './helpers.mjs';

const now = page => page.evaluate(() => window.__traps.now);
const button = (page, name) => page.locator('#main').getByRole('button', { name, exact: true });
const open = async (page, id = '') => { await page.goto('/learning'); await page.goto('/traps' + (id && '#' + id)); await page.waitForFunction(() => window.__traps && document.querySelector('.board, .next')); };
const turn = page => page.waitForFunction(() => { const n = window.__traps.now; return n.over || (n.live && n.want); });
// Goes through every page of the lesson.
async function learn(page) {
  await button(page, 'Show me').click();
  for (let i = 0; i < 15 && !(await button(page, 'Try it on a bot').count()); i++) await page.locator('[data-a="next"]').click();
  await expect(page.locator('#say')).toContainText('The moves:');
}
// Plays the right moves until the game is over.
async function playOut(page) {
  for (let i = 0; i < 20; i++) {
    await turn(page);
    const n = await now(page);
    if (n.over) return n;
    await tap(page, n.want.slice(0, 2), n.want.slice(2, 4));
    if (n.want.length === 5) await button(page, { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[n.want[4]]).click();
  }
  throw new Error('the game never ended');
}

test('a visitor learns a trap, springs it on the bot, and keeps it after signing up', async ({ page }) => {
  await asGuest(page);
  await open(page);
  await expect(page.locator('.next h2')).toHaveText('The f-pawn trap');
  await button(page, 'Learn this trap').click();
  await expect(page).toHaveURL('/traps#damiano');
  await learn(page);
  await button(page, 'Try it on a bot').click();
  expect((await playOut(page)).falls).toBe(true);
  await expect(page.locator('#st')).toHaveText('Your trap worked!');
  // The second time the bot doesn't fall for it.
  await button(page, 'Play again').click();
  expect((await playOut(page)).falls).toBe(false);
  await expect(page.locator('#say')).toContainText('Just step back');
  await button(page, 'Next trap').click();
  await expect(page.locator('h1')).toHaveText('Légal’s trap');

  await newAccount(page);
  await open(page);
  await expect(page.locator('[data-pick="damiano"]')).toContainText('done');
  expect((await (await page.request.get('/api/traps')).json()).done).toEqual(['damiano']);
  expect(await page.evaluate(() => localStorage.getItem('cb-traps'))).toBe(null);
});

test('a wrong move is taken back, and hints help', async ({ page }) => {
  await asGuest(page);
  await open(page, 'legal');
  await learn(page);
  await button(page, 'Try it on a bot').click();
  await turn(page);
  await tap(page, 'd2', 'd4');
  await expect(page.locator('#say')).toContainText('d4 doesn’t set this trap');
  await turn(page);
  await button(page, 'Hint').click();
  await expect(page.locator('.sq.hint')).toHaveAttribute('data-sq', 'e2');
  await button(page, 'Show me').click();
  await playOut(page);
  await expect(page.locator('#say')).toContainText('Checkmate');
  await expect(button(page, 'Play on from here')).toHaveCount(0);
});

test('the pawn in Lasker’s trap can become a knight, and the game can go on against a real bot', async ({ page }) => {
  await asGuest(page);
  await open(page, 'lasker');
  await learn(page);
  await button(page, 'Try it on a bot').click();
  for (;;) { await turn(page); const { want } = await now(page); if (want.length === 5) break; await tap(page, want.slice(0, 2), want.slice(2, 4)); }
  await tap(page, 'f2', 'g1');
  await button(page, 'Queen').click();
  await expect(page.locator('#say')).toContainText('stronger move');
  await playOut(page);
  await button(page, 'Play on from here').click();
  await expect(page).toHaveURL('/board');
  await expect(page.locator('#board .sq[data-sq="h4"] .pc')).toBeVisible();
});

test('ten traps are free, and Pro opens the rest', async ({ page, friend }) => {
  await newAccount(page, { free: true });
  await open(page, 'opera');
  await expect(page.locator('.next')).toContainText('This trap is part of Pro');
  for (const name of ['With White', 'With Black']) { await button(page, name).click(); await expect(page.locator('.list button')).toHaveCount(10); await expect(page.locator('.list button', { hasText: 'Pro' })).toHaveCount(5); }
  expect((await page.request.post('/api/traps', { data: { ids: ['opera'] } })).ok()).toBe(false);
<<<<<<< HEAD
  await page.evaluate(() => localStorage.clear()); // as in another browser: a page that finds a different player's progress here loads again
  await newAccount(page);
  await open(page, 'opera');
  await expect(page.locator('h1')).toHaveText('Morphy’s opera trap');
=======
  // In a browser of its own: a page starts again when another player logs in on it.
  await newAccount(friend);
  await open(friend, 'opera');
  await expect(friend.locator('h1')).toHaveText('Morphy’s opera trap');
>>>>>>> origin/main
});

test('every trap can be played to the end, both ways', async ({ page }) => {
  test.slow();
  await newAccount(page);
  await page.clock.install();
  await open(page);
  for (const { id } of await page.evaluate(() => window.__traps.TRAPS)) {
    await page.evaluate(x => { location.hash = x; }, id);
    await expect.poll(async () => (await now(page)).trap).toBe(id);
    for (const falls of [true, false]) {
      await page.evaluate(() => window.__traps.act.try());
      for (let i = 0; i < 40 && !(await now(page)).over; i++) {
        await page.evaluate(() => { if (window.__traps.now.want) window.__traps.act.show(); });
        await page.clock.runFor(1200);
      }
      const n = await now(page);
      expect([id, n.over, n.falls]).toEqual([id, true, falls]);
    }
  }
  await expect.poll(async () => (await (await page.request.get('/api/traps')).json()).done.length).toBe(20);
});

test('it fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await asGuest(page);
  for (const id of ['', 'fried-liver']) {
    await open(page, id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});
