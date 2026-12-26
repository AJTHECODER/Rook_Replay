// The music and the speaker button at the top of the pages (src/music.js).
import { test, expect, asGuest, newAccount } from './helpers.mjs';

const speaker = page => page.getByRole('button', { name: 'Music', exact: true });
const plays = (page, yes) => expect(speaker(page)).toHaveAttribute('aria-pressed', String(yes));
const all = page => page.locator('#music-all');
const tapPage = page => page.mouse.click(3, 300);
// Notes every tune that starts, and every time the file is fetched.
async function listen(page) {
  const fetched = [];
  page.on('request', r => { if (r.url().includes('/data/music/')) fetched.push(r.url()); });
  await page.addInitScript(() => {
    window.played = [];
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when, at) { if (this.loop) played.push({ at, from: this.loopStart, to: this.loopEnd, length: this.buffer.duration }); return start.call(this, when, at); };
  });
  return { fetched, played: () => page.evaluate(() => window.played) };
}
const quietFor = async page => { await page.waitForTimeout(500); await plays(page, false); }; // time to do something it shouldn’t

for (const who of ['visitor', 'guest']) test(`the music plays from the first tap of a ${who}, and the speaker turns it off for good`, async ({ page }) => {
  if (who === 'guest') await asGuest(page);
  const heard = await listen(page);
  await page.goto('/');
  await tapPage(page);
  await plays(page, true);
  // The loop lies inside the file, away from its edges, so there is no gap.
  const [tune] = await heard.played();
  expect(tune.from).toBeGreaterThan(0.1);
  expect(tune.length - tune.to).toBeGreaterThan(0.1);
  expect(tune.length - tune.to).toBeLessThan(0.5);
  await speaker(page).click();
  await plays(page, false);
  heard.fetched.length = 0;
  await page.reload();
  await tapPage(page);
  await quietFor(page);
  expect(heard.fetched).toEqual([]);
  await speaker(page).click();
  await plays(page, true);
});

test('quieter, louder and the slider are kept', async ({ page }) => {
  await page.goto('/');
  await speaker(page).click();
  const slider = page.getByRole('slider', { name: 'Music volume' });
  await expect(slider).toHaveValue('60');
  await page.getByRole('button', { name: 'Quieter' }).click();
  await page.getByRole('button', { name: 'Quieter' }).click();
  await page.getByRole('button', { name: 'Louder' }).click();
  await expect(slider).toHaveValue('50');
  await slider.fill('15');
  await tapPage(page);
  await expect(slider).toBeHidden();
  await page.reload();
  await speaker(page).click();
  await expect(slider).toHaveValue('15');
});

test('the music goes on from page to page, and is quiet during games and puzzles', async ({ page }) => {
  await asGuest(page);
  const heard = await listen(page);
  await page.goto('/playing');
  await tapPage(page);
  await plays(page, true);
  await page.waitForTimeout(1200);
  await page.goto('/learning');
  await tapPage(page);
  await plays(page, true);
  expect((await heard.played())[0].at).toBeGreaterThan(1); // not from the beginning again
  for (const quiet of ['/board', '/puzzles', '/lessons', '/won-game', '/two-minute-lesson']) {
    await page.goto(quiet);
    await tapPage(page);
    await quietFor(page);
  }
  // Someone who wants it there anyway presses the speaker: for this page, or for all of them.
  await speaker(page).click();
  await plays(page, true);
  await page.goto('/board');
  await tapPage(page);
  await quietFor(page);
  await speaker(page).click();
  await all(page).check();
  await page.goto('/puzzles');
  await tapPage(page);
  await plays(page, true);
  await speaker(page).click();
  await plays(page, false);
});

test('"Play music all the time" is in Settings', async ({ page }) => {
  await newAccount(page);
  await page.goto('/settings');
  await page.getByRole('checkbox', { name: 'Play music all the time' }).check();
  await page.goto('/board');
  await tapPage(page);
  await plays(page, true);
  await page.goto('/settings');
  await expect(page.locator('#m-all')).toBeChecked();
  await page.locator('#m-all').uncheck();
  await page.goto('/board');
  await tapPage(page);
  await quietFor(page);
});

test('the music waits while the first puzzle is open', async ({ page }) => {
  await page.goto('/');
  await tapPage(page);
  await plays(page, true);
  await page.getByRole('button', { name: 'Try a quick puzzle' }).click();
  await plays(page, false);
  await page.getByRole('button', { name: 'Not now' }).click();
  await plays(page, true);
});

for (const lang of ['en', 'hi', 'ta', 'de', 'it']) for (const w of [320, 360, 1280]) test(`the speaker fits in the bar at ${w} px (${lang})`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 640 });
  await page.goto('/?lang=' + lang);
  const btn = page.locator('#music-btn');
  await btn.click();
  await expect(page.locator('#music-panel')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.top .btn')).toBeInViewport({ ratio: 1 });
  await asGuest(page);
  await page.goto('/playing');
  await expect(btn).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#nv-user')).toBeInViewport({ ratio: 1 });
  const apart = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return [r('#music-btn').left - r('.nv-switch').right, r('#nv-user').left - r('#music-btn').right]; });
  for (const gap of apart) expect(gap).toBeGreaterThanOrEqual(0);
  await btn.click();
  await expect(page.locator('#music-panel')).toBeInViewport({ ratio: 1 });
});
