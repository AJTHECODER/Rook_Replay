// The video and GIF maker (/gif): both kinds of file are really made, opened and measured.
import { test, expect, newAccount } from './helpers.mjs';

// Castling on both sides, en passant and a promotion with check.
const GAME = '[White "Anna"]\n[Black "Ben"]\n[Result "1-0"]\n\n1. e4 Nf6 2. e5 d5 3. exd6 e6 4. Nf3 Bxd6 5. Be2 O-O 6. O-O b5 7. a4 bxa4 8. b3 axb3 9. cxb3 Bb7 10. d4 Qe7 11. d5 Rd8 12. dxe6 Bxh2+ 13. Nxh2 Rxd1 14. exf7+ Kh8 15. f8=Q+ Qxf8 16. Rxd1 1-0';

async function open(page, pgn = GAME) {
  await page.goto('/gif');
  await page.waitForFunction(() => window.__gifReady);
  if (pgn) { await page.fill('#pgn', pgn); await expect(page.locator('#info')).toContainText('Anna vs Ben'); await expect(page.locator('#example')).toBeHidden(); }
}
const finished = page => expect(page.locator('#result')).toBeVisible({ timeout: 45_000 });

test('a game becomes a video that plays, in both shapes', async ({ page }) => {
  test.setTimeout(120_000); // Safari's engine makes these videos without a video chip, so only the last moves are used
  await open(page);
  await expect(page.locator('#make-video')).toBeEnabled();
  await page.fill('#from', '14');
  await page.locator('#from').blur();
  for (const [shape, h] of [['tall', 1920], ['post', 1350]]) {
    await page.locator(`.shape:has([value=${shape}])`).click();
    await expect.poll(() => page.locator('#stage').evaluate(c => Math.round(1080 * c.height / c.width / 10))).toBe(h / 10);
    await page.click('#make-video');
    await finished(page);
    await expect.poll(() => page.locator('#video').evaluate(v => [v.videoWidth, v.videoHeight, v.error])).toEqual([1080, h, null]);
    // Safari's engine can know the size of a video a moment before its length.
    await expect.poll(() => page.locator('#video').evaluate(v => v.duration)).toBeGreaterThan(7);
    const [length, said] = await page.evaluate(() => [document.getElementById('video').duration, document.getElementById('facts').textContent]);
    expect(said).toContain(`0:${String(Math.round(length)).padStart(2, '0')} long`);
    await expect(page.locator('#dl')).toHaveAttribute('download', 'Anna-vs-Ben.mp4');
    await page.click('#again');
    await expect(page.locator('#preview')).toBeVisible();
  }
});

// How many pictures the MP4 file holds, and how long it is: the number of sizes in its "stsz" list.
const pictures = page => page.evaluate(async () => {
  const b = new Uint8Array(await (await fetch(document.getElementById('dl').href)).arrayBuffer()), v = new DataView(b.buffer);
  for (let i = 0; i < b.length - 16; i++) if (v.getUint32(i) === 0x7374737a) return v.getUint32(i + 12) / document.getElementById('video').duration;
});

test('a video has 60 pictures in every second, and can be 4K', async ({ page }) => {
  await open(page);
  await page.locator('.shape:has([value=post])').click();
  await page.fill('#from', '16'); await page.locator('#from').blur();
  await page.click('#make-video'); await finished(page);
  await expect.poll(() => page.locator('#video').evaluate(v => v.duration)).toBeGreaterThan(2);
  expect(Math.abs(await pictures(page) - 60)).toBeLessThan(1);
  await page.click('#again');
  await page.selectOption('#video-size', '4k');
  await page.click('#make-video'); await finished(page);
  await expect.poll(() => page.locator('#video').evaluate(v => [v.videoWidth, v.videoHeight])).toEqual([2160, 2700]);
  await expect(page.locator('#msg')).toHaveText('');
});

// On some computers the encoder read a canvas before the graphics chip had finished it: black blocks in single pictures.
// Here every canvas that is handed over directly is black, so the video is only right when it is made from finished pixels.
test('a video is made from finished pixels, not from a canvas that may not be ready', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = VideoFrame;
    window.VideoFrame = class extends Real {
      constructor(source, init) {
        if (source instanceof HTMLCanvasElement) { const c = document.createElement('canvas'); c.width = source.width; c.height = source.height; c.getContext('2d').fillRect(0, 0, c.width, c.height); source = c; }
        super(source, init);
      }
    };
  });
  await open(page);
  await page.locator('.shape:has([value=post])').click();
  await page.fill('#from', '16'); await page.locator('#from').blur();
  await page.click('#make-video'); await finished(page);
  // The white pieces and light squares make the picture bright.
  await expect.poll(() => page.locator('#video').evaluate(v => {
    const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 40, 40);
    return Math.max(...x.getImageData(0, 0, 40, 40).data.filter((_, i) => i % 4 !== 3));
  })).toBeGreaterThan(150);
});

test('a device that says it can make 4K, but can’t, makes Full HD and says so', async ({ page }) => {
  await page.addInitScript(() => {
    const real = VideoEncoder.prototype.configure;
    VideoEncoder.prototype.configure = function (c) { if (c.width > 1080) throw new Error('too big'); return real.call(this, c); };
  });
  await open(page);
  await page.fill('#from', '16'); await page.locator('#from').blur();
  await page.selectOption('#video-size', '4k');
  await page.click('#make-video'); await finished(page);
  await expect.poll(() => page.locator('#video').evaluate(v => v.videoWidth)).toBe(1080);
  await expect(page.locator('#msg')).toContainText('this one is Full HD');
});

test('the evaluation bar stands left of the board and fills from White’s side', async ({ page }) => {
  const fens = ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'];
  await page.addInitScript(fens => localStorage.setItem('cb-gif-review', JSON.stringify({ v: 1, t: Date.now(), white: 'Anna', black: 'Ben', result: '', flip: false,
    fens, last: ['e2e4'], labels: ['1. e4'], sans: ['e4'], cls: ['best'], evals: [{ w: 80, txt: '+3.8' }, { w: 80, txt: '+3.8' }] })), fens);
  await page.goto('/gif?from=review');
  await page.waitForFunction(() => window.__gifReady);
  // How light the bar is at 10%, 40% and 90% of the board's height, from the top.
  const bar = () => page.evaluate(() => {
    const c = document.getElementById('stage'), x = c.getContext('2d'), k = c.width / 1080;
    return [0.1, 0.4, 0.9].map(p => x.getImageData(Math.round(40 * k), Math.round((394 + 912 * p) * k), 1, 1).data[0] > 128);
  });
  await expect.poll(bar).toEqual([false, true, true]);
  await page.locator('#flip').check();
  await expect.poll(bar).toEqual([true, true, false]);
});

test('a game becomes a GIF, and its pictures add up to the right time', async ({ page }) => {
  await open(page);
  await page.selectOption('#size', '480');
  await page.click('#make');
  await finished(page);
  expect(await page.locator('#gif-img').evaluate(i => [i.naturalWidth, i.naturalHeight])).toEqual([480, 853]);
  const gif = await page.evaluate(async () => {
    const b = new Uint8Array(await (await fetch(document.getElementById('dl').href)).arrayBuffer());
    let time = 0, pictures = 0; // every picture starts with 21 F9 04, flags, time in 1/100 s
    for (let i = 0; i < b.length - 8; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4 && b[i + 7] === 0 && b[i + 8] === 0x2c) { time += b[i + 4] | b[i + 5] << 8; pictures++; }
    return { time, pictures, head: String.fromCharCode(...b.slice(0, 6)) };
  });
  expect(gif.head).toBe('GIF89a');
  expect(gif.pictures).toBeGreaterThan(200);
  // 1.2 seconds for the start and each of the 31 moves; the last one ends with the result and a rest.
  expect(Math.abs(gif.time / 100 - (1.2 * 31 + 0.62 + 0.7 + 3))).toBeLessThan(0.5);
});

test('without a game there is an example, and making a file asks for a game', async ({ page }) => {
  await open(page, null);
  await expect(page.locator('#example')).toBeVisible();
  await page.click('#make-video');
  await expect(page.locator('#msg')).toContainText('Paste a game first');
  await page.fill('#pgn', '1. e4 e5 2. Qh8');
  await expect(page.locator('#info')).toContainText('stops at “Qh8”');
});

test('making a file can be stopped', async ({ page }) => {
  await open(page);
  await page.click('#make');
  await page.click('#stop');
  await expect(page.locator('#bar')).toBeHidden();
  await expect(page.locator('#make')).toBeEnabled();
  await expect(page.locator('#preview')).toBeVisible();
});

test.describe('in a browser without a video encoder', () => {
  test('the page says so and still makes GIFs', async ({ page }) => {
    await page.addInitScript(() => { delete window.VideoEncoder; });
    await open(page);
    await expect(page.locator('#no-video')).toBeVisible();
    await expect(page.locator('#make-video')).toBeDisabled();
    await page.selectOption('#size', '480'); await page.fill('#from', '15');
    await page.click('#make');
    await finished(page);
    await expect(page.locator('#make-video')).toBeDisabled();
  });
});

test.describe('3 GIFs and videos a day without Pro', () => {
  const small = async page => { await page.selectOption('#size', '480'); await page.fill('#from', '16'); await page.locator('#from').blur(); };
  const gif = async page => { await page.click('#make'); await finished(page); };
  const left = page => page.locator('#left');
  // Three different files, then a fourth.
  async function useAll(page) {
    await expect(left(page)).toHaveText('3 of today’s 3 free GIFs and videos left.');
    await page.click('#make'); await page.click('#stop'); // a file that is stopped doesn't count
    await expect(page.locator('#make')).toBeEnabled();
    await expect(left(page)).toHaveText(/^3 of/);
    await small(page);
    await gif(page);
    await expect(left(page)).toHaveText(/^2 of/);
    await gif(page); // exactly the same one again is free
    await expect(left(page)).toHaveText(/^2 of/);
    await page.selectOption('#speed', '800'); await gif(page);
    await expect(left(page)).toHaveText(/^1 of/);
    await page.selectOption('#speed', '500'); await gif(page);
    await expect(left(page)).toBeHidden();
    await expect(page.locator('#limit-box')).toContainText('You’ve used today’s 3');
    await page.click('#again'); await page.selectOption('#speed', '2000');
    await page.click('#make');
    await expect(page.locator('#limit-pop')).toContainText('You’ve used today’s 3');
    await page.locator('#limit-pop .shut').click();
    await expect(page.locator('#make')).toBeEnabled();
    await expect(page.locator('#result')).toBeHidden();
    await page.reload(); await page.waitForFunction(() => window.__gifReady);
    await expect(page.locator('#limit-box')).toContainText('You’ve used today’s 3');
  }
  test('a visitor', async ({ page }) => {
    await open(page); await useAll(page);
    await open(page); await small(page); await page.selectOption('#speed', '2000');
    await page.click('#make');
    await expect(page.locator('#limit-pop')).toContainText('New accounts get ⭐ Pro free for 7 days');
  });
  test('a free account, and the Pro page shows the same count', async ({ page }) => {
    await newAccount(page, { free: true });
    await open(page); await useAll(page);
    await expect(page.locator('#limit-box')).toContainText(/They reset at (midnight|\d+:\d\d)/);
    await page.goto('/pro');
    await expect(page.locator('#me-used .u', { hasText: 'GIFs and videos left today' })).toContainText('0 / 3');
  });
  test('Pro has no limit', async ({ page }) => {
    await newAccount(page);
    await open(page); await small(page);
    for (const s of ['500', '800', '1200', '2000']) { await page.selectOption('#speed', s); await gif(page); }
    await expect(left(page)).toBeHidden();
    await expect(page.locator('#limit-box')).toBeEmpty();
  });
});
