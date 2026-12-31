// The opening study (/opening-study): learning a line, playing all of them from memory, what is free, and that progress is saved.
import { test, expect, newAccount, asGuest, tap } from './helpers.mjs';

const now = page => page.evaluate(() => window.__study.now);
const button = (page, name) => page.locator('#main').getByRole('button', { name, exact: true });
const open = async (page, id = '') => { await page.goto('/learning'); await page.goto('/opening-study' + (id && '#' + id)); await page.waitForFunction(() => window.__study && document.querySelector('.board, .next')); };
const turn = page => page.waitForFunction(() => { const n = window.__study.now; return n.over || n.want; });
// Goes through every page of a line until the player may play it.
async function read(page) {
  for (let i = 0; i < 15 && !(await button(page, 'Now you play it').count()); i++) await page.locator('[data-a="next"]').click();
  await expect(page.locator('#say')).toContainText('What next?');
  await button(page, 'Now you play it').click();
}
// Plays the right moves until the line is over.
async function playOut(page) {
  for (let i = 0; i < 25; i++) {
    await turn(page);
    const n = await now(page);
    if (n.over) return;
    await tap(page, n.want.slice(0, 2), n.want.slice(2, 4));
  }
  throw new Error('the line never ended');
}

test('a visitor learns a line, and keeps it after signing up', async ({ page }) => {
  await asGuest(page);
  await page.goto('/learning');
  await page.locator('main').getByRole('link', { name: 'Opening study' }).click();
  await expect(page.locator('.next h2')).toHaveText('Italian Game');
  await button(page, 'Study this opening').click();
  await expect(page).toHaveURL('/opening-study#italian');
  await button(page, 'Start with the main line').click();
  await read(page);
  // A wrong move is taken back, and then the line has to be played once more.
  await turn(page);
  await tap(page, 'a2', 'a3');
  await expect(page.locator('#say')).toContainText('a3 isn’t the move of this line');
  await playOut(page);
  await expect(page.locator('#say')).toContainText('Play it once more');
  expect((await now(page)).done).toEqual([]);
  await button(page, 'Play it again').click();
  await playOut(page);
  await expect(page.locator('#st')).toHaveText('You know this line!');
  await button(page, 'Learn the next line').click();
  await expect(page.locator('#title')).toHaveText('If Black attacks e4 with …Nf6');
  await page.locator('[data-back]').click();
  await expect(page.locator('[data-line="0"] .n')).toHaveText('✓');

  await newAccount(page);
  await open(page);
  await expect(page.locator('[data-pick="italian"]')).toContainText('1 of 4');
  expect((await (await page.request.get('/api/opening-study')).json()).done).toEqual(['italian:0']);
  expect(await page.evaluate(() => localStorage.getItem('cb-opening-study'))).toBe(null);
});

test('hints help, and a line with a mistake comes back when playing from memory', async ({ page }) => {
  await newAccount(page);
  await open(page, 'petrov');
  await page.locator('[data-line="all"]').click();
  await turn(page);
  await button(page, 'Hint').click();
  await expect(page.locator('.sq.hint')).toHaveAttribute('data-sq', 'e7');
  const first = (await now(page)).line, seen = [first];
  await playOut(page);
  await expect(page.locator('#st')).toHaveText('This line will come back.');
  for (let i = 0; i < 3; i++) { await button(page, 'Next line').click(); await turn(page); seen.push((await now(page)).line); await playOut(page); }
  expect(seen[3]).toBe(first);
  expect([...seen].sort()).toEqual([0, 1, 2, first].sort());
  await expect(page.locator('#st')).toHaveText('You know this opening!');
  await expect.poll(async () => (await (await page.request.get('/api/opening-study')).json()).done.sort()).toEqual(['petrov:0', 'petrov:1', 'petrov:2', 'petrov:all']);
  // Then a game that goes into it: the player has Black, and the page follows the opening.
  await button(page, 'Play it against a bot').click();
  await expect(page).toHaveURL('/board');
  await expect(page.locator('#board .sq').first()).toHaveAttribute('data-sq', 'h1');
  await expect(page.locator('body')).toContainText('Petrov’s Defence');
});

test('the ten openings that start 1.e4 e5 are free, and Pro opens the rest', async ({ page, friend }) => {
  await newAccount(page, { free: true });
  await open(page, 'dragon');
  await expect(page.locator('.next')).toContainText('This opening is part of Pro');
  for (const name of ['With White', 'With Black']) {
    await button(page, name).click();
    await expect(page.locator('.list button')).toHaveCount(10); await expect(page.locator('.list button', { hasText: 'Pro' })).toHaveCount(5);
  }
  const all = await page.evaluate(() => window.__study.STUDIES);
  for (const s of all) expect([s.id, s.lines[0].moves.startsWith('e2e4 e7e5'), (await page.request.post('/api/opening-study', { data: { parts: [s.id + ':0'] } })).ok()]).toEqual([s.id, all.filter(x => x.side === s.side).indexOf(s) < 5, all.filter(x => x.side === s.side).indexOf(s) < 5]);
  expect((await page.request.post('/api/opening-study', { data: { parts: ['italian:7', 5, null] } })).ok()).toBe(false);
  // In a browser of its own: a page starts again when another player logs in on it.
  await newAccount(friend);
  await open(friend, 'dragon');
  await expect(friend.locator('h1')).toHaveText('Sicilian Dragon');
});

test('every opening can be learned to the end', async ({ page }) => {
  test.slow();
  await newAccount(page);
  await page.clock.install();
  await open(page);
  for (const { id } of await page.evaluate(() => window.__study.STUDIES)) {
    await page.evaluate(x => { location.hash = x; }, id);
    await expect.poll(async () => (await now(page)).id).toBe(id);
    await page.evaluate(() => window.__study.act.memory());
    for (let line = 0; line < 3; line++) {
      for (let i = 0; i < 40 && !(await now(page)).over; i++) { await page.evaluate(() => window.__study.right()); await page.clock.runFor(800); }
      expect([id, (await now(page)).over]).toEqual([id, true]);
      if (line < 2) await page.evaluate(() => window.__study.act.more());
    }
  }
  await expect.poll(async () => (await (await page.request.get('/api/opening-study')).json()).done.length).toBe(80);
});

test('it fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await asGuest(page);
  for (const id of ['', 'twoknights']) {
    await open(page, id);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});
