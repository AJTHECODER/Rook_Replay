// Draws the pictures of the opening screen (src/landing/club-school, club-play and club-other.webp) and the picture that shows
// when someone shares a link to the site (src/landing/og.jpg): the Classic pieces on the Club board. The rook is the symbol of
// CheckBlitz, so it is always the main piece. Not part of the build. To draw them again: node tools/club-pictures/draw.mjs,
// then the build. It needs the browser that the tests use.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const at = path => new URL('../../' + path, import.meta.url);
const { chromium } = createRequire(at('tests/'))('@playwright/test');
const data = (path, type) => `data:${type};base64,${fs.readFileSync(at(path)).toString('base64')}`;
const LIGHT = '#d9bd93', DARK = '#8a5638';

// A chess clock in the style of the Classic pieces: white with a black outline.
const mark = (x, k) => { const a = k * Math.PI / 6, r = k % 3 ? 12.6 : 11.2, p = d => `${x + Math.sin(a) * d} ${37.5 - Math.cos(a) * d}`; return `<path d="M${p(r)}L${p(13.5)}" stroke-width="${k % 3 ? .9 : 1.5}"/>`; };
const dial = x => `<circle cx="${x}" cy="37.5" r="15.5"/>${Array.from({ length: 12 }, (_, k) => mark(x, k)).join('')}`;
const CLOCK = `<svg viewBox="0 0 90 66"><g fill="#fff" stroke="#000" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
  <rect x="17" y="7" width="12" height="6" rx="1.5"/><path d="M23 13v5" stroke-width="4"/><rect x="61" y="3" width="12" height="6" rx="1.5"/><path d="M67 9v9" stroke-width="4"/>
  <path d="M8 62h12v-4H8zM70 62h12v-4H70z"/><rect x="3" y="17" width="84" height="41" rx="4"/><path d="M45 21v33"/>${dial(24)}${dial(66)}
  <path d="M24 37.5l-5.5-5M24 37.5l7.5-6.5M66 37.5l5.5-3.5M66 37.5l-2-10"/></g><circle cx="24" cy="37.5" r="1.7"/><circle cx="66" cy="37.5" r="1.7"/></svg>`;

// size: one square in pixels; x and y: the corner of the light square of the first piece; things: [what, column, row, how big].
const board = ({ size, x, y, fade, things }) => {
  let squares = '';
  for (let i = -3; i < 9; i++) for (let j = -3; j < 9; j++) squares += `<rect x="${x + i * size}" y="${y + j * size}" width="${size + .5}" height="${size + .5}" fill="${(i + j) & 1 ? DARK : LIGHT}"/>`;
  const thing = ([what, col, row, big = 1]) => { const w = size * big, inset = (size - w) / 2;
    return `<div class="thing" style="left:${x + col * size + inset}px;top:${y + row * size + inset}px;width:${w}px;filter:drop-shadow(0 ${size * .02}px ${size * .025}px #1a080580)">${what === 'clock' ? CLOCK : `<img src="${data(`public/pieces/cburnett/${what}.svg`, 'image/svg+xml')}">`}</div>`; };
  return `<svg class="all">${squares}</svg>${things.map(thing).join('')}<div class="all" style="background:radial-gradient(circle at 42% 26%, #ffe0a830 0, #0000 38%), radial-gradient(ellipse 78% 68% at 50% 33%, #0000 38%, ${fade}e8 100%)"></div>`;
};
const PICTURES = {
  'club-school.webp': { width: 960, height: 1122, html: board({ size: 420, x: 270, y: 190, fade: '#24121a', things: [['wR', 0, 0]] }) },
  'club-play.webp': { width: 960, height: 1122, html: board({ size: 330, x: 150, y: 240, fade: '#321722', things: [['wR', 0, 0], ['bR', 1, 0]] }) },
  'club-other.webp': { width: 960, height: 1122, html: board({ size: 330, x: 150, y: 240, fade: '#2b1a14', things: [['clock', .5, .18, 1.55]] }) },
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
