// A chess game as a little film: draws the picture for any moment of it. The GIF maker's preview, its GIFs and its
// videos all come from here (src/gif.js, src/film-gif.js, src/film-video.js), so they look the same.
import { pieceImg, pieceSource, readSettings, BOARD_THEMES } from './style.js';
import { CLASSES } from './review.js';

const ROLES = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];
const HEAD = '"Baloo 2", Nunito, system-ui, sans-serif', BODY = 'Nunito, system-ui, sans-serif';
export const KEY_CLASSES = new Set(['brilliant', 'great', 'speculative', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']);
const BIG = new Set(['brilliant', 'great', 'miss', 'blunder']); // these moves stay on the screen longer

// The two shapes, at 1080 pixels wide. Tall leaves the top, the bottom and the lower right free, where Shorts and
// Reels put their own buttons and text.
export const SHAPES = {
  tall: { w: 1080, h: 1920, sq: 114, x: 84, caption: 140, top: 262, bar: 362, board: 408, low: 1346, sea: 1526, brand: 1486 },
  post: { w: 1080, h: 1350, sq: 120, x: 60, caption: null, top: 20, bar: 122, board: 168, low: 1152, sea: 1262, brand: null },
};
// Flat colours only: a GIF has 256 of them, and smooth shading turns into stripes.
const LOOKS = {
  day: { sky: '#bfe9f0', cloud: '#ffffff', sun: '#ffd84f', sea: ['#7ad3d8', '#3fb7c8', '#1a8fae'], frame: '#fffaf0', edge: '#ecd9ad', panel: '#ffffff', panelEdge: '#93cdd8', text: '#123a5c', muted: '#4c677d', onSea: '#ffffff', barLight: '#fffaf0', barDark: '#123a5c' },
  night: { sky: '#0c2c4c', cloud: '#1b4767', sun: '#fdf3cf', sea: ['#1d5f7e', '#14506f', '#0a2f4d'], frame: '#1f5478', edge: '#061c2f', panel: '#1b4767', panelEdge: '#061c2f', text: '#eaf6f5', muted: '#a6c3d1', onSea: '#eaf6f5', barLight: '#f2fbfa', barDark: '#06182a' },
};
const RED = '#ff6b55', SUN = '#ffc93c';

// ---------------------------------------------------------------- the pictures it needs
const loaded = new Map();
const picture = src => {
  if (!loaded.has(src)) loaded.set(src, (async () => {
    const im = new Image(); im.src = await pieceSource(src);
    await im.decode(); return im;
  })().catch(e => { loaded.delete(src); throw e; }));
  return loaded.get(src);
};
// The pattern of boards such as Ship deck lives in look.css, as url("data:…").
const pattern = async name => {
  const m = getComputedStyle(document.documentElement).getPropertyValue(name).trim().match(/^url\(\s*["']?([\s\S]*?)["']?\s*\)$/);
  if (!m) return null;
  try { return await picture(m[1].replace('<svg ', "<svg width='240' height='240' ")); } catch (e) { return null; }
};
export async function loadArt(names = '') {
  const images = {}, all = [];
  for (const color of ['white', 'black']) for (const role of ROLES) all.push(picture(pieceImg(color, role)).then(im => { images[color + role] = im; }));
  const style = getComputedStyle(document.documentElement), key = BOARD_THEMES[readSettings().theme] ? readSettings().theme : 'islands';
  const lastOf = (name, or) => style.getPropertyValue(name).trim() || or;
  const [light, dark] = await Promise.all([pattern('--sq-light'), pattern('--sq-dark'), ...all,
    ...[`800 40px ${HEAD}`, `800 24px ${BODY}`].map(f => document.fonts.load(f, 'Aa1' + names).catch(() => {}))]);
  return { images, light, dark, colors: BOARD_THEMES[key], lastLight: lastOf('--last-light', '#ffe27a'), lastDark: lastOf('--last-dark', '#ffc93c') };
}

// ---------------------------------------------------------------- what happens in each move
// Castling can be written as the king going to its rook (e1h1) or to its new square (e1g1): find where both really go.
function castling(before, m) {
  const p = m.from !== undefined && before.board.get(m.from);
  if (!p || p.role !== 'king' || m.from >> 3 !== m.to >> 3) return null;
  const t = before.board.get(m.to), ontoRook = !!t && t.color === p.color && t.role === 'rook';
  if (!ontoRook && Math.abs(m.to - m.from) !== 2) return null;
  const right = m.to > m.from, row = m.from & ~7;
  const rookFrom = ontoRook ? m.to : row + (right ? 7 : 0), rook = before.board.get(rookFrom);
  if (!rook || rook.role !== 'rook' || rook.color !== p.color) return null;
  return { king: row + (right ? 6 : 2), rook: row + (right ? 5 : 3), rookFrom };
}
function describeMove(before, f) {
  const m = f.last;
  if (!m) return { moving: [], marks: [], to: null, taken: null };
  if (m.from === undefined) return { moving: [], marks: [m.to], to: m.to, taken: null, drop: true };
  const p = before && before.board.get(m.from), c = p && castling(before, m);
  if (!p) return { moving: [], marks: [m.from, m.to], to: m.to, taken: null };
  if (c) return { moving: [{ p, from: m.from, to: c.king }, { p: before.board.get(c.rookFrom), from: c.rookFrom, to: c.rook }], marks: [m.from, c.king], to: c.king, taken: null };
  const target = before.board.get(m.to);
  // En passant takes a pawn that stands next to the moving one.
  const taken = target ? m.to : p.role === 'pawn' && (m.from & 7) !== (m.to & 7) ? (m.from & ~7) + (m.to & 7) : null;
  return { moving: [{ p, from: m.from, to: m.to }], marks: [m.from, m.to], to: m.to, taken };
}
// The king that is in check, from the + or # of the move that was just played.
function checkedKing(f) {
  if (!/[+#]/.test(f.label) || !f.last) return null;
  const mover = f.pos.board.get(f.info.to), king = mover && f.pos.board.kingOf(mover.color === 'white' ? 'black' : 'white');
  return king === undefined ? null : king;
}
const VALUE = { queen: 9, rook: 5, bishop: 3, knight: 3, pawn: 1, king: 0 };
const TAKEN_ORDER = ['queen', 'rook', 'bishop', 'knight', 'pawn'];
// The pieces a side has lost since the start of the game, and who is ahead.
function material(start, now) {
  const lost = { white: [], black: [] }, sum = { white: 0, black: 0 };
  for (const color of ['white', 'black']) for (const role of TAKEN_ORDER) {
    const a = start.pieces(color, role).size(), b = now.pieces(color, role).size();
    sum[color] += b * VALUE[role];
    for (let i = b; i < a; i++) lost[color].push(role);
  }
  return { lost, ahead: sum.white - sum.black };
}
function ending(G, f) {
  const r = (G.result || '').replace('1/2-1/2', '½-½');
  if (!/^(1-0|0-1|½-½)$/.test(r)) return null;
  const winner = r === '1-0' ? 'white' : r === '0-1' ? 'black' : null;
  const score = r.replace('-', '–');
  return { winner, text: !winner ? 'Draw' : f.label.endsWith('#') ? 'Checkmate!' : `${winner === 'white' ? 'White' : 'Black'} wins`, score };
}

// ---------------------------------------------------------------- the film
const SLIDE = 270, SETTLE = 180;
const smooth = t => t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
const pop = t => t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // grows a little too big, then settles
const clamp = t => Math.max(0, Math.min(1, t));

// G: the game { frames, white, black, result }; o: { shape, night, flip, names, coords, last, smooth, labels, evalbar, speed, from, to }
// (from and to are positions in the game, counted in half-moves). Times are in milliseconds.
export function makeFilm(G, o, art, { endHold = 2200 } = {}) {
  const S = SHAPES[o.shape] || SHAPES.tall, L = LOOKS[o.night ? 'night' : 'day'];
  const frames = [], first = G.frames[0].pos.board;
  let t = 0;
  for (let i = o.from; i <= o.to; i++) {
    const src = G.frames[i], start = i === o.from, f = { ...src, start: t };
    f.info = start && i === 0 ? describeMove(null, { last: null }) : describeMove(G.frames[i - 1].pos, src);
    f.check = checkedKing(f);
    f.material = material(first, src.pos.board);
    f.before = start ? null : G.frames[i - 1].pos;
    f.evBefore = start ? null : G.frames[i - 1].ev;
    f.flag = o.labels !== 'off' && src.cls && CLASSES[src.cls] && (o.labels === 'all' || KEY_CLASSES.has(src.cls)) ? src.cls : null;
    f.slide = !start && o.smooth && (f.info.moving.length || f.info.drop) ? Math.min(SLIDE, o.speed * 0.5) : 0;
    f.settle = !start && o.smooth ? Math.min(SETTLE, o.speed * 0.3) : 0;
    const last = i === o.to;
    f.end = last && i === G.frames.length - 1 ? ending(G, f) : null;
    f.endAt = f.end ? t + f.slide + f.settle + (start ? 0 : 700) : Infinity;
    t += last ? f.slide + f.settle + (f.end ? 700 : 0) + endHold : start ? Math.max(1000, o.speed) : o.speed + (f.flag && BIG.has(f.flag) ? 800 : 0);
    f.stop = t;
    frames.push(f);
  }
  const film = { shape: S, frames, duration: t, G };

  // The moments at which the picture changes: each move's slide, what follows it, and the result.
  // step: the time between two pictures while something moves.
  film.moments = (step, settleStep = step) => {
    const out = [];
    for (const f of frames) {
      const n = Math.round(f.slide / step), k = Math.max(1, Math.round(f.settle / settleStep));
      for (let i = 1; i < n; i++) out.push({ t: f.start + f.slide * i / n, area: i > 1 ? film.path(f) : null });
      if (f.settle) for (let i = 0; i < k; i++) out.push({ t: f.start + f.slide + f.settle * i / k });
      out.push({ t: f.start + f.slide + f.settle });
      if (f.end && f.endAt > f.start + f.slide + f.settle) out.push({ t: f.endAt });
    }
    return out;
  };
  const xy = s => ({ x: S.x + (o.flip ? 7 - (s & 7) : s & 7) * S.sq, y: S.board + (o.flip ? s >> 3 : 7 - (s >> 3)) * S.sq });
  // The part of the picture in which pieces travel during a move.
  film.path = f => {
    const at = [...f.info.moving.flatMap(m => [m.from, m.to]), ...(f.info.taken === null ? [] : [f.info.taken]), ...(f.info.drop ? [f.info.to] : [])].map(xy);
    const x = Math.min(...at.map(p => p.x)), y = Math.min(...at.map(p => p.y));
    return { x: x - 8, y: y - 16, w: Math.max(...at.map(p => p.x)) - x + S.sq + 16, h: Math.max(...at.map(p => p.y)) - y + S.sq + 24 };
  };
  const frameAt = time => { let lo = 0, hi = frames.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (frames[mid].start <= time) lo = mid; else hi = mid - 1; } return frames[lo]; };

  // Everything that never changes is drawn once; pieces are drawn once for each size.
  let still = null, stillFor = 0, sprites = new Map();
  const sprite = (color, role, size) => {
    const key = color + role + size; let c = sprites.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(art.images[color + role], 0, 0, size, size);
      sprites.set(key, c);
    }
    return c;
  };

  // Draws the moment `time` on a canvas of any size. area (in 1080-wide units) limits the drawing to that part.
  film.draw = (ctx, time, area = null) => {
    const k = ctx.canvas.width / S.w;
    if (stillFor !== k) { still = drawStill(S, L, o, art, k); stillFor = k; sprites = new Map(); }
    ctx.save();
    if (area) { ctx.beginPath(); ctx.rect(Math.floor(area.x * k), Math.floor(area.y * k), Math.ceil(area.w * k) + 1, Math.ceil(area.h * k) + 1); ctx.clip(); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(still, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const f = frameAt(Math.max(0, Math.min(film.duration - 1, time))), dt = time - f.start;
    const slide = f.slide ? clamp(dt / f.slide) : 1, settle = f.settle ? clamp((dt - f.slide) / f.settle) : 1, landed = slide >= 1;
    const over = time >= f.endAt, board = landed ? f.pos.board : f.before.board;
    const paint = (p, x, y, size = S.sq) => {
      const px = Math.round(size * k); if (px < 2) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(sprite(p.color, p.role, px), Math.round(x * k), Math.round(y * k));
      ctx.setTransform(k, 0, 0, k, 0, 0);
    };
    const fillSquare = (s, color) => {
      const p = xy(s), x0 = Math.round(p.x * k), y0 = Math.round(p.y * k);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = color; ctx.fillRect(x0, y0, Math.round((p.x + S.sq) * k) - x0, Math.round((p.y + S.sq) * k) - y0);
      ctx.setTransform(k, 0, 0, k, 0, 0);
    };
    const isLight = s => ((s >> 3) + (s & 7)) % 2 === 1;
    if (o.last) for (const s of new Set(f.info.marks)) { fillSquare(s, isLight(s) ? art.lastLight : art.lastDark); if (o.coords) coordinate(ctx, S, o, s, xy(s), '#8a5a00'); }
    if (landed && f.check !== null) { fillSquare(f.check, RED); if (o.coords) coordinate(ctx, S, o, f.check, xy(f.check), '#ffffff'); }

    const away = new Set(landed ? [] : f.info.moving.map(m => m.from));
    for (const s of board.occupied) {
      if (away.has(s)) continue;
      const p = board.get(s), at = xy(s);
      // A captured piece shrinks away as the other one arrives.
      const size = !landed && s === f.info.taken ? S.sq * (1 - clamp((slide - 0.55) / 0.45)) : S.sq;
      paint(p, at.x + (S.sq - size) / 2, at.y + (S.sq - size) / 2, size);
    }
    if (!landed) {
      const e = smooth(slide);
      for (const m of [...f.info.moving].reverse()) { const a = xy(m.from), b = xy(m.to); paint(m.p, a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e); }
      if (f.info.drop) { const p = f.pos.board.get(f.info.to), at = xy(f.info.to), size = S.sq * smooth(slide); if (p) paint(p, at.x + (S.sq - size) / 2, at.y + (S.sq - size) / 2, size); }
    }
    if (landed && f.flag) flagOnBoard(ctx, S, f.flag, xy(f.info.to), f.settle ? pop(settle) : 1);
    if (area) { ctx.restore(); return; } // the rest only changes between slides

    const rows = o.flip ? ['white', 'black'] : ['black', 'white'];
    const shown = landed || !f.before ? f.material : material(first, f.before.board);
    const capRoom = S.caption === null ? 470 : 0;
    if (o.names) rows.forEach((color, i) => player(ctx, L, paint, { x: S.x - 10, y: i ? S.low : S.top, room: S.sq * 8 + 20 - (i && S.brand !== null ? 0 : i ? 330 : capRoom), color, name: G[color], lost: shown.lost[color === 'white' ? 'black' : 'white'], ahead: color === 'white' ? shown.ahead : -shown.ahead, won: over && f.end.winner === color }));
    caption(ctx, S, L, over ? { text: f.end.text, score: f.end.score } : { text: f.label || (time < f.stop ? 'Start' : ''), cls: landed && f.flag }, landed && !over ? settle : 1);
    if (o.evalbar) {
      const old = f.evBefore, now = f.ev || old;
      if (now) evalBar(ctx, S, L, k, old && landed ? old.w + (now.w - old.w) * smooth(settle) : landed || !old ? now.w : old.w, landed ? now.txt : old ? old.txt : now.txt);
    }
    ctx.restore();
  };
  return film;
}

// ---------------------------------------------------------------- drawing
const round = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
export function shorten(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  const chars = [...text]; while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > max) chars.pop();
  return chars.join('').trimEnd() + '…';
}
function coordinate(ctx, S, o, s, at, color) {
  const rank = s >> 3, file = s & 7;
  ctx.fillStyle = color; ctx.font = `800 24px ${BODY}`;
  if (file === (o.flip ? 7 : 0)) { ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(String(rank + 1), at.x + 6, at.y + 25); }
  if (rank === (o.flip ? 7 : 0)) { ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.fillText('abcdefgh'[file], at.x + S.sq - 6, at.y + S.sq - 8); }
}
function cloud(ctx, x, y, k) {
  ctx.beginPath();
  for (const [cx, cy, r] of [[0, 0, 24], [32, -14, 32], [68, 0, 24]]) { ctx.moveTo(x + (cx + r) * k, y + cy * k); ctx.arc(x + cx * k, y + cy * k, r * k, 0, Math.PI * 2); }
  ctx.rect(x, y, 68 * k, 24 * k); ctx.fill();
}
function wave(ctx, S, y, shift, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-shift, y);
  for (let x = -shift; x < S.w; x += 270) { ctx.quadraticCurveTo(x + 67, y - 26, x + 135, y); ctx.quadraticCurveTo(x + 202, y + 26, x + 270, y); }
  ctx.lineTo(S.w, S.h); ctx.lineTo(-shift, S.h); ctx.fill();
}
// The lighthouse island of the website's shore.
function island(ctx, x, y, k) {
  const e = (cx, cy, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
  const p = (d, c) => { ctx.fillStyle = c; ctx.fill(new Path2D(d)); };
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-170, -60);
  p('M112 52q17.4 24.36 58 24.36t58-24.36z', '#d99a57'); e(170, 52, 58, 15.66, '#fbe2a4'); e(170, 51, 49.88, 12.76, '#8fd06a');
  p('M156 50l3-34h22l3 34z', '#ffffff'); p('M157.5 34l1-11h23l1 11z', '#ff6b4a'); p('M154 6h7v6h5V6h8v6h5V6h7v11h-32z', '#123a5c');
  ctx.restore();
}
// CheckBlitz's round logo, as in the menu bar.
function logo(ctx, x, y, size) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 40, size / 40);
  ctx.fillStyle = '#2ba9bf'; ctx.beginPath(); ctx.arc(20, 20, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fbe2a4'; ctx.fill(new Path2D('M5 31q15-9 30 0-7 9-15 9T5 31z'));
  ctx.fillStyle = '#ffffff'; ctx.fill(new Path2D('M12 31l3-4v-9h-3v-9h5v4h2V9h3v4h2V9h4v9h-3v9l3 4z'));
  ctx.restore();
}
function drawStill(S, L, o, art, k) {
  const c = document.createElement('canvas'); c.width = Math.round(S.w * k); c.height = Math.round(S.h * k);
  const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
  const base = () => ctx.setTransform(k, 0, 0, k, 0, 0), B = S.sq * 8, tall = S.brand !== null;
  base(); ctx.fillStyle = L.sky; ctx.fillRect(0, 0, S.w, S.h);
  ctx.fillStyle = L.sun; ctx.beginPath(); ctx.arc(tall ? 930 : 560, tall ? 96 : S.sea - 6, tall ? 58 : 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = L.cloud;
  if (tall) { cloud(ctx, 60, 90, 1.5); cloud(ctx, 640, 60, 1); }
  wave(ctx, S, S.sea, 60, L.sea[0]);
  if (tall) { island(ctx, 880, S.sea + 44, 2.2); wave(ctx, S, S.sea + 80, 150, L.sea[1]); wave(ctx, S, S.sea + 200, 20, L.sea[2]); } else { wave(ctx, S, S.sea + 34, 150, L.sea[1]); wave(ctx, S, S.sea + 66, 20, L.sea[2]); }
  // The board in its frame.
  ctx.fillStyle = L.edge; round(ctx, S.x - 10, S.board - 2, B + 20, B + 24, 18); ctx.fill();
  ctx.fillStyle = L.frame; round(ctx, S.x - 10, S.board - 10, B + 20, B + 20, 18); ctx.fill();
  for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) {
    const s = o.flip ? r * 8 + 7 - q : (7 - r) * 8 + q, light = ((s >> 3) + (s & 7)) % 2 === 1, x = S.x + q * S.sq, y = S.board + r * S.sq;
    const x0 = Math.round(x * k), y0 = Math.round(y * k), w = Math.round((x + S.sq) * k) - x0, h = Math.round((y + S.sq) * k) - y0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = light ? art.colors.light : art.colors.dark; ctx.fillRect(x0, y0, w, h);
    const im = light ? art.light : art.dark; if (im) ctx.drawImage(im, x0, y0, w, h);
    base();
    if (o.coords) coordinate(ctx, S, o, s, { x, y }, light ? art.colors.dark : art.colors.light);
  }
  // The website's address.
  ctx.textBaseline = 'middle';
  const text = 'checkblitz.com', size = tall ? 52 : 38, mark = tall ? 68 : 50; ctx.font = `800 ${size}px ${HEAD}`;
  const w = ctx.measureText(text).width + mark + 14, right = S.x + B + 10;
  const x = tall ? (S.w - w) / 2 : right - w - 8, y = tall ? S.brand : S.low + 42;
  logo(ctx, x, y - mark / 2, mark); ctx.fillStyle = L.text; ctx.textAlign = 'left'; ctx.fillText(text, x + mark + 14, y + size * 0.08);
  return c;
}
// A player's name with the pieces they have taken.
function player(ctx, L, paint, p) {
  const H = 88;
  ctx.font = `800 38px ${HEAD}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const crown = p.won ? 52 : 0, name = shorten(ctx, p.name, p.room - 110 - crown), nameW = ctx.measureText(name).width;
  // Pieces of one kind overlap, so that even a long list fits.
  const small = 33; let tx = 0; const marks = [];
  p.lost.forEach((role, i) => { if (i) tx += role === p.lost[i - 1] ? 13 : 25; marks.push([role, tx]); });
  const adv = p.ahead > 0 ? '+' + p.ahead : ''; ctx.font = `800 25px ${BODY}`;
  const lostW = (marks.length ? tx + small : 0) + (adv ? ctx.measureText(adv).width + 8 : 0);
  const w = Math.min(p.room, Math.max(nameW + crown, lostW) + 110);
  ctx.fillStyle = p.won ? '#cf8f12' : L.panelEdge; round(ctx, p.x, p.y + 6, w, H, 22); ctx.fill();
  ctx.fillStyle = p.won ? SUN : L.panel; round(ctx, p.x, p.y, w, H, 22); ctx.fill();
  const ink = p.won ? '#3a2a00' : L.text;
  paint({ color: p.color, role: 'king' }, p.x + 10, p.y + 9, 70);
  const empty = !marks.length && !adv;
  ctx.fillStyle = ink; ctx.font = `800 38px ${HEAD}`; ctx.fillText(name, p.x + 88, p.y + (empty ? 57 : 39));
  if (p.won) { ctx.save(); ctx.translate(p.x + 88 + nameW + 14, p.y + (empty ? 28 : 10)); ctx.fillStyle = '#b93a1f'; ctx.fill(new Path2D('M0 6l10 9 9-15 9 15 10-9-4 24H4z')); ctx.restore(); }
  const other = p.color === 'white' ? 'black' : 'white';
  for (const [role, x] of marks) paint({ color: other, role }, p.x + 86 + x, p.y + 49, small);
  if (adv) { ctx.fillStyle = p.won ? ink : L.muted; ctx.font = `800 25px ${BODY}`; ctx.fillText(adv, p.x + 88 + (marks.length ? tx + small + 4 : 0), p.y + 75); }
}
// The name and mark of a move label, on the little flag the website uses.
function pennant(ctx, x, y, w, h, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - h * 0.3, y + h / 2); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.fill();
}
function flagOnBoard(ctx, S, cls, at, grow) {
  if (grow <= 0.05) return;
  const h = 42, w = 58, right = at.x + S.sq > S.x + S.sq * 8 - 1; // on the last file it stays inside the board's frame
  ctx.save(); ctx.translate(at.x + S.sq - (right ? w - 8 : 28), at.y + 26); ctx.scale(grow, grow);
  ctx.fillStyle = '#123a5c'; ctx.fillRect(-6, -h, 6, h + 6);
  pennant(ctx, 0, -h, w, h, CLASSES[cls].color);
  const sym = CLASSES[cls].sym; ctx.fillStyle = '#0b2338'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${cls === 'book' || cls === 'speculative' ? 24 : 31}px ${BODY}`; ctx.fillText(sym, w * 0.42, -h / 2 + 2);
  ctx.restore();
}
// The move that was just played, or the result.
function caption(ctx, S, L, c, grow) {
  if (!c.text) return;
  const tall = S.caption !== null, size = tall ? 76 : 50, H = tall ? 100 : 84, y = tall ? S.caption : S.top, mid = y + H / 2, right = S.x + S.sq * 8 + 10;
  const cls = c.cls && CLASSES[c.cls], word = cls ? cls.label : '', big = `800 ${size}px ${HEAD}`, small = `800 ${tall ? 44 : 32}px ${HEAD}`;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const text = c.score ? `${c.text}  ${c.score}` : c.text;
  ctx.font = big; const tw = ctx.measureText(text).width; ctx.font = small; const fw = cls ? ctx.measureText(word).width + (tall ? 66 : 48) : 0, gap = cls ? 18 : 0;
  const w = tw + gap + fw, x = tall ? (S.w - w) / 2 : right - w - 4;
  ctx.font = big; ctx.fillStyle = L.text;
  if (c.score) {
    const pad = tall ? 36 : 24, px = tall ? x - pad : x - pad * 2 + 4;
    ctx.fillStyle = '#b93a1f'; round(ctx, px, y + 6, w + pad * 2, H, H / 2); ctx.fill();
    ctx.fillStyle = '#ff6b4a'; round(ctx, px, y, w + pad * 2, H, H / 2); ctx.fill();
    ctx.fillStyle = '#3b0f05'; ctx.fillText(text, px + pad, mid + size * 0.08); return;
  }
  ctx.fillText(text, x, mid + size * 0.08);
  if (cls && grow > 0.05) {
    const h = tall ? 62 : 46, fx = x + tw + gap;
    ctx.fillStyle = L.text; ctx.fillRect(fx, mid - h / 2 - 4, 6, h + 12);
    pennant(ctx, fx + 6, mid - h / 2, (fw - 6) * Math.min(1, grow), h, cls.color);
    if (grow >= 0.6) { ctx.fillStyle = '#0b2338'; ctx.font = small; ctx.fillText(word, fx + 20, mid + 3); }
  }
}
// White's share of the position, from the left.
function evalBar(ctx, S, L, k, white, txt) {
  const x = S.x - 10, y = S.bar, w = S.sq * 8 + 20, h = 28, share = Math.max(0, Math.min(100, white));
  ctx.save(); round(ctx, x, y, w, h, 14); ctx.clip();
  ctx.fillStyle = L.barDark; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = L.barLight; ctx.fillRect(x, y, Math.round(w * share / 100 * k) / k, h);
  ctx.restore();
  ctx.lineWidth = 3; ctx.strokeStyle = L.barDark === L.text ? L.text : '#a6c3d1'; round(ctx, x, y, w, h, 14); ctx.stroke();
  if (!txt) return;
  const ahead = share >= 50; ctx.font = `800 23px ${BODY}`; ctx.textBaseline = 'middle'; ctx.textAlign = ahead ? 'left' : 'right';
  ctx.fillStyle = ahead ? '#123a5c' : '#f2fbfa'; ctx.fillText(txt, ahead ? x + 14 : x + w - 14, y + h / 2 + 2);
}
