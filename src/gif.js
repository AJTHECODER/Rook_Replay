// CheckBlitz GIF maker: turns a PGN into an animated GIF, entirely in the browser (gifenc, MIT licence).
import { parsePgn, startingPosition } from 'chessops/pgn';
import { parseSan, makeSan } from 'chessops/san';
import { GIFEncoder, quantize } from 'gifenc';
import { pieceImg, readSettings, THEME_PAIRS } from './style.js';
import { parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { normalizeMove } from 'chessops/chess';
import { setupPosition } from 'chessops/variant';
import { CLASSES } from './review.js';
import { countUse } from './count-use.js';

const $ = id => document.getElementById(id);
const ROLES = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];

// ---------------------------------------------------------------- reading the game
function readGame(text) {
  const games = parsePgn(text);
  if (!games.length) return { error: 'No game found. Paste a PGN with moves like 1. e4 e5 2. Nf3.' };
  const g = games[0], h = g.headers;
  const start = startingPosition(h);
  if (start.isErr) return { error: 'This game starts from a position I can’t read.' };
  const pos = start.value, frames = [{ pos: pos.clone(), last: null, label: '' }];
  let ply = 0, bad = null;
  for (const node of g.moves.mainline()) {
    const m = parseSan(pos, node.san);
    if (!m) { bad = node.san; break; }
    const san = makeSan(pos, m), num = Math.floor(pos.fullmoves);
    const label = pos.turn === 'white' ? `${num}. ${san}` : `${num}… ${san}`;
    pos.play(m); ply++;
    frames.push({ pos: pos.clone(), last: m, label });
    if (ply >= 400) break;
  }
  if (frames.length < 2) return { error: bad ? `I couldn’t read the move “${bad}”.` : 'That game has no moves.' };
  const name = k => { const v = (h.get(k) || '').trim(); return v && v !== '?' ? v : ''; };
  return { frames, white: name('White') || 'White', black: name('Black') || 'Black', result: name('Result'), event: name('Event'), year: (name('Date') || '').slice(0, 4), bad };
}

// A game handed over from a game review: positions plus each move's label and the evaluation.
let reviewed = null;
function readReviewed() {
  try {
    const d = JSON.parse(localStorage.getItem('cb-gif-review') || 'null');
    if (!d || d.v !== 1 || !Array.isArray(d.fens) || d.fens.length < 2) return null;
    const frames = [];
    for (let i = 0; i < d.fens.length; i++) {
      const st = parseFen(d.fens[i]); if (st.isErr) return null;
      const last = i ? parseUci(d.last[i - 1]) : null;
      frames.push({ pos: { board: st.value.board }, last, label: i ? d.labels[i - 1] : '', cls: i ? d.cls[i - 1] : null, ev: d.evals ? d.evals[i] : null });
    }
    return { frames, white: d.white || 'White', black: d.black || 'Black', result: d.result || '', event: '', year: new Date(d.t).getFullYear() + '', flip: !!d.flip, sans: d.sans || [], reviewed: true };
  } catch (e) { return null; }
}
// One of your saved games without a review: just the moves, ready straight away (no daily review used).
async function loadPlain(id) {
  const r = await fetch('/api/games/' + encodeURIComponent(id), { credentials: 'same-origin' });
  if (!r.ok) throw new Error('Could not open that game.');
  const g = (await r.json()).game;
  const rules = /^(standard|chess960)$/.test(g.variant) ? 'chess' : g.variant.replace(/960$/, '').replace('threecheck', '3check');
  const st = parseFen(g.start_fen); if (st.isErr) throw new Error('This game starts from a position I can’t read.');
  const p0 = setupPosition(rules, st.value); if (p0.isErr) throw new Error('This game starts from a position I can’t read.');
  const pos = p0.value, frames = [{ pos: pos.clone(), last: null, label: '' }];
  for (const u of g.moves) {
    const raw = parseUci(u); if (!raw) break;
    const m = normalizeMove(pos, raw); if (!pos.isLegal(m)) break;
    const san = makeSan(pos, m), num = Math.floor(pos.fullmoves);
    const label = pos.turn === 'white' ? `${num}. ${san}` : `${num}… ${san}`;
    pos.play(m); frames.push({ pos: pos.clone(), last: m.from === undefined ? m : raw, label });
  }
  let ex = {}; try { ex = JSON.parse(g.extra || '{}') || {}; } catch (e) {}
  const bot = ex.opponent || (g.preset === 'max' ? 'Stockfish Max' : /^e\d+$/.test(g.preset || '') ? 'Stockfish ' + g.preset.slice(1) : 'Stockfish');
  const names = ex.names ? [ex.names.white, ex.names.black] : g.player_color === 'black' ? [bot, g.username] : [g.username, bot];
  const winner = g.result === 'draw' ? null : g.result === 'win' ? g.player_color : g.player_color === 'white' ? 'black' : 'white';
  return { frames, white: names[0], black: names[1], result: winner ? (winner === 'white' ? '1-0' : '0-1') : '½-½', event: '', year: new Date(g.created_at).getFullYear() + '',
    flip: g.player_color === 'black' && !ex.names, reviewed: false, plain: true };
}
const KEY_CLASSES = new Set(['brilliant', 'great', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']);
function currentGame() { return reviewed && !$('use-pgn').checked ? reviewed : readGame($('pgn').value); }

// ---------------------------------------------------------------- drawing
const images = {};
// Some piece sets don't say how big their pictures are, and Firefox then squashes them on a canvas: add a square size.
async function pieceSource(url) {
  if (url.startsWith('data:')) return url;
  try {
    const r = await fetch(url); if (!r.ok) return url;
    const svg = await r.text(), tag = (svg.match(/<svg\b[^>]*>/) || [''])[0];
    if (!tag || /\swidth=/.test(tag)) return url;
    return 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg', '<svg width="512" height="512"'));
  } catch (e) { return url; }
}
function loadPieces() {
  const all = [];
  for (const color of ['white', 'black']) for (const role of ROLES) {
    const img = new Image(); images[color + role] = img;
    all.push(pieceSource(pieceImg(color, role)).then(src => { img.src = src; return img.decode(); }).catch(() => {}));
  }
  return Promise.all(all);
}
// Each piece drawn once at the size of a square, then copied: much faster than redrawing it for every picture.
let sprites = {};
function makeSprites(sq) {
  sprites = {};
  for (const [k, img] of Object.entries(images)) {
    if (!img.complete || !img.naturalWidth) continue;
    const c = document.createElement('canvas'); c.width = c.height = sq;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, sq, sq);
    sprites[k] = c;
  }
}
function colors() {
  const T = THEME_PAIRS[readSettings().theme] || ['#eeeed2', '#769656'];
  return { light: T[0], dark: T[1] };
}
function layout(o) {
  const N = o.size, strip = o.names ? Math.round(N * 0.075) : 0, foot = Math.round(N * 0.06), bar = o.evalbar ? Math.round(N * 0.075) : 0;
  return { N, strip, foot, bar, w: N + bar, h: N + strip * 2 + foot };
}
// The pieces that travel between two positions: the moved piece, plus the rook when castling.
function movers(before, f) {
  const m = f.last, p = m && m.from !== undefined ? before.board.get(m.from) : null;
  if (!p) return [];
  const c = castling(before, m);
  if (!c) return [{ p, from: m.from, to: m.to }];
  return [{ p, from: m.from, to: c.king }, { p: before.board.get(c.rookFrom), from: c.rookFrom, to: c.rook }];
}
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
// The square a move ends on, for the highlight and the label badge.
const landing = f => f.kingTo !== undefined ? f.kingTo : f.last.to;
const squareXY = (s, o, sq) => ({ x: (o.flip ? 7 - (s & 7) : s & 7) * sq, y: (o.flip ? s >> 3 : 7 - (s >> 3)) * sq });
// slide: { before, moving, t, area } draws the pieces part of the way (t from 0 to 1) into the move that leads to f.
// Only the board inside `area` is redrawn then.
function drawFrame(ctx, f, o, G, slide = null) {
  const { N, strip, foot, bar: BW, w: TW, h: TH } = layout(o), sq = N / 8;
  const C = colors();
  if (!slide) { ctx.fillStyle = '#1b1e23'; ctx.fillRect(0, 0, TW, TH); }
  ctx.save();
  if (slide) { ctx.beginPath(); ctx.rect(slide.area.x, slide.area.y, slide.area.w, slide.area.h); ctx.clip(); }
  ctx.translate(BW, 0);
  const top = strip;
  const hl = new Set(o.last && f.last ? (f.last.from !== undefined ? [f.last.from, landing(f)] : [f.last.to]) : []);
  const board = slide ? slide.before.board : f.pos.board, away = new Set(slide ? slide.moving.map(m => m.from) : []);
  const drawPiece = (p, x, y) => { const c = sprites[p.color + p.role]; if (c) ctx.drawImage(c, Math.round(x), Math.round(y)); };
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = o.flip ? vr : 7 - vr, file = o.flip ? 7 - vf : vf, s = rank * 8 + file;
    const x = vf * sq, y = top + vr * sq, light = (rank + file) % 2 === 1;
    if (slide && (BW + x + sq <= slide.area.x || BW + x >= slide.area.x + slide.area.w || y + sq <= slide.area.y || y >= slide.area.y + slide.area.h)) continue;
    ctx.fillStyle = light ? C.light : C.dark; ctx.fillRect(x, y, Math.ceil(sq), Math.ceil(sq));
    if (hl.has(s)) { ctx.fillStyle = 'rgba(255, 235, 59, 0.42)'; ctx.fillRect(x, y, Math.ceil(sq), Math.ceil(sq)); }
    if (o.coords) {
      ctx.fillStyle = light ? C.dark : C.light; ctx.font = `bold ${Math.round(sq * 0.18)}px sans-serif`;
      if (vf === 0) { ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(String(rank + 1), x + 2, y + 2); }
      if (vr === 7) { ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('abcdefgh'[file], x + sq - 2, y + sq - 1); }
    }
    const p = board.get(s);
    if (p && !away.has(s)) drawPiece(p, x, y);
  }
  if (slide) for (const m of [...slide.moving].reverse()) {
    const a = squareXY(m.from, o, sq), b = squareXY(m.to, o, sq);
    drawPiece(m.p, a.x + (b.x - a.x) * slide.t, top + a.y + (b.y - a.y) * slide.t);
  }
  if (slide) { ctx.restore(); return; }
  const showCls = o.labels !== 'off' && f.cls && CLASSES[f.cls] && (o.labels === 'all' || KEY_CLASSES.has(f.cls));
  if (showCls && f.last) {
    // The label badge on the corner of the square the piece moved to.
    const to = landing(f), rank = to >> 3, file = to & 7, vr = o.flip ? rank : 7 - rank, vf = o.flip ? 7 - file : file;
    const r = sq * 0.25, cx = Math.min(N - r - 1, vf * sq + sq - r * 0.55), cy = Math.max(top + r + 1, top + vr * sq + r * 0.55);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(cx + 1, cy + 2, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = CLASSES[f.cls].color; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const sym = CLASSES[f.cls].sym, small = sym.length > 1 || f.cls === 'book';
    ctx.font = `900 ${Math.round(r * (small ? 0.95 : 1.15))}px -apple-system, Segoe UI, Roboto, sans-serif`;
    ctx.fillText(sym, cx, cy + r * 0.06);
  }
  const font = px => `600 ${px}px -apple-system, Segoe UI, Roboto, sans-serif`;
  if (o.names) {
    const topName = o.flip ? G.white : G.black, botName = o.flip ? G.black : G.white;
    ctx.fillStyle = '#e8e6e3'; ctx.font = font(Math.round(strip * 0.5)); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(fit(ctx, (o.flip ? '♔ ' : '♚ ') + topName, N * 0.62), 8, strip / 2);
    ctx.fillText(fit(ctx, (o.flip ? '♚ ' : '♔ ') + botName, N * 0.62), 8, top + N + strip / 2);
    ctx.textAlign = 'right';
    let rx = N - 8;
    if (showCls) { ctx.fillStyle = CLASSES[f.cls].color; const word = CLASSES[f.cls].label; ctx.fillText(word, rx, strip / 2); rx -= ctx.measureText(word).width + 8; }
    ctx.fillStyle = '#f2c94c'; ctx.fillText(f.label, rx, strip / 2);
  }
  // The checkblitz.com mark.
  const fy = top + N + strip;
  ctx.fillStyle = '#7fb069'; ctx.font = font(Math.round(foot * 0.55)); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText('♜ checkblitz.com', N - 8, fy + foot / 2);
  if (!o.names) {
    ctx.textAlign = 'left'; ctx.fillStyle = '#f2c94c'; ctx.fillText(f.label, 8, fy + foot / 2);
    if (showCls) { const lw = ctx.measureText(f.label).width; ctx.fillStyle = CLASSES[f.cls].color; ctx.fillText(CLASSES[f.cls].label, 8 + lw + 8, fy + foot / 2); }
  }
  ctx.restore();
  if (BW) drawEvalBar(ctx, f.ev, o, BW, top, N);
  return { w: TW, h: TH };
}
// The evaluation bar on the left: White's share from the bottom (or the top when Black is at the bottom).
function drawEvalBar(ctx, ev, o, BW, top, N) {
  const w = ev ? Math.max(0, Math.min(100, ev.w)) : 50;
  const whiteH = Math.round(N * w / 100);
  ctx.fillStyle = '#403d39'; ctx.fillRect(0, top, BW, N);
  ctx.fillStyle = '#f1f1ef';
  if (o.flip) ctx.fillRect(0, top, BW, whiteH); else ctx.fillRect(0, top + N - whiteH, BW, N - (N - whiteH));
  ctx.fillStyle = '#808080'; ctx.fillRect(0, top + N / 2 - 0.5, BW, 1);
  if (ev && ev.txt) {
    const whiteAhead = w >= 50, atBottom = whiteAhead !== !!o.flip;
    ctx.font = `800 ${Math.max(9, Math.round(BW * 0.36))}px -apple-system, Segoe UI, Roboto, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = atBottom ? 'bottom' : 'top';
    ctx.fillStyle = whiteAhead ? '#403d39' : '#f1f1ef';
    const t = ev.txt.replace(/^\+/, '');
    ctx.fillText(fitText(ctx, t, BW - 2), BW / 2, atBottom ? top + N - 3 : top + 3);
  }
}
function fitText(ctx, t, max) { while (t.length > 1 && ctx.measureText(t).width > max) t = t.slice(0, -1); return t; }
function fit(ctx, t, max) { if (ctx.measureText(t).width <= max) return t; while (t.length > 3 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }

// ---------------------------------------------------------------- making the GIF
const STEP_MS = 30, STEPS = 6; // a slide is 5 in-between pictures, 30 ms apart
const easeOut = t => 1 - (1 - t) ** 2;

// One palette for the whole GIF (so colours don't flicker). The most common colours, such as the squares, are kept
// exactly; the rest of the palette is shared out between the soft edges of pieces and text.
// The last colour number is kept free: it means "same as the picture before".
const SAME = 255;
function makePalette(pictures, extra) {
  const count = new Map();
  for (const px of pictures) for (let i = 0; i < px.length; i++) count.set(px[i], (count.get(px[i]) || 0) + 1);
  const rgb = c => [c & 255, (c >> 8) & 255, (c >> 16) & 255];
  const keep = new Set(extra.map(h => { const n = parseInt(h.slice(1), 16); return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; }));
  const common = [...count].sort((a, b) => b[1] - a[1]);
  if (common.length + keep.size > SAME) {
    for (const [c] of common.slice(0, 48)) keep.add(c);
    const rest = common.filter(([c]) => !keep.has(c));
    // Rare colours still count a little, and very common ones don't crowd out the others.
    const weight = n => Math.min(64, Math.ceil(Math.sqrt(n)));
    const px = new Uint32Array(rest.reduce((t, [, n]) => t + weight(n), 0));
    let k = 0; for (const [c, n] of rest) { px.fill(c, k, k + weight(n)); k += weight(n); }
    const soft = px.length ? quantize(new Uint8Array(px.buffer), SAME - keep.size) : [];
    return [...[...keep].map(rgb), ...soft.map(c => c.slice(0, 3))].slice(0, SAME);
  }
  for (const [c] of common) keep.add(c);
  return [...keep].map(rgb);
}
function colourMatcher(palette) {
  const known = new Map();
  return c => {
    let best = known.get(c);
    if (best !== undefined) return best;
    const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    let d = Infinity; best = 0;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i], e = 2 * (p[0] - r) ** 2 + 4 * (p[1] - g) ** 2 + 3 * (p[2] - b) ** 2;
      if (e < d) { d = e; best = i; }
    }
    known.set(c, best);
    return best;
  };
}
// Writes pictures one after another, storing only the part that changed since the one before.
function gifWriter(ctx, w, h, palette) {
  const gif = GIFEncoder(), match = colourMatcher(palette), shown = new Uint8Array(w * h).fill(SAME);
  const table = [...palette]; while (table.length < 256) table.push([0, 0, 0]);
  let first = true;
  return {
    add(delay, area = { x: 0, y: 0, w, h }) {
      const px = pixels(ctx, area.x, area.y, area.w, area.h), now = new Uint8Array(px.length);
      let x0 = area.w, x1 = -1, y0 = area.h, y1 = -1, lastC = -1, lastI = 0;
      for (let y = 0, i = 0; y < area.h; y++) for (let x = 0, j = (area.y + y) * w + area.x; x < area.w; x++, i++, j++) {
        if (px[i] !== lastC) { lastC = px[i]; lastI = match(lastC); }
        if (shown[j] === lastI) { now[i] = SAME; continue; }
        now[i] = shown[j] = lastI;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 < 0) { x0 = x1 = y0 = y1 = 0; } // nothing changed: one see-through dot keeps the timing
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1, cut = new Uint8Array(cw * ch);
      for (let y = 0; y < ch; y++) cut.set(now.subarray((y0 + y) * area.w + x0, (y0 + y) * area.w + x0 + cw), y * cw);
      const at = gif.bytesView().length;
      gif.writeFrame(cut, cw, ch, { palette: first ? table : undefined, delay, transparent: !first, transparentIndex: SAME, dispose: 1 });
      if (!first) {
        // gifenc always places pictures at the top left, so write the real position: it follows the 8-byte
        // timing block and the 1-byte picture marker.
        const v = gif.bytesView(), X = area.x + x0, Y = area.y + y0;
        v[at + 9] = X & 255; v[at + 10] = X >> 8; v[at + 11] = Y & 255; v[at + 12] = Y >> 8;
      }
      first = false;
    },
    finish() { gif.finish(); return gif.bytes(); },
  };
}
const pixels = (ctx, x, y, w, h) => new Uint32Array(ctx.getImageData(x, y, w, h).data.buffer);

let lastUrl = null;
async function make() {
  const G = currentGame();
  $('msg').className = 'msg'; $('msg').textContent = '';
  if (G.error) { $('msg').className = 'msg bad'; $('msg').textContent = G.error; return; }
  const o = { size: +$('size').value, flip: $('flip').checked, names: $('names').checked, coords: $('coords').checked, last: $('last').checked,
    smooth: $('smooth').checked,
    labels: G.reviewed ? $('labels').value : 'off', evalbar: !!G.reviewed && $('evalbar').checked };
  const delay = +$('speed').value;
  const from = Math.max(0, parseInt($('from').value, 10) || 0), toMove = parseInt($('to').value, 10) || 0;
  // "From move 10" starts just before White's 10th move; "to move 20" ends after Black's 20th.
  const startPly = Math.min(G.frames.length - 1, Math.max(0, (from - 1) * 2));
  const endPly = toMove > 0 ? Math.min(G.frames.length - 1, toMove * 2) : G.frames.length - 1;
  const frames = G.frames.slice(startPly, endPly + 1);
  if (frames.length < 2) { $('msg').className = 'msg bad'; $('msg').textContent = 'Those move numbers leave nothing to show.'; return; }
  $('make').disabled = true; $('bar').hidden = false; $('bar-i').style.width = '0';
  await loadPieces();
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { w, h } = layout(o);
  canvas.width = w; canvas.height = h;
  makeSprites(o.size / 8);
  for (let i = 1; i < frames.length; i++) { const c = frames[i].last && castling(frames[i - 1].pos, frames[i].last); if (c) frames[i].kingTo = c.king; }
  // Colours come from pictures spread over the game, plus the first one with each move label.
  const picks = new Set([0, 0.2, 0.4, 0.6, 0.8, 1].map(t => Math.round(t * (frames.length - 1))));
  if (o.labels !== 'off') for (const c of Object.keys(CLASSES)) { const i = frames.findIndex(f => f.cls === c); if (i >= 0) picks.add(i); }
  const palette = makePalette([...picks].map(i => { drawFrame(ctx, frames[i], o, G); return pixels(ctx, 0, 0, w, h); }), Object.values(colors()));
  const out = gifWriter(ctx, w, h, palette);
  const { N, strip, bar } = layout(o), sq = N / 8, board = { x: bar, y: strip, w: N, h: N };
  let rested = performance.now();
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i], before = i ? frames[i - 1].pos : null, moving = i && o.smooth ? movers(before, f) : [];
    if (moving.length) {
      // Only the strip of board the pieces travel over changes after the first step.
      const pts = moving.flatMap(m => [squareXY(m.from, o, sq), squareXY(m.to, o, sq)]), xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      const path = { x: bar + Math.min(...xs), y: strip + Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + sq, h: Math.max(...ys) - Math.min(...ys) + sq };
      for (let k = 1; k < STEPS; k++) {
        const area = k === 1 ? board : path;
        drawFrame(ctx, f, o, G, { before, moving, t: easeOut(k / STEPS), area });
        out.add(STEP_MS, area);
      }
    }
    drawFrame(ctx, f, o, G);
    out.add(i === 0 ? Math.max(1000, delay) : i === frames.length - 1 ? 3000 : delay - (moving.length ? STEP_MS * (STEPS - 1) : 0));
    if (performance.now() - rested > 60) { $('bar-i').style.width = Math.round(100 * i / frames.length) + '%'; await new Promise(r => setTimeout(r)); rested = performance.now(); }
  }
  const blob = new Blob([out.finish()], { type: 'image/gif' });
  countUse('gif');
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(blob);
  const fname = (`${G.white}-vs-${G.black}${G.year ? '-' + G.year : ''}`).replace(/[^A-Za-z0-9 _.-]+/g, '').replace(/\s+/g, '-').slice(0, 60) + '.gif';
  $('result').innerHTML = `<img id="gif-img" src="${lastUrl}" alt="Animated chess game"><div class="dl"><a id="gif-dl" href="${lastUrl}" download="${fname}">⬇ Download GIF</a><button id="gif-share" hidden>Share</button></div>
    <div class="muted small" style="margin-top:6px">${frames.length - 1} moves · ${(blob.size / 1048576).toFixed(1)} MB</div>`;
  const file = new File([blob], fname, { type: 'image/gif' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    $('gif-share').hidden = false;
    $('gif-share').onclick = () => navigator.share({ files: [file], title: 'Chess GIF', text: 'Made with checkblitz.com' }).catch(() => {});
  }
  $('bar-i').style.width = '100%'; setTimeout(() => { $('bar').hidden = true; }, 400);
  $('make').disabled = false;
  if (G.bad) { $('msg').className = 'msg bad'; $('msg').textContent = `Stopped at “${G.bad}”: I couldn’t read that move.`; }
  window.__gif = { size: blob.size, frames: frames.length, w, h };
}

function describe() {
  const useRv = reviewed && !$('use-pgn').checked;
  $('rv-box').hidden = !reviewed; $('pgn-box').hidden = !!useRv;
  const full = !!(useRv && reviewed.reviewed);
  for (const id of ['labels', 'evalbar']) $(id).disabled = !full;
  $('rv-need').hidden = full;
  if (useRv) { $('info').textContent = ''; return; }
  const G = readGame($('pgn').value);
  $('info').textContent = !$('pgn').value.trim() ? '' : G.error ? G.error : `${G.white} vs ${G.black}${G.year ? ' (' + G.year + ')' : ''} · ${Math.ceil((G.frames.length - 1) / 2)} moves`;
}
// Your own saved games: picking one reviews it, then comes back here with labels and the evaluation bar.
async function loadMyGames() {
  const box = $('my-games');
  let r;
  try { r = await fetch('/api/games', { credentials: 'same-origin' }); } catch (e) { box.innerHTML = '<p class="muted small">Could not load your games.</p>'; return; }
  if (r.status === 401) { box.innerHTML = '<p class="muted small"><a href="/login?next=/gif">Log in</a> to make GIFs of your own games, with move labels and the evaluation bar.</p>'; return; }
  if (!r.ok) { box.innerHTML = '<p class="muted small">Could not load your games.</p>'; return; }
  const games = ((await r.json()).games || []).filter(g => g.variant !== 'bughouse' && g.ply_count >= 2).slice(0, 20);
  if (!games.length) { box.innerHTML = '<p class="muted small">You have no saved games yet. <a href="/">Play a game</a> and it will show up here.</p>'; return; }
  const opp = g => g.opponent ? g.opponent : g.preset === 'max' ? 'Stockfish Max' : /^e\d+$/.test(g.preset || '') ? 'Stockfish ' + g.preset.slice(1) : 'Stockfish';
  const res = { win: '🏆 Win', loss: 'Loss', draw: 'Draw' };
  const day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  box.innerHTML = games.map(g => `<div class="mg"><span><b>vs ${esc(opp(g))}</b><span class="muted small"> · ${res[g.result] || g.result} · ${Math.ceil(g.ply_count / 2)} moves${g.variant !== 'standard' ? ' · ' + esc(g.variant) : ''} · ${day(g.created_at)}</span></span>
    <span class="mgb"><a class="go2" href="/?review=${g.id}&gif=1" title="Stockfish reviews the game first: move labels and the evaluation bar">With review</a><button type="button" class="plain" data-plain="${g.id}" title="Just the moves, straight away">Without review</button></span></div>`).join('');
  for (const b of box.querySelectorAll('[data-plain]')) b.onclick = async () => {
    b.disabled = true; b.textContent = 'Loading…';
    try {
      reviewed = await loadPlain(b.dataset.plain);
      $('use-pgn').checked = false; $('flip').checked = reviewed.flip;
      $('rv-title').textContent = `${reviewed.white} vs ${reviewed.black} · ${reviewed.result} · ${Math.ceil((reviewed.frames.length - 1) / 2)} moves`;
      $('rv-sub').textContent = 'Without review: no move labels or evaluation bar';
      describe(); window.scrollTo({ top: 0, behavior: 'smooth' });
      await make();
    } catch (e) { $('msg').className = 'msg bad'; $('msg').textContent = e.message || 'Could not open that game.'; }
    b.disabled = false; b.textContent = 'Without review';
  };
}
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function boot() {
  $('make').onclick = make;
  $('pgn').oninput = describe;
  $('use-pgn').onchange = describe;
  const q = new URLSearchParams(location.search);
  if (q.get('from') === 'review') {
    reviewed = readReviewed();
    if (reviewed) {
      $('rv-title').textContent = `${reviewed.white} vs ${reviewed.black}${reviewed.result ? ' · ' + reviewed.result : ''} · ${Math.ceil((reviewed.frames.length - 1) / 2)} moves`;
      $('flip').checked = reviewed.flip;
      const n = c => reviewed.frames.filter(f => f.cls === c).length;
      const bits = [['brilliant', '!!'], ['great', '!'], ['book', '📖']].filter(([c]) => n(c)).map(([c, sym]) => `${n(c)} ${CLASSES[c].label.toLowerCase()}`);
      $('rv-sub').textContent = 'Reviewed by Stockfish' + (bits.length ? ' · ' + bits.join(', ') : '');
    }
  }
  describe();
  loadMyGames();
  const id = q.get('game');
  if (id && /^\d+$/.test(id)) {
    try {
      const r = await fetch('/api/public/game/' + id);
      if (r.ok) {
        const g = await r.json();
        const tags = [['Event', g.event], ['Date', g.year], ['White', g.white], ['Black', g.black], ['Result', g.result || '*']].filter(([, v]) => v);
        const sans = (g.moves || '').split(' ').filter(Boolean);
        let mv = ''; sans.forEach((s, i) => { mv += (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s + ' '; });
        $('pgn').value = tags.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n' + mv + (g.result || '');
        describe();
      }
    } catch (e) {}
  }
  window.__gifMake = make;
  window.__gifReady = true;
}
boot();
