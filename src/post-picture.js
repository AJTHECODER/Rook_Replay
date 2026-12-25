// The pictures of the puzzle to post (/admin/puzzle): 1080 × 1080, because YouTube shows pictures in posts as squares.
// Always the Club board and the Classic pieces, whatever the owner plays with, so every post looks like CheckBlitz.
import { classicPiece } from './classic-piece.js';
import { hook } from './post-text.js';

const S = 1080, B = 752, X = (S - B) / 2, Y = 218, Q = B / 8;
const HEAD = 'Gloock, "Hanken Grotesk", Georgia, serif';
const DAY = { back: '#24121a', floor: '#3a1f29', ink: '#f3e7da', ink2: '#f0c675' };
const ANSWER = { back: '#4a1a2a', floor: '#62283a', ink: '#f3e7da', ink2: '#f0c675' };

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
// p: from readPuzzle(), key: its day. answer: draw the solution instead of the question.
export async function drawPost(p, key, { answer = false } = {}) {
  const C = answer ? ANSWER : DAY, flip = p.side === 'black';
  const pieces = [...p.start.board].map(([s, q]) => [s, classicPiece(q.color[0] + q.role)]);
  await document.fonts.load(`800 60px Gloock`, 'Aa');
  const loaded = new Map(await Promise.all([...new Set(pieces.map(x => x[1]))].map(async u => [u, await image(u)])));
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.textBaseline = 'alphabetic';

  // A dark room with the squares of a big board along the bottom.
  g.fillStyle = C.back; g.fillRect(0, 0, S, S);
  g.fillStyle = C.floor; for (let r = 0; r < 4; r++) for (let q = r % 2; q < 8; q += 2) g.fillRect(q * 135, 540 + r * 135, 135, 135);

  // The words.
  g.textAlign = 'center';
  const [one, two] = answer ? ['Yesterday’s answer', p.line] : hook(p, key);
  g.fillStyle = C.ink; write(g, one, S / 2, 96, S - 90, 88);
  g.fillStyle = C.ink2; write(g, two, S / 2, 176, S - 90, 66);

  // The board, seen from the solver's side. The other side's last move is yellow.
  const at = s => { const f = s & 7, r = s >> 3; return [X + (flip ? 7 - f : f) * Q, Y + (flip ? r : 7 - r) * Q]; };
  g.fillStyle = '#5b2f1e'; g.beginPath(); g.roundRect(X - 14, Y - 14, B + 28, B + 40, 24); g.fill();
  g.fillStyle = '#dba85a'; g.beginPath(); g.roundRect(X - 14, Y - 14, B + 28, B + 28, 24); g.fill();
  for (let s = 0; s < 64; s++) {
    const [x, y] = at(s), light = ((s >> 3) + (s & 7)) % 2, marked = s === p.last.from || s === p.last.to;
    g.fillStyle = marked ? (light ? '#ecd06a' : '#c99a37') : light ? '#d9bd93' : '#8a5638'; g.fillRect(x, y, Q, Q);
    g.fillStyle = light || marked ? '#6b3f28' : '#f3e2c8'; g.font = `800 21px ${HEAD}`;
    if (x === X) { g.textAlign = 'left'; g.fillText((s >> 3) + 1, x + 5, y + 21); }
    if (y === Y + 7 * Q) { g.textAlign = 'right'; g.fillText('abcdefgh'[s & 7], x + Q - 5, y + Q - 6); }
  }
  for (const [s, u] of pieces) { const [x, y] = at(s); g.drawImage(loaded.get(u), x, y, Q, Q); }
  if (answer) arrow(g, at(p.moves[0].from), at(landing(p)));

  // Who moves, and where to play it.
  g.textAlign = 'left'; const foot = 1050;
  g.fillStyle = p.side === 'white' ? '#ffffff' : '#1d0e15'; g.strokeStyle = p.side === 'white' ? '#1d0e15' : '#ffffff'; g.lineWidth = 5;
  g.beginPath(); g.arc(X + 12, foot - 14, 17, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; write(g, answer ? `Start with ${p.firstMove}` : `${flip ? 'Black' : 'White'} to move`, X + 46, foot, 330, 42, 30);
  g.font = `800 48px ${HEAD}`; const w = g.measureText('checkblitz.com').width + 52;
  g.fillStyle = '#dba85a'; g.beginPath(); g.roundRect(X + B - w + 14, foot - 48, w, 66, 33); g.fill();
  g.fillStyle = '#24121a'; g.fillText('checkblitz.com', X + B - w + 40, foot + 2);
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
