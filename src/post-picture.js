// The pictures of the puzzle to post (/admin/puzzle): 1080 × 1080, because YouTube shows pictures in posts as squares.
// Always the Islands board and pieces, whatever the owner plays with, so every post looks like CheckBlitz.
import PIECES from './pieces-islands.json';
import { hook } from './post-text.js';

const S = 1080, B = 752, X = (S - B) / 2, Y = 218, Q = B / 8;
const HEAD = '"Baloo 2", Nunito, system-ui, sans-serif';
const DAY = { sky: ['#8fd8ea', '#dcf4ee'], sea: ['#5fc9d2', '#1a8fae'], sun: '#ffd84f', ink: '#0c2f4d', ink2: '#b3341a' };
const DUSK = { sky: ['#ff9a6b', '#ffe3a6'], sea: ['#5fb6cf', '#17648c'], sun: '#fff3c4', ink: '#3b0f05', ink2: '#3b0f05' };

const images = new Map();
function image(src) {
  if (!images.has(src)) images.set(src, (async () => { const im = new Image(); im.src = src; await im.decode(); return im; })());
  return images.get(src);
}
// The largest letters up to `size` that fit; a line that is still too long loses its last words.
function write(g, text, x, y, room, size, min = 34) {
  for (; ; size -= 2) { g.font = `800 ${size}px ${HEAD}`; if (g.measureText(text).width <= room || size <= min) break; }
  if (g.measureText(text).width > room) { while (g.measureText(text + ' …').width > room) text = text.slice(0, text.lastIndexOf(' ')); text += ' …'; }
  g.fillText(text, x, y);
}
const oval = (g, x, y, a, b, colour) => { g.fillStyle = colour; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, Math.PI * 2); g.fill(); };
const shape = (g, path, colour) => { g.fillStyle = colour; g.fill(new Path2D(path)); };
function cloud(g, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k); g.globalAlpha = .9;
  shape(g, 'M0 24a24 24 0 0 1 4-47a32 32 0 0 1 58-6a24 24 0 0 1 10 53z', '#ffffff'); g.restore();
}
function island(g, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k);
  oval(g, 0, 22, 92, 26, 'rgba(201,243,234,.7)');
  shape(g, 'M-74 8C-60 44 60 44 74 8z', '#d99a57'); oval(g, 0, 8, 74, 19, '#fbe2a4'); oval(g, 0, 5, 60, 14, '#8fd06a');
}
function palm(g, x, y, k) {
  island(g, x, y, k);
  g.strokeStyle = '#a8683a'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(-4, 4); g.quadraticCurveTo(-14, -50, 12, -96); g.stroke();
  for (const [dx, dy, c] of [[-62, -4, '#2f9e63'], [-46, -46, '#3cb573'], [48, -44, '#2f9e63'], [66, 2, '#3cb573'], [8, 40, '#279058']]) {
    g.fillStyle = c; g.beginPath(); g.moveTo(12, -98); g.quadraticCurveTo(12 + dx * .5 - dy * .1, -98 + dy * .5 - 26, 12 + dx, -98 + dy + 12); g.quadraticCurveTo(12 + dx * .45, -98 + dy * .5 + 4, 12, -98); g.fill();
  }
  oval(g, 6, -88, 7, 7, '#8a4b22'); oval(g, 18, -86, 7, 7, '#8a4b22'); g.restore();
}
function boat(g, x, y, k, piece) {
  g.save(); g.translate(x, y); g.scale(k, k);
  oval(g, 0, 34, 84, 13, 'rgba(201,243,234,.7)'); g.drawImage(piece, -47, -86, 94, 94);
  shape(g, 'M-72 -4H72C66 30 44 38 0 38S-66 30-72 -4z', '#ff6b4a'); shape(g, 'M-76 -12H76V2H-76z', '#fff6e2'); g.restore();
}

// p: from readPuzzle(), key: its day. answer: draw the solution instead of the question.
export async function drawPost(p, key, { answer = false } = {}) {
  const C = answer ? DUSK : DAY, flip = p.side === 'black', other = flip ? 'white' : 'black';
  const pieces = [...p.start.board].map(([s, q]) => [s, PIECES[q.color[0] + q.role]]);
  await document.fonts.load(`800 60px "Baloo 2"`, 'Aa');
  const loaded = new Map(await Promise.all([...new Set([...pieces.map(x => x[1]), PIECES[p.side[0] + 'knight'], PIECES[other[0] + 'king']])].map(async u => [u, await image(u)])));
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.textBaseline = 'alphabetic';

  // Sky, sun and sea.
  const horizon = 520, fade = (a, b, [from, to]) => { const x = g.createLinearGradient(0, a, 0, b); x.addColorStop(0, from); x.addColorStop(1, to); return x; };
  g.fillStyle = fade(0, horizon, C.sky); g.fillRect(0, 0, S, horizon);
  oval(g, 1000, 300, 52, 52, C.sun); cloud(g, 34, 330, .95); cloud(g, 968, 420, .8);
  g.fillStyle = fade(horizon, S, C.sea); g.fillRect(0, horizon, S, S - horizon);
  g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 5; g.lineCap = 'round';
  for (const [x, y] of [[24, 590], [96, 830], [18, 925], [945, 575], [1000, 660], [935, 905]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y - 12, x + 28, y); g.quadraticCurveTo(x + 42, y + 12, x + 56, y); g.stroke(); }
  palm(g, 80, 740, .9); boat(g, 1000, 800, .88, loaded.get(PIECES[p.side[0] + 'knight']));

  // The words.
  g.textAlign = 'center';
  const [one, two] = answer ? ['Yesterday’s answer', p.line] : hook(p, key);
  g.fillStyle = C.ink; write(g, one, S / 2, 96, S - 90, 88);
  g.fillStyle = C.ink2; write(g, two, S / 2, 176, S - 90, 66);

  // The board, seen from the solver's side. The other side's last move is yellow.
  const at = s => { const f = s & 7, r = s >> 3; return [X + (flip ? 7 - f : f) * Q, Y + (flip ? r : 7 - r) * Q]; };
  g.fillStyle = '#c9793a'; g.beginPath(); g.roundRect(X - 14, Y - 14, B + 28, B + 40, 24); g.fill();
  g.fillStyle = '#ffc46b'; g.beginPath(); g.roundRect(X - 14, Y - 14, B + 28, B + 28, 24); g.fill();
  for (let s = 0; s < 64; s++) {
    const [x, y] = at(s), light = ((s >> 3) + (s & 7)) % 2, marked = s === p.last.from || s === p.last.to;
    g.fillStyle = marked ? (light ? '#ffe27a' : '#ffc93c') : light ? '#e3f5f1' : '#4fb0bf'; g.fillRect(x, y, Q, Q);
    g.fillStyle = light || marked ? '#1c6f80' : '#eafaf7'; g.font = `800 21px ${HEAD}`;
    if (x === X) { g.textAlign = 'left'; g.fillText((s >> 3) + 1, x + 5, y + 21); }
    if (y === Y + 7 * Q) { g.textAlign = 'right'; g.fillText('abcdefgh'[s & 7], x + Q - 5, y + Q - 6); }
  }
  for (const [s, u] of pieces) { const [x, y] = at(s); g.drawImage(loaded.get(u), x, y, Q, Q); }
  if (answer) arrow(g, at(p.moves[0].from), at(landing(p)));

  // Who moves, and where to play it.
  g.textAlign = 'left'; const foot = 1050;
  g.fillStyle = p.side === 'white' ? '#ffffff' : '#0c2f4d'; g.strokeStyle = p.side === 'white' ? '#0c2f4d' : '#ffffff'; g.lineWidth = 5;
  g.beginPath(); g.arc(X + 12, foot - 14, 17, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; write(g, answer ? `Start with ${p.firstMove}` : `${flip ? 'Black' : 'White'} to move`, X + 46, foot, 330, 42, 30);
  g.font = `800 48px ${HEAD}`; const w = g.measureText('checkblitz.com').width + 52;
  g.fillStyle = '#ff6b4a'; g.beginPath(); g.roundRect(X + B - w + 14, foot - 48, w, 66, 33); g.fill();
  g.fillStyle = '#3b0f05'; g.fillText('checkblitz.com', X + B - w + 40, foot + 2);
  return c;
}
// Where the first move ends: castling is stored as the king taking its own rook.
function landing(p) {
  const m = p.moves[0], a = p.start.board.get(m.from), b = p.start.board.get(m.to);
  return a.role === 'king' && b && b.color === a.color ? (m.from & 56) + (m.to > m.from ? 6 : 2) : m.to;
}
function arrow(g, [x1, y1], [x2, y2]) {
  const h = Q / 2, a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1);
  g.save(); g.translate(x1 + h, y1 + h); g.rotate(a); g.globalAlpha = .82; g.fillStyle = '#7a3ff2';
  g.beginPath(); g.moveTo(16, -11); g.lineTo(len - 40, -11); g.lineTo(len - 40, -32); g.lineTo(len + 6, 0); g.lineTo(len - 40, 32); g.lineTo(len - 40, 11); g.lineTo(16, 11); g.closePath(); g.fill(); g.restore();
}
