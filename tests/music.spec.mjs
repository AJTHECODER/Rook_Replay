// The music button on the opening screen (src/home-music.js).
import { test, expect, asGuest } from './helpers.mjs';

const music = page => page.getByRole('button', { name: 'Music' });
// Notes every tune that starts and stops, and every time the file is fetched.
async function listen(page) {
  const fetched = [];
  page.on('request', r => { if (r.url().includes('/data/music/')) fetched.push(r.url()); });
  await page.addInitScript(() => {
    window.played = [];
    const { start, stop } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...a) { played.push({ loop: this.loop, from: this.loopStart, to: this.loopEnd, length: this.buffer.duration }); return start.apply(this, a); };
    AudioBufferSourceNode.prototype.stop = function (...a) { played.push('stop'); return stop.apply(this, a); };
  });
  return { fetched, played: () => page.evaluate(() => window.played) };
}

for (const who of ['visitor', 'guest']) test(`the music is off until a ${who} turns it on, and the choice is kept`, async ({ page }) => {
  if (who === 'guest') await asGuest(page);
  const heard = await listen(page);
  await page.goto('/');
  await expect(music(page)).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('heading', { name: 'What do you want to do?' }).click();
  await page.waitForTimeout(500); // time to do something it shouldn’t
  expect(heard.fetched).toEqual([]);
  await music(page).click();
  await expect(music(page)).toHaveAttribute('aria-pressed', 'true');
  const [tune] = await heard.played();
  expect(tune.loop).toBe(true);
  // The loop lies inside the file, away from its edges, so there is no gap.
  expect(tune.from).toBeGreaterThan(0.1);
  expect(tune.length - tune.to).toBeGreaterThan(0.1);
  expect(tune.length - tune.to).toBeLessThan(0.5);
  // Next time it plays again, at the latest from the first tap.
  await page.reload();
  await page.getByRole('heading', { name: 'What do you want to do?' }).click();
  await expect(music(page)).toHaveAttribute('aria-pressed', 'true');
  await music(page).click();
  await expect(music(page)).toHaveAttribute('aria-pressed', 'false');
  expect((await heard.played()).at(-1)).toBe('stop');
  await page.reload();
  await page.getByRole('heading', { name: 'What do you want to do?' }).click();
  await page.waitForTimeout(500); // time to do something it shouldn’t
  await expect(music(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await heard.played()).toEqual([]);
});

for (const [w, h] of [[1366, 650], [820, 1100], [390, 700], [390, 844], [360, 640]]) test(`the music button covers nothing on a ${w} x ${h} screen`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/');
  await expect(music(page)).toBeInViewport({ ratio: 1 });
  const covered = await page.evaluate(() => {
    const m = document.getElementById('music').getBoundingClientRect();
    const words = document.createRange(); words.selectNodeContents(document.querySelector('.choose > h1'));
    return [['title', words], ...[...document.querySelectorAll('.say, #boat, .cb-langs, .choose > .note')].map(e => [e.id || e.className, e])]
      .filter(([, e]) => { const r = e.getBoundingClientRect(); return r.width && m.left < r.right && m.right > r.left && m.top < r.bottom && m.bottom > r.top; }).map(([n]) => n);
  });
  expect(covered).toEqual([]);
});
