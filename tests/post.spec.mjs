// The puzzle to post on YouTube (/admin/puzzle), and the links in those posts, which open the puzzle of that day.
import { readFileSync } from 'node:fs';
import { test, expect, newAccount, asGuest } from './helpers.mjs';
import { addDays, dayKey } from '../src/daily.js';

const FACTS = JSON.parse(readFileSync(new URL('../src/daily-facts.json', import.meta.url), 'utf8'));
const shown = page => page.evaluate(() => window.__pz && window.__pz.P && window.__pz.P.id);
async function solve(page) {
  await page.evaluate(async () => {
    const Z = window.__pz;
    while (!Z.P.done) { if (Z.P.idx % 2) await Z.tryMove(Z.solutionMove()); await new Promise(r => setTimeout(r, 60)); }
  });
}

// These links are already on YouTube: if this fails, a change to the puzzle files or to src/daily.js broke them.
test('a day keeps its puzzle', async ({ page }) => {
  expect([FACTS['2026-12-24'].id, FACTS['2026-12-25'].id]).toEqual(['3Ygqm', '1nv9d']);
  await asGuest(page);
  await page.goto('/puzzles');
  // Every checked day still has the puzzle that was checked.
  const { puzzleOf } = await import('../src/daily.js'), files = {};
  const load = async b => files[b] ||= (await (await page.request.get(`/data/puzzles/r${b}.json`)).json()).map(p => ({ id: p[0], moves: p[2].split(' ') }));
  const wrong = []; for (const d of Object.keys(FACTS)) if ((await puzzleOf(d, load)).id !== FACTS[d].id) wrong.push(d);
  expect(wrong, 'run tools/check-daily.mjs for these days').toEqual([]);
  // The box for other websites shows the same puzzle as the Puzzles page.
  await page.goto('/puzzles?mode=daily');
  await expect.poll(() => shown(page)).toBeTruthy();
  const today = await shown(page);
  await page.goto('/embed/daily');
  await expect.poll(() => page.evaluate(() => window.__embed && window.__embed.id)).toBe(today);
});

test('a link to an earlier day works without an account and does not count for the streak', async ({ page }) => {
  await page.goto('/puzzles?day=2026-12-02');
  await expect.poll(() => shown(page)).toBe(FACTS['2026-12-02'].id);
  await expect(page.locator('#daily-date')).toContainText('2026');
  await solve(page);
  await expect(page.locator('#status-text')).toContainText('Puzzle solved');
  await expect(page.locator('#daily-streak')).toContainText('Start a streak');
  expect(await page.evaluate(() => localStorage.getItem('rook-replay-daily'))).toBe(null);
  await page.getByRole('button', { name: 'Today’s puzzle →' }).click();
  const { puzzleOf } = await import('../src/daily.js');
  const load = async b => (await (await page.request.get(`/data/puzzles/r${b}.json`)).json()).map(p => ({ id: p[0], moves: p[2].split(' ') }));
  await expect.poll(() => shown(page)).toBe((await puzzleOf(await page.evaluate(() => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); }), load)).id);
  await expect.poll(() => page.evaluate(() => window.__pz.P.idx)).toBe(1);
  await solve(page);
  await expect(page.locator('#daily-streak')).toContainText('1-day streak');
});

test('a day that has not begun, or is not a day, opens today’s puzzle', async ({ page }) => {
  await page.goto('/puzzles?mode=daily');
  await expect.poll(() => shown(page)).toBeTruthy();
  const today = await shown(page);
  for (const day of [addDays(dayKey(), 3), '2026-02-31', 'x']) {
    await page.goto('/puzzles?day=' + day);
    await expect.poll(() => shown(page), day).toBe(today);
  }
});

test('the owner gets a picture, a text with the link, and the answer from the day before', async ({ page }) => {
  await newAccount(page, { admin: true });
  await page.goto('/admin');
  await page.waitForLoadState('networkidle'); // in Safari, leaving while the page still loads counts as a problem
  await page.getByRole('link', { name: 'Puzzle to post' }).click();
  await expect(page).toHaveURL(/\/admin\/puzzle/);
  await page.waitForLoadState('networkidle');
  await page.goto('/admin/puzzle?day=2026-12-24');
  const puzzle = page.locator('#puzzle'), answer = page.locator('#answer');
  await expect(answer.getByRole('button', { name: 'Save picture' })).toBeEnabled();
  for (const box of [puzzle, answer]) expect(await box.locator('img').evaluate(i => [i.naturalWidth, i.naturalHeight])).toEqual([1080, 1080]);
  await expect(puzzle.locator('textarea')).toHaveValue(/^One move wins for Black\. Every other move throws it away\.\n\nBlack to move\.[^]*https:\/\/checkblitz\.com\/puzzles\?day=2026-12-24\n/);
  await expect(answer.locator('textarea')).toHaveValue(/^Yesterday's answer: 1\.\.\.Bd2\+ 2\.Kc4 Rb4#\n\nThat is checkmate\./);
  await expect(page.locator('#unchecked')).toBeHidden();
  const [file] = await Promise.all([page.waitForEvent('download'), puzzle.getByRole('button', { name: 'Save picture' }).click()]);
  expect(file.suggestedFilename()).toBe('checkblitz-puzzle-2026-12-24.png');
  await page.locator('#prev').click();
  await expect(puzzle.locator('textarea')).toHaveValue(/Black has a mate in 2\. Can you find it\?[^]*day=2026-12-23/);
});

test('a puzzle that was not checked gets a text without a claim', async ({ page }) => {
  await newAccount(page, { admin: true });
  await page.goto('/admin/puzzle?day=2035-06-01');
  await expect(page.locator('#unchecked')).toBeVisible();
  await expect(page.locator('#puzzle textarea')).toHaveValue(/^(White|Black) to move\. Can you find the best move\?\n\nWrite your answer/);
});
