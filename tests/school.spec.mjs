// The chess school (/school): what a visitor, a free player and a Pro player can open, and that progress is saved.
import { devices } from '@playwright/test';
import { test, expect, newAccount, post, asGuest, tap, drag } from './helpers.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const day = page => page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
const now = page => page.evaluate(() => { const n = window.__school.ctl && window.__school.ctl.now; return n && { live: n.live, answer: n.answer, n: n.n, step: n.step }; });
const button = (page, name) => page.locator('#main').getByRole('button', { name, exact: true });
const saved = async page => { await expect.poll(() => page.evaluate(() => window.__school.saving)).toBe(false); return (await page.request.get('/api/school')).json(); };
const open = async (page, where = '') => { await page.goto('/school' + where); await page.waitForFunction(() => window.__school); };
const visit = async (page, where) => { await page.evaluate(w => { location.hash = w; }, where); await page.waitForTimeout(50); };
const beginner = async (page, options) => { await newAccount(page, options); await open(page); await button(page, 'I have never played chess').click(); await button(page, 'Go to the map').click(); };

// Plays the right moves until the round is over. `wrong`: exercises to give up on (in a test).
async function solve(page, wrong = []) {
  for (let i = 0; i < 80; i++) {
    const next = page.locator('#btns [data-a="next"], #btns [data-a="goon"]');
    await page.waitForFunction(() => { const c = window.__school.ctl, b = document.getElementById('btns'); if (!c) return !/level|lesson|homework|warmup|test/.test(location.hash); return c.now.live || /data-a="(next|goon|again|land)"|data-go/.test(b.innerHTML); });
    if (await next.count()) { await next.click(); continue; }
    const s = await now(page);
    if (!s || !s.live) return;
    if (wrong.includes(s.n)) { await button(page, 'I don’t know').click(); continue; }
    await tap(page, s.answer.slice(0, 2), s.answer.slice(2, 4));
  }
  throw new Error('the round never ended');
}

test('a visitor can try the first stops, and keeps them after signing up', async ({ page }) => {
  await asGuest(page);
  await open(page);
  await expect(page.locator('#main')).toContainText('find your land');
  await button(page, 'I have never played chess').click();
  await expect(page.locator('#main')).toContainText('Welcome to Beginner Meadow');
  await button(page, 'Go to the map').click();
  await button(page, 'Start the lesson').click();
  await drag(page, 'e4', 'd5');
  await expect(page.locator('#st')).toContainText('Correct');
  await button(page, 'Finish').click();
  await expect(page.locator('#say')).toContainText('You know the board and the king');
  await visit(page, 'homework-1-2');
  await solve(page);
  await expect(page.locator('#say')).toContainText('5 of 5 right first time');
  for (const [where, text] of [['homework-1-3', 'free account'], ['test-1', 'free account'], ['homework-2-1', 'is locked']]) { await visit(page, where); await expect(page.locator('#main')).toContainText(text); }

  await newAccount(page);
  await open(page);
  const j = await saved(page);
  expect(j.state.hw['free-pieces']).toEqual([1, 1, 1, 1, 1]);
  expect(j.lessons).toEqual(['board-king']);
  expect(await page.evaluate(() => localStorage.getItem('cb-school'))).toBe(null);
  await visit(page, 'homework-1-3');
  await expect(page.locator('#st')).toContainText('Your move');
});

test('a wrong move is explained, counts as a miss and comes back in the warm-up', async ({ page }) => {
  await beginner(page);
  await visit(page, 'homework-1-2');
  await page.waitForFunction(() => window.__school.ctl.now.live);
  const bad = await page.evaluate(() => window.__school.ctl.now.item.bad.split(' ').find(b => /:(lose|slip):/.test(b)));
  await tap(page, bad.slice(0, 2), bad.slice(2, 4));
  await expect(page.locator('#say')).toContainText('What goes wrong');
  await button(page, 'Try again').click();
  await solve(page);
  await expect(page.locator('#say')).toContainText('4 of 5 right first time');
  let { state } = await saved(page);
  expect(state.hw['free-pieces']).toEqual([0, 1, 1, 1, 1]);
  expect(state.miss).toEqual(['free-pieces-1']);
  expect(state.days[await day(page)]).toEqual([4, 1]);
  await visit(page, 'report');
  await expect(page.locator('#main')).toContainText('4.0'); // 90% is an A
  await visit(page, 'warmup');
  await solve(page);
  await expect(page.locator('#st')).toContainText('Warm-up finished');
  ({ state } = await saved(page));
  expect(state.miss).toEqual([]);
  expect(state.warm).toMatchObject({ n: 3, right: 3 });
});

test('homework goes on where it was left', async ({ page }) => {
  await beginner(page);
  await visit(page, 'homework-1-2');
  await page.waitForFunction(() => window.__school.ctl.now.live);
  await button(page, 'Show me').click();
  while (!(await button(page, 'Next').count())) { const s = await now(page); if (s.live) await tap(page, s.answer.slice(0, 2), s.answer.slice(2, 4)); else if (await button(page, 'Play it out').count()) await button(page, 'Play it out').click(); else await page.waitForTimeout(100); }
  await saved(page);
  await page.reload();
  await expect(page.locator('#prog')).toContainText('Exercise 2 of 5');
});

test('a test opens the next land; free players get half of Improver, Pro players everything', async ({ page, friend }) => {
  await beginner(page, { free: true });
  await visit(page, 'topic-2-1');
  await expect(page.locator('#main')).toContainText('Improver Forest is locked');
  await visit(page, 'test-1');
  await solve(page, [0, 2]);
  await expect(page.locator('#st')).toContainText('Not this time');
  await expect(page.locator('#say')).toContainText('Free pieces');
  expect((await saved(page)).state.open).toBe(0);
  await button(page, 'Try again with other puzzles').click();
  await solve(page, [4]);
  await expect(page.locator('#st')).toContainText('You passed');
  let j = await saved(page);
  expect(j.state.open).toBe(1);
  expect(j.state.test[0]).toEqual({ score: 4, pass: 1, tries: 2 });

  await button(page, 'Go to Improver Forest').click();
  await expect(page.locator('#main h1')).toContainText('Improver Forest');
  await visit(page, 'homework-2-3');
  await expect(page.locator('#st')).toBeVisible();
  for (const where of ['homework-2-4', 'lesson-2-4-1', 'game-2']) { await visit(page, where); await expect(page.locator('#main')).toContainText('This part is in CheckBlitz Pro'); }
  const today = await day(page), send = (p, ev) => p.request.post('/api/school', { data: { today, ev } });
  expect((await send(page, { kind: 'mark', id: 'stop-the-early-traps-1', ok: 1 })).status()).toBe(200);
  expect((await send(page, { kind: 'mark', id: 'quick-mates-1', ok: 1 })).status()).toBe(400);
  expect((await send(page, { kind: 'lesson', id: 'back-rank' })).status()).toBe(400);

  await newAccount(friend);
  expect((await send(friend, { kind: 'start', lvl: 1500 })).status()).toBe(200);
  await open(friend, '#homework-3-6');
  await expect(friend.locator('#st')).toBeVisible();
  expect((await send(friend, { kind: 'mark', id: 'pawn-breakthroughs-1', ok: 1 })).status()).toBe(200);
});

test('the level test puts strong players in a higher land', async ({ page }) => {
  await newAccount(page);
  await open(page);
  await button(page, 'Find my land').click();
  await solve(page);
  await expect(page.locator('#main')).toContainText('Welcome to Advanced Peaks');
  const { state } = await saved(page);
  expect(state).toMatchObject({ open: 2, cur: 2, placed: 2, lvl: 1800 });
  await button(page, 'Start one land lower').click();
  await expect(page.locator('#main')).toContainText('Welcome to Improver Forest');
  expect((await saved(page)).state).toMatchObject({ open: 2, cur: 1 });
});

test('a saved win against the bot finishes that stop, but not with hints', async ({ page }) => {
  await beginner(page);
  const win = extra => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: ['e2e4', 'e7e5'], player_color: 'white', preset: 'e400', result: 'win', extra: JSON.stringify({ bot: 'rio', rated: false, odds: 'none', takebacks: 1, hints: 0, ...extra }) });
  await win({ hints: 2 }); await win({ bot: 'sam' });
  expect((await saved(page)).bots).toEqual([false, false, false]);
  await win({});
  expect((await saved(page)).bots).toEqual([true, false, false]);
  await visit(page, 'game-1');
  await page.reload();
  await expect(page.locator('#main')).toContainText('You beat Rookie Rio');
  await page.getByRole('link', { name: 'Play again' }).click();
  await expect(page.locator('#ladder-note')).toContainText('beat Rookie Rio');
  await expect(page.locator('#difficulty')).toHaveValue('e400');
});

test('the school API refuses what is not allowed', async ({ page }) => {
  await newAccount(page);
  await page.goto('/school');
  const today = await day(page), send = ev => page.request.post('/api/school', { data: { today, ev } });
  expect((await send({ kind: 'mark', id: 'forks-1', ok: 1 })).status()).toBe(400); // not started
  expect((await send({ kind: 'start', lvl: null })).ok()).toBe(true);
  for (const ev of [{ kind: 'mark', id: 'forks-1', ok: 1 }, { kind: 'mark', id: 'nothing-1', ok: 1 }, { kind: 'lesson', id: 'fork' }, { kind: 'lesson', id: 'arabian' }, { kind: 'go', land: 2 }, { kind: 'lower' }, { kind: 'test', land: 0, marks: [1] }, { kind: 'x' }, null])
    expect((await send(ev)).status(), JSON.stringify(ev)).toBe(400);
  expect((await page.request.post('/api/school', { data: { today: '2001-01-01', ev: { kind: 'go', land: 0 } } })).status()).toBe(400);
  // Starting again never wipes progress.
  expect((await send({ kind: 'mark', id: 'free-pieces-1', ok: 1 })).ok()).toBe(true);
  expect((await send({ kind: 'start', lvl: 1800 })).ok()).toBe(true);
  expect((await (await page.request.get('/api/school')).json()).state).toMatchObject({ open: 0, hw: { 'free-pieces': [1, null, null, null, null] } });
});

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 15'];
  test.use({ viewport, userAgent, deviceScaleFactor, hasTouch: true });
  test('every page of the school fits', async ({ page }) => {
    await newAccount(page);
    await open(page);
    const fits = where => page.evaluate(() => document.documentElement.scrollWidth - innerWidth).then(over => expect(over, where).toBeLessThanOrEqual(0));
    await fits('start');
    await post(page, '/api/school', { today: await day(page), ev: { kind: 'start', lvl: 1500 } });
    await page.reload(); await page.waitForFunction(() => window.__school);
    for (const where of ['home', 'lands', 'topic-1-1', 'lesson-1-1-1', 'homework-2-3', 'game-2', 'report', 'warmup', 'test-3']) { await visit(page, where); await fits(where); }
    await expect(page.locator('#board')).toHaveCSS('touch-action', 'none');
  });
});
