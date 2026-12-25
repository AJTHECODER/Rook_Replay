// Draws the pictures of the opening screen (src/landing/club-school and club-play.webp, and the same for phones) and the picture that shows
// when someone shares a link to the site (src/landing/og.jpg): the Classic pieces on the Club board. The rook is the symbol of
// CheckBlitz, so it is always the main piece. Not part of the build. To draw them again: node tools/club-pictures/draw.mjs,
// then the build. It needs the browser that the tests use.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const at = path => new URL('../../' + path, import.meta.url);
const { chromium } = createRequire(at('tests/'))('@playwright/test');
const data = (path, type) => `data:${type};base64,${fs.readFileSync(at(path)).toString('base64')}`;
const LIGHT = '#d9bd93', DARK = '#8a5638';

// size: one square in pixels; x and y: the corner of the light square of the first piece; things: [piece, column, row].
const board = ({ size, x, y, fade, things }) => {
  let squares = '';
  for (let i = -3; i < 9; i++) for (let j = -3; j < 9; j++) squares += `<rect x="${x + i * size}" y="${y + j * size}" width="${size + .5}" height="${size + .5}" fill="${(i + j) & 1 ? DARK : LIGHT}"/>`;
  const thing = ([piece, col, row]) =>
    `<div class="thing" style="left:${x + col * size}px;top:${y + row * size}px;width:${size}px;filter:drop-shadow(0 ${size * .02}px ${size * .025}px #1a080580)"><img src="${data(`public/pieces/cburnett/${piece}.svg`, 'image/svg+xml')}"></div>`;
  return `<svg class="all">${squares}</svg>${things.map(thing).join('')}<div class="all" style="background:radial-gradient(circle at 42% 26%, #ffe0a830 0, #0000 38%), radial-gradient(ellipse 78% 68% at 50% 33%, #0000 38%, ${fade}e8 100%)"></div>`;
};
const PICTURES = {
  // On a low screen the top of these two is cut off, and the words stand on the lower part: the rooks stay clear of both.
  'club-school.webp': { width: 1500, height: 860, html: board({ size: 420, x: 540, y: 295, fade: '#24121a', things: [['wR', 0, 0]] }) },
  'club-play.webp': { width: 1500, height: 860, html: board({ size: 380, x: 370, y: 315, fade: '#321722', things: [['wR', 0, 0], ['bR', 1, 0]] }) },
  // On a phone the picture is narrow, so the rooks of Just play stand one above the other.
  'club-school-phone.webp': { width: 960, height: 1122, html: board({ size: 420, x: 270, y: 190, fade: '#24121a', things: [['wR', 0, 0]] }) },
  'club-play-phone.webp': { width: 720, height: 1122, html: board({ size: 380, x: 170, y: 570, fade: '#321722', things: [['wR', 0, 0], ['bR', 0, -1]] }) },
  // Next to the log-in form, and above it on a phone.
  'club-login.webp': { width: 960, height: 1280, html: board({ size: 440, x: 260, y: 400, fade: '#24121a', things: [['wR', 0, 0]] }) },
  'club-login-phone.webp': { width: 1000, height: 260, html: board({ size: 220, x: 390, y: 16, fade: '#24121a', things: [['wR', 0, 0], ['bR', 1, 0], ['bR', -1, 0]] }) },
  'og.jpg': { width: 1200, height: 630, html: `<div style="position:absolute;left:560px;top:0;width:640px;height:630px;overflow:hidden">${board({ size: 270, x: 70, y: 180, fade: '#24121a', things: [['wR', 0, 0], ['bR', 1, 0]] })}</div>
    <div class="all" style="background:linear-gradient(90deg, #24121a 47%, #24121a00 62%)"></div>
    <div style="position:absolute;left:70px;top:70px;display:flex;align-items:center;gap:14px;font:36px Head"><img src="${data('src/icons/icon-192.png', 'image/png')}" style="width:54px;border-radius:10px">CheckBlitz</div>
    <h1 style="position:absolute;left:70px;top:200px;margin:0;font:86px/1.05 Head">Learn chess<br>by playing it</h1>
    <p style="position:absolute;left:70px;top:420px;margin:0;color:#dba85a;font:500 30px/1.4 Body">Training, puzzles, bots and friends.</p>` },
};
const fonts = [['Head', 'gloock', 400], ['Body', 'hanken-grotesk', '100 900']].map(([name, file, weight]) => `@font-face { font-family:${name}; font-weight:${weight}; src:url(${data(`src/fonts/${file}.woff2`, 'font/woff2')}); }`).join(' ');
const browser = await chromium.launch(process.env.CH ? { executablePath: process.env.CH } : {});
const page = await browser.newPage();
for (const [name, { width, height, html }] of Object.entries(PICTURES)) {
  if (process.argv[2] && !name.startsWith(process.argv[2])) continue; // node tools/club-pictures/draw.mjs club-login: only those
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>${fonts} body { margin:0; overflow:hidden; background:#24121a; color:#f8ecdc; } .all { position:absolute; inset:0; width:100%; height:100%; } .thing { position:absolute; } .thing > * { display:block; width:100%; }</style>${html}`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
  const shot = (await page.screenshot()).toString('base64');
  const saved = await page.evaluate(async ([shot, type]) => {
    const picture = new Image(); picture.src = 'data:image/png;base64,' + shot; await picture.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: picture.width, height: picture.height });
    canvas.getContext('2d').drawImage(picture, 0, 0);
    return canvas.toDataURL(type, .9);
  }, [shot, name.endsWith('.jpg') ? 'image/jpeg' : 'image/webp']);
  fs.writeFileSync(at('src/landing/' + name), Buffer.from(saved.split(',')[1], 'base64'));
}
await browser.close();
