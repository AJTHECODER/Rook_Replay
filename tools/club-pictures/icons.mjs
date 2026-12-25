// Draws the icons of the site (src/icons): the browser tab, the installed app and the shortcut on a home screen: a cream rook on
// a green board, Ganesh's choice. Not part of the build.
// To draw them again: node tools/club-pictures/icons.mjs, then the build, which gives changed icons a new address.
import { createRequire } from 'node:module';
const at = path => new URL('../../' + path, import.meta.url);
const { chromium } = createRequire(at('tests/'))('@playwright/test');
const ROOK = 'M330 190h80q15 0 15 15v60h20v-60q0-15 15-15h80q15 0 15 15v60h20v-60q0-15 15-15h80q15 0 15 15v105q0 15-15 15h-20l-30 48v252l45 55h22q15 0 15 15v35h9q15 0 15 15v50q0 15-15 15H293q-15 0-15-15v-50q0-15 15-15h9v-35q0-15 15-15h22l45-55V373l-30-48h-24q-15 0-15-15V205q0-15 15-15z';

// On a canvas of 1000. scale: how big the rook is (1 is 610 high).
const picture = scale => {
  let squares = '';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) squares += `<rect x="${i * 250}" y="${j * 250}" width="251" height="251" fill="${(i + j) & 1 ? '#547548' : '#3b4a3c'}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><defs>
<radialGradient id="edge" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#1d2024" stop-opacity="0"/><stop offset="1" stop-color="#1d2024" stop-opacity=".95"/></radialGradient></defs>
${squares}<path d="M0 0h1000v1000H0z" fill="url(#edge)"/>
<g transform="translate(500 500) scale(${scale}) translate(-500 -508)"><path d="${ROOK}" transform="translate(12 20)" fill="#1c2a1c" opacity=".7"/><path d="${ROOK}" fill="#eeeed2"/></g></svg>`;
};
const FULL = picture(1.06);
// Phones cut this one into a circle or another shape, so the rook stays well inside.
const MASKABLE = picture(.95);
// In a browser tab it is 16 to 32 pixels: a bigger rook.
const SMALL = picture(1.32);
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
  await draw(process.argv[2] + '/upload.png', 1000, FULL, 0);
  await draw(process.argv[2] + '/round.png', 1000, FULL, .5);
}
await browser.close();
