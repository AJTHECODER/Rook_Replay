// The picture at the end of "Your year in chess" (src/year.js), in the size and with the footer of the win picture, and
// the little stage that both the page and the picture show. Made in the browser; it goes nowhere until the player sends it.
import { SITE, W, H, loadImage, write } from './win-card.js';
import { pieceImg, pieceSource } from './style.js';

export const num = n => n.toLocaleString('en');
export const count = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;

// ------------------------------------------------------------ the stage, as [path, colour, opacity]
const oval = (x, y, a, b) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0z`;
const burst = (x, y, r, colour) => [10, 16].flatMap((n, ring) => Array.from({ length: n }, (_, i) => {
  const a = Math.PI * 2 * (i + ring / 2) / n, d = r * (ring ? 1 : .55);
  return [oval(+(x + Math.cos(a) * d).toFixed(1), +(y + Math.sin(a) * d).toFixed(1), ring ? 5 : 4, ring ? 5 : 4), colour, 1];
}));
// The round wooden stand the pieces are on, with a brass edge.
const STAGE = [
  [oval(0, 44, 214, 40), '#000000', .25],
  ['M-196 2V34C-196 60-108 78 0 78S196 60 196 34V2z', '#5e3524', 1], ['M60 75C140 70 196 55 196 34V2H60z', '#4a2819', 1],
  ['M-196 2V12C-196 38-108 56 0 56S196 38 196 12V2z', '#c9973f', 1], [oval(0, 2, 196, 44), '#a86f49', 1], [oval(0, 0, 178, 37), '#8a5638', 1],
];
export const FIREWORKS = [...burst(-196, -196, 48, '#dba85a'), ...burst(204, -218, 40, '#c4566e'), ...burst(-104, -262, 32, '#f3e7da')];
// Where 1, 2 or 3 pieces stand: [middle, size]. The last one stands in front.
const STAND = { 1: [[0, 190]], 2: [[-62, 150], [36, 180]], 3: [[-104, 130], [78, 140], [-12, 180]] };
const places = pieces => pieces.map((p, i) => { const [x, size] = STAND[pieces.length][i]; return { src: pieceImg('white', p), x: x - size / 2, y: 14 - size, size }; });

export const stageSvg = (pieces, party) => `<svg class="isle" viewBox="-260 ${party ? -310 : -205} 520 ${party ? 415 : 310}" aria-hidden="true">${[...STAGE, ...(party ? FIREWORKS : [])].map(([d, c, o]) => `<path d="${d}" fill="${c}"${o < 1 ? ` opacity="${o}"` : ''}/>`).join('')}${
  places(pieces).map(p => `<ellipse cx="${p.x + p.size / 2}" cy="8" rx="${p.size * .36}" ry="9" fill="#1a0a08" opacity=".25"/><image href="${p.src}" x="${p.x}" y="${p.y}" width="${p.size}" height="${p.size}"/>`).join('')}</svg>`;

// ------------------------------------------------------------ the picture
// d: { name, year, tiles: [[number, words], ...] (1 to 4), lines: [[words, name], ...] (0 to 2) }
const TILES = [['#dba85a', '#2a1410'], ['#f3e7da', '#3a1a24'], ['#8e2f4c', '#fdf1e2'], ['#4d2c38', '#f3e7da']];
export async function drawYearCard(d) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), X = 90, B = W - 2 * X, FOOT = 1180;
  const stand = places(['knight', 'king', 'queen']);
  const [icon, ...pieces] = await Promise.all([loadImage('/icons/icon-192.png'), ...stand.map(async p => loadImage(await pieceSource(p.src)))]);
  if (pieces.some(im => !im)) throw new Error('a piece could not be loaded');

  const room = g.createRadialGradient(W / 2, 420, 60, W / 2, 420, 900);
  room.addColorStop(0, '#6b2a3c'); room.addColorStop(1, '#24121a');
  g.fillStyle = room; g.fillRect(0, 0, W, FOOT);

  // The numbers, from the bottom up; the pieces get the room that is left.
  const rows = Math.ceil(d.tiles.length / 2), TILE = 150, LINE = 92, GAP = 22;
  let y = FOOT - 30 - rows * (TILE + GAP) - d.lines.length * (LINE + GAP) + GAP;
  const top = 236, k = Math.min(1.9, (y - 20 - top) / 385);
  g.save(); g.translate(W / 2, y - 20 - 78 * k); g.scale(k, k);
  for (const [path, colour, o] of [...STAGE, ...FIREWORKS]) { g.globalAlpha = o; g.fillStyle = colour; g.fill(new Path2D(path)); }
  g.globalAlpha = 1; g.imageSmoothingQuality = 'high';
  stand.forEach((p, i) => g.drawImage(pieces[i], p.x, p.y, p.size, p.size));
  g.restore();

  const box = (x, y, w, h, fill) => { g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.roundRect(x, y + 7, w, h, 14); g.fill(); g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill(); };
  g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  g.fillStyle = '#ffffff'; write(g, `${d.name}’s`, W / 2, 100, B, 700, 54);
  g.fillStyle = '#f0c983'; write(g, `${d.year} in chess`, W / 2, 200, B, 800, 104);
  d.tiles.forEach(([n, words], i) => {
    const wide = i === d.tiles.length - 1 && i % 2 === 0, w = wide ? B : (B - GAP) / 2, x = X + (i % 2) * (w + GAP), at = y + (i >> 1) * (TILE + GAP);
    box(x, at, w, TILE, TILES[i][0]);
    g.fillStyle = TILES[i][1]; write(g, num(n), x + w / 2, at + 86, w - 40, 800, 82); write(g, words, x + w / 2, at + 128, w - 40, 600, 32);
  });
  y += rows * (TILE + GAP);
  for (const [words, name] of d.lines) {
    box(X, y, B, LINE, '#fbf3e2');
    g.fillStyle = '#7a5a55'; write(g, words, W / 2, y + 34, B - 60, 600, 26); g.fillStyle = '#3a1a24'; write(g, name, W / 2, y + 74, B - 60, 800, 38);
    y += LINE + GAP;
  }

  // The site, as on the win picture.
  g.fillStyle = '#dba85a'; g.fillRect(0, FOOT, W, H - FOOT);
  const mid = (FOOT + H) / 2, size = 116, tx = icon ? X + size + 30 : X;
  if (icon) { g.save(); g.beginPath(); g.roundRect(X, mid - size / 2, size, size, 24); g.clip(); g.drawImage(icon, X, mid - size / 2, size, size); g.restore(); }
  g.textAlign = 'left'; g.fillStyle = '#2a1410'; write(g, SITE, tx, mid + 8, W - X - tx, 800, 70);
  write(g, 'Play chess and review your games for free', tx, mid + 52, W - X - tx, 600, 32);
  return c;
}
export const cardText = d => `My ${d.year} in chess: ${[...d.tiles.map(([n, words]) => `${num(n)} ${words}`), ...d.lines.map(([words, name]) => `${words.toLowerCase()} ${name}`)].join(', ')}. ♟ Play chess for free at https://${SITE}`;
