// The two-minute lesson (/two-minute-lesson): today's idea, a wrong move, earlier days, and that every lesson can be finished.
import { test, expect, newAccount, asGuest, tap } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const now = page => page.evaluate(() => { const n = window.__lesson.now; return { day: n.day, done: n.done, answer: n.answer, live: n.live, title: document.getElementById('title').textContent, bad: n.item.bad }; });
const button = (page, name) => page.locator('main').getByRole('button', { name, exact: true });
const ready = page => page.waitForFunction(() => window.__lesson && window.__lesson.now.live);
const right = async page => { await ready(page); const { answer } = await now(page); await tap(page, answer.slice(0, 2), answer.slice(2, 4)); };

test('a visitor does today’s lesson, and the tick is still there after signing up', async ({ page }) => {
  await asGuest(page);
  await page.goto('/learning');
  await page.locator('main').getByRole('link', { name: 'Two-minute lesson' }).click();
  await expect(page.locator('#day')).toHaveText('Today');
  await expect(page.locator('#idea')).toContainText(/\w{3}/);
  await expect(page.locator('#week button')).toHaveCount(7);
  await right(page);
  await expect(page.locator('#say h2')).toHaveText('Why it works');
  await expect(page.locator('#end')).toHaveText('That’s it for today. Tomorrow there is a new idea.');
  await expect(page.locator('#week .on')).toHaveClass(/ok/);
  await newAccount(page);
  await page.goto('/two-minute-lesson');
  await expect(page.locator('#week .on')).toHaveClass(/ok/);
});

test('a wrong move is answered with a reason and can be tried again', async ({ page }) => {
  await asGuest(page);
  await page.goto('/two-minute-lesson');
  await page.evaluate(() => window.__lesson.open('2026-12-25'));
  await ready(page);
  await expect(page.locator('#title')).toHaveText('Check first, then take');
  const bad = (await now(page)).bad.split(' ').find(b => /:(lose|slip):/.test(b));
  await tap(page, bad.slice(0, 2), bad.slice(2, 4));
  await expect(page.locator('#say h2')).toHaveText('What goes wrong');
  await expect(page.locator('#end')).toBeHidden();
  await button(page, 'Try again').click();
  await ready(page);
  await button(page, 'Hint').click();
  await expect(page.locator('.sq.hint')).toHaveAttribute('data-sq', 'd3');
  await right(page);
  await button(page, 'Play it out').click();
  await right(page);
  await expect(button(page, 'Play it again')).toBeVisible();
});

test('a day that was missed can still be done', async ({ page }) => {
  await asGuest(page);
  await page.goto('/two-minute-lesson');
  const a = await now(page);
  await page.locator('#week button').first().click();
  const b = await now(page);
  expect(b.day < a.day).toBe(true);
  expect(b.title).not.toBe(a.title);
  await right(page);
  await expect(page.locator('#end')).toHaveText('Today’s lesson is still waiting for you.');
  expect((await now(page)).done).toEqual([b.day]);
});

test('every lesson can be finished, and each day has another one', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the lessons');
  test.slow();
  const { LESSONS, lessonOf } = await loadSrc('short-lessons-core.js');
  const day = i => new Date(Date.UTC(2026, 11, 25) + i * 86400000).toISOString().slice(0, 10);
  expect(new Set(LESSONS.map((_, i) => lessonOf(day(i)).title)).size).toBe(LESSONS.length);
  expect(lessonOf(day(LESSONS.length))).toBe(lessonOf(day(0)));
  expect(lessonOf(day(-1))).toBe(LESSONS.at(-1));
  await page.clock.install();
  await asGuest(page);
  await page.goto('/two-minute-lesson');
  for (let i = 0; i < LESSONS.length; i++) {
    await page.evaluate(d => window.__lesson.open(d), day(i));
    for (let n = 0; n < 8 && !await button(page, 'Play it again').count(); n++) {
      if (await button(page, 'Play it out').count()) await button(page, 'Play it out').click();
      else if ((await now(page)).live) await right(page);
      await page.clock.runFor(700);
    }
    await expect(button(page, 'Play it again'), LESSONS[i].title).toBeVisible();
  }
});

test('it fits a small phone, with the idea above the board', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await asGuest(page);
  await page.goto('/two-minute-lesson');
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(await page.evaluate(() => document.getElementById('idea').getBoundingClientRect().bottom < document.getElementById('board').getBoundingClientRect().top)).toBe(true);
});
