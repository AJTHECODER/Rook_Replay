// Draws the icons of the site (src/icons): the browser tab, the installed app and the shortcut on a home screen. They show the
// same picture as the opening screen: the Classic white rook on a light square of the Club board. Not part of the build.
// To draw them again: node tools/club-pictures/icons.mjs, then the build, which gives changed icons a new address.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const at = path => new URL('../../' + path, import.meta.url);
const { chromium } = createRequire(at('tests/'))('@playwright/test');
const LIGHT = '#d9bd93', DARK = '#8a5638';
const rook = fs.readFileSync(at('public/pieces/cburnett/wR.svg'), 'utf8').replace(/<\/?svg[^>]*>/g, '');

// On a canvas of 1000. square: one square of the board; scale: how big the rook is (30 units high, 27 wide); line: its outline.
const picture = ({ square, scale, line = 1.5 }) => {
  let squares = '';
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) squares += `<rect x="${500 + (i - .5) * square}" y="${500 + (j - .5) * square}" width="${square + 1}" height="${square + 1}" fill="${(i + j) & 1 ? DARK : LIGHT}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><defs>
<radialGradient id="lamp" cx=".42" cy=".28" r=".5"><stop stop-color="#ffe0a8" stop-opacity=".25"/><stop offset="1" stop-color="#ffe0a8" stop-opacity="0"/></radialGradient>
<radialGradient id="edge" cx=".5" cy=".46" r=".72"><stop offset=".5" stop-color="#24121a" stop-opacity="0"/><stop offset="1" stop-color="#24121a" stop-opacity=".8"/></radialGradient></defs>
${squares}<path d="M0 0h1000v1000H0z" fill="url(#lamp)"/><path d="M0 0h1000v1000H0z" fill="url(#edge)"/>
<g transform="translate(500 500) scale(${scale}) translate(-22.5 -24)"><path transform="translate(0 .8)" d="M9 39h27v-3l-3.5-4L31 17l3-3V9H11v5l3 3v15l-3.500 4z" fill="#1a0805" stroke="#1a0805" stroke-width="2" opacity=".4"/>${rook.replace('stroke-width="1.5"', `stroke-width="${line}"`)}</g></svg>`;
};
const FULL = picture({ square: 800, scale: 23 });
// Phones cut this one into a circle or another shape, so the rook stays well inside.
const MASKABLE = picture({ square: 700, scale: 18.5 });
// In a browser tab it is 16 to 32 pixels: a bigger rook with a thicker outline.
const SMALL = picture({ square: 900, scale: 28, line: 2.1 });
const ICONS = [
  ['favicon-32.png', 32, SMALL, .18],
  ['icon-192.png', 192, FULL, .2],
  ['icon-512.png', 512, FULL, .2],
  ['icon-maskable-512.png', 512, MASKABLE, 0],
  ['apple-touch-icon.png', 180, FULL, 0], // an iPhone rounds the corners itself
];
const browser = await chromium.launch(process.env.CH ? { executablePath: process.env.CH } : {});
const page = await browser.newPage();
const draw = async (file, size, svg, corner) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body { margin:0; background:none; } img { display:block; width:100%; border-radius:${corner * 100}%; }</style><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`);
  await page.evaluate(() => document.images[0].decode());
  await page.screenshot({ path: file, omitBackground: true });
};
for (const [name, size, svg, corner] of ICONS) await draw(at('src/icons/' + name).pathname, size, svg, corner);
// The same picture for a channel or profile, on request: node tools/club-pictures/icons.mjs <folder>
if (process.argv[2]) {
  const big = picture({ square: 760, scale: 21 });
  await draw(process.argv[2] + '/upload.png', 1000, big, 0);
  await draw(process.argv[2] + '/round.png', 1000, big, .5);
}
await browser.close();
