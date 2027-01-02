// CheckBlitz analysis board: set up any position, play moves for both sides, draw arrows, take notes, Stockfish lines.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen, INITIAL_FEN } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare } from 'chessops/util';
import { SquareSet } from 'chessops/squareSet';
import { pieceImg, readSettings, applyBoardTheme, maybeAnimate, markDragDrop } from './style.js';
import { destsFor, tooManyPieces } from './moves.js';
import { boardKeys, promoKeys, spoken, squareName } from './board-keys.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'rook-replay-analysis';
applyBoardTheme(readSettings().theme);
const COLORS = { green: '#15781bcc', red: '#c33b2bcc', blue: '#2a64c8cc', yellow: '#e6a700cc' };

let A = { start: INITIAL_FEN, moves: [], idx: 0, marks: {}, notes: {}, flipped: false };
const stored = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } };
A = Object.assign(A, stored());
// Each tab keeps its own moves (also in sessionStorage, so loading it again finds them). Notes and drawings belong to positions and are
// shared: only what was changed here (the position `k`) is changed in the shared copy, so two tabs don't wipe each other's.
// On a shared computer the next player must not find them, so they say whose they are (cb-owner, src/pwa-head.html).
const owner = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } };
try { const { who, ...mine } = JSON.parse(sessionStorage.getItem(KEY) || 'null') || {}; if (who === owner() || who === '') A = Object.assign(A, mine); /* '': played in this tab just before logging in */ } catch (e) {}
function save(k) {
  const there = stored();
  for (const kind of ['notes', 'marks']) {
    const all = { ...there[kind] };
    if (k !== undefined) { if (A[kind][k]) all[k] = A[kind][k]; else delete all[k]; }
    A[kind] = all;
  }
  const { start, moves, idx, flipped } = A;
  try { localStorage.setItem(KEY, JSON.stringify(A)); } catch (e) {}
  try { sessionStorage.setItem(KEY, JSON.stringify({ who: owner(), start, moves, idx, flipped })); } catch (e) {}
}
let positions = [], sans = [], mvs = [];
let selected = null, targets = new Map(), drawMode = false, color = 'green', drawStart = null;
let editing = null, edPiece = 'wP';

function rebuild() {
  let pos;
  try { pos = Chess.fromSetup(parseFen(A.start).unwrap()).unwrap(); } catch (e) { A.start = INITIAL_FEN; pos = Chess.default(); A.moves = []; }
  positions = [pos.clone()]; sans = []; mvs = [];
  for (const u of A.moves) {
    const m = parseUci(u); if (!m) break;
    const n = normalizeMove(pos, m); if (!pos.isLegal(n)) break;
    sans.push(makeSan(pos, n)); mvs.push(n); pos.play(n); positions.push(pos.clone());
  }
  A.moves = A.moves.slice(0, mvs.length);
  A.idx = Math.min(A.idx, mvs.length);
}
const cur = () => positions[A.idx];
const posKey = pos => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');

function play(move) {
  if (editing) return; // the game is behind the position that is being set up
  const pos = cur(), n = normalizeMove(pos, move);
  if (!pos.isLegal(n)) return;
  const u = makeUci(n);
  if (A.moves[A.idx] !== u) A.moves = A.moves.slice(0, A.idx).concat([u]);
  A.idx++;
  rebuild(); save(); selected = null; targets = new Map(); render(); analyse();
}
function go(i) { if (editing) return; A.idx = Math.max(0, Math.min(mvs.length, i)); selected = null; targets = new Map(); save(); render(); analyse(); }

// ---------------------------------------------------------------- engine (Stockfish 19, top 3 lines)
const eng = {
  w: null, cur: null, pending: null, busy: false, lines: [],
  start() {
    if (this.w) return;
    try { this.w = new Worker('/engine/stockfish-19-lite-single.js'); } catch (e) { return; }
    this.w.onmessage = e => this.onLine(String(e.data));
    this.w.postMessage('uci'); this.w.postMessage('setoption name MultiPV value 3'); this.w.postMessage('setoption name UCI_Chess960 value true'); /* castling as king takes rook, right for normal chess too */ this.w.postMessage('isready');
  },
  request(fen) { this.start(); if (!this.w) return; this.pending = fen; this.lines = []; if (this.busy) this.w.postMessage('stop'); else this.next(); },
  // Forget the position too: what the engine still sends after a stop is about the old one, not the board now.
  stop() { this.pending = null; this.cur = null; this.lines = []; if (this.busy && this.w) this.w.postMessage('stop'); },
  next() {
    const f = this.pending; if (!f) return;
    this.pending = null; this.cur = f; this.busy = true; this.lines = [];
    // Keep thinking for up to 2 minutes (or until the position changes): long mates, like mate in 10, need depth.
    this.w.postMessage('position fen ' + f); this.w.postMessage('go movetime 120000');
  },
  onLine(l) {
    if (l.startsWith('info') && l.includes(' pv ') && !l.includes('bound') && this.cur && !this.pending) {
      const t = l.split(' '), si = t.indexOf('score'), di = t.indexOf('depth'), mi = t.indexOf('multipv');
      const k = mi >= 0 ? +t[mi + 1] - 1 : 0;
      this.lines[k] = { depth: +t[di + 1], score: { type: t[si + 1], value: +t[si + 2] }, pv: t.slice(t.indexOf('pv') + 1) };
      renderLines();
    } else if (l.startsWith('bestmove')) { const done = !this.pending && this.cur; this.busy = false; this.cur = null; if (done) renderLines(); this.next(); }
  },
};
function analyse() {
  if (!$('eng-on').checked) { eng.stop(); $('lines').innerHTML = ''; $('eng-info').textContent = 'Off'; $('evbar').hidden = true; return; }
  $('evbar').hidden = false;
  const pos = cur();
  if (pos.isEnd()) {
    eng.stop(); $('lines').innerHTML = ''; $('evnum').textContent = '';
    $('evbar').querySelector('i').style.height = !pos.isCheckmate() ? '50%' : pos.turn === 'black' ? '100%' : '0%';
    $('evbar').classList.toggle('flip', A.flipped);
    $('eng-info').textContent = pos.isCheckmate() ? 'Checkmate' : pos.isStalemate() ? 'Stalemate' : 'Draw: not enough pieces to checkmate';
    return;
  }
  $('eng-info').textContent = 'Thinking…'; $('lines').innerHTML = ''; $('evnum').textContent = '';
  if (tooManyPieces(pos.board)) { eng.stop(); $('evbar').querySelector('i').style.height = '50%'; $('eng-info').textContent = 'Stockfish can’t look at this position: a side has more pieces than its pawns could have become.'; return; }
  eng.request(makeFen(pos.toSetup()));
}
const whiteCp = (sc, turn) => { const v = sc.type === 'mate' ? (sc.value > 0 ? 10000 : -10000) : sc.value; return turn === 'white' ? v : -v; };
const fmt = (sc, turn) => { if (sc.type === 'mate') { const v = turn === 'white' ? sc.value : -sc.value; return (v > 0 ? '+M' : '-M') + Math.abs(v); } const v = whiteCp(sc, turn) / 100; return (v > 0 ? '+' : '') + v.toFixed(1); };
function renderLines() {
  const pos = cur(), turn = pos.turn;
  const ls = eng.lines.filter(Boolean);
  if (!ls.length) return;
  $('lines').innerHTML = ls.map((l, i) => {
    const p = pos.clone(), out = [];
    for (const u of l.pv.slice(0, 10)) { const m = parseUci(u); if (!m) break; const n = normalizeMove(p, m); if (!p.isLegal(n)) break; out.push(makeSan(p, n)); p.play(n); }
    return `<div class="ln" data-u="${esc(l.pv[0])}"><b>${fmt(l.score, turn)}</b><span>${esc(out.join(' '))}</span></div>`;
  }).join('');
  for (const el of $('lines').querySelectorAll('.ln')) el.onclick = () => { const m = parseUci(el.dataset.u); if (m) play(m); };
  const cp = whiteCp(ls[0].score, turn);
  const share = ls[0].score.type === 'mate' ? (cp > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
  $('evbar').querySelector('i').style.height = share + '%';
  $('evbar').classList.toggle('flip', A.flipped);
  // The number on the bar (on the side that is better), and in words above the lines.
  const sc = ls[0].score, txt = fmt(sc, turn), mateIn = sc.type === 'mate' ? Math.abs(sc.value) : 0;
  const num = $('evnum'); num.textContent = sc.type === 'mate' ? 'M' + mateIn : Math.abs(cp / 100) >= 10 ? Math.round(Math.abs(cp / 100)) : Math.abs(cp / 100).toFixed(1);
  num.className = cp >= 0 ? 'w' : 'k';
  const side = cp > 0 ? 'White' : 'Black';
  const words = sc.type === 'mate' ? (sc.value === 0 ? 'Checkmate' : `${side} mates in ${mateIn}`)
    : Math.abs(cp) >= 1000 ? `${side} is winning. Still looking for a forced mate…` : Math.abs(cp) >= 300 ? `${side} is clearly better` : Math.abs(cp) >= 100 ? `${side} is a bit better` : 'About equal';
  $('eng-info').innerHTML = `<div class="evbig">${esc(txt)}<small>${esc(words)}</small></div>Depth ${ls[0].depth}${eng.busy ? ' · still thinking' : ''}`;
}

// ---------------------------------------------------------------- drawing
function marksFor(pos) { const k = posKey(pos); if (!A.marks[k]) A.marks[k] = { arrows: [], circles: [] }; return A.marks[k]; }
function toggleMark(from, to) {
  const M = marksFor(cur());
  if (from === to) { const i = M.circles.findIndex(c => c[0] === from); if (i >= 0) M.circles.splice(i, 1); else M.circles.push([from, color]); }
  else { const i = M.arrows.findIndex(a => a[0] === from && a[1] === to); if (i >= 0) M.arrows.splice(i, 1); else M.arrows.push([from, to, color]); }
  save(posKey(cur())); renderDraw();
}
function xy(sq) { const f = sq & 7, r = sq >> 3; return A.flipped ? [7 - f + 0.5, r + 0.5] : [f + 0.5, 7 - r + 0.5]; }
function renderDraw() {
  const M = A.marks[posKey(cur())] || { arrows: [], circles: [] };
  let svg = '<defs>' + Object.entries(COLORS).map(([k, c]) => `<marker id="ah-${k}" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="${c}"/></marker>`).join('') + '</defs>';
  for (const [sq, c] of M.circles) { const [x, y] = xy(sq); svg += `<circle cx="${x}" cy="${y}" r="0.44" fill="none" stroke="${COLORS[c]}" stroke-width="0.08"/>`; }
  for (const [a, b, c] of M.arrows) {
    const [x1, y1] = xy(a), [x2, y2] = xy(b), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    svg += `<line x1="${x1}" y1="${y1}" x2="${x2 - dx / L * 0.35}" y2="${y2 - dy / L * 0.35}" stroke="${COLORS[c]}" stroke-width="0.16" stroke-linecap="round" marker-end="url(#ah-${c})"/>`;
  }
  $('draw').innerHTML = svg;
}

// ---------------------------------------------------------------- board
let shownFen = '';
function render() {
  $('fen-err').textContent = ''; // it was about the position before
  const pos = editing ? editing.pos : cur();
  const last = !editing && A.idx ? mvs[A.idx - 1] : null;
  const frag = document.createDocumentFragment();
  const checkSq = !editing && pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = A.flipped ? vr : 7 - vr, file = A.flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (last && (sq === last.from || sq === last.to)) d.classList.add('last');
    if (sq === selected) d.classList.add('sel');
    if (sq === checkSq) d.classList.add('check');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (targets.has(sq)) d.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys.draw(frag, A.flipped, sq => squareName(sq, pos.board.get(sq)) + (sq === selected ? ' · picked up' : targets.has(sq) ? ' · can move here' : ''));
  keys.say(last ? `${pos.turn === 'white' ? 'Black' : 'White'}: ${spoken(sans[A.idx - 1])}` : '', A.idx);
  if (!editing) maybeAnimate($('board'), last, A.flipped, A.idx + ':' + A.moves.slice(0, A.idx).join(''));
  $('side-dot').style.background = pos.turn === 'white' ? '#f2f2f2' : '#222';
  if (editing) { $('status-text').textContent = 'Setting up a position'; $('draw').innerHTML = ''; return; }
  const p0 = cur();
  $('status-text').textContent = p0.isCheckmate() ? `Checkmate — ${p0.turn === 'white' ? 'Black' : 'White'} wins` : p0.isStalemate() ? 'Stalemate' : p0.isInsufficientMaterial() ? 'Draw: not enough pieces to checkmate' : `${p0.turn === 'white' ? 'White' : 'Black'} to move`;
  renderDraw();
  const start = positions[0];
  let html = '', num = start.fullmoves; const blackFirst = start.turn === 'black';
  sans.forEach((s, i) => {
    const white = blackFirst ? i % 2 === 1 : i % 2 === 0;
    const cls = `mv${i + 1 === A.idx ? ' at' : ''}`;
    if (white) html += `<span class="num">${num}.</span><span class="${cls}" data-i="${i + 1}">${esc(s)}</span> `;
    else { html += (i === 0 ? `<span class="num">${num}…</span>` : '') + `<span class="${cls}" data-i="${i + 1}">${esc(s)}</span> `; num++; }
  });
  $('moves').innerHTML = html || '<span class="muted small">Play a move on the board.</span>';
  for (const el of $('moves').querySelectorAll('[data-i]')) el.onclick = () => go(+el.dataset.i);
  // What is being typed stays, unless the board shows another position now.
  const fen = makeFen(p0.toSetup()), moved = fen !== shownFen; shownFen = fen;
  if (moved || document.activeElement !== $('note')) $('note').value = A.notes[posKey(p0)] || '';
  if (moved || document.activeElement !== $('fen')) $('fen').value = fen;
  $('b-drawmode').classList.toggle('on', drawMode);
}
function askPromotion(c) {
  return new Promise(ok => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" aria-label="${r}" style="background-image:url('${pieceImg(c, r)}')"></button>`).join('');
    $('promo').hidden = false;
    const res = promoKeys(keys, $('promo'), ok);
    const fin = r => { $('promo').hidden = true; res(r); };
    for (const b of row.querySelectorAll('button')) b.onclick = () => fin(b.dataset.r);
    $('promo-cancel').onclick = () => fin(null);
  });
}
async function moveTo(from, to) {
  const pos = cur(), p = pos.board.get(from);
  let promotion;
  if (p && p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) { promotion = await askPromotion(p.color); if (!promotion) { render(); return; } }
  play({ from, to, promotion });
}

// ---------------------------------------------------------------- position editor
const PAL = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'x', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP', ''];
const ROLE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
function openEditor() {
  const setup = cur().toSetup();
  editing = { pos: Chess.fromSetup(setup).unwrap() };
  editing.board = setup.board.clone ? setup.board.clone() : setup.board;
  editing.was = setup;
  $('editor').hidden = false; $('ed-turn').value = cur().turn; $('ed-err').textContent = '';
  renderPalette(); render();
}
function edSetup() { return { board: editing.board, pockets: undefined, turn: $('ed-turn').value, castlingRights: rightsNow(), epSquare: undefined, remainingChecks: undefined, halfmoves: 0, fullmoves: 1 }; }
function castlingFor(board) {
  let set = [];
  const has = (sq, c, r) => { const p = board.get(sq); return p && p.color === c && p.role === r; };
  if (has(4, 'white', 'king')) { if (has(7, 'white', 'rook')) set.push(7); if (has(0, 'white', 'rook')) set.push(0); }
  if (has(60, 'black', 'king')) { if (has(63, 'black', 'rook')) set.push(63); if (has(56, 'black', 'rook')) set.push(56); }
  return set.reduce((s, sq) => s.with(sq), SquareSet.empty());
}
// Kings and rooks that were not touched keep the right they had, or stay without it. Pieces put on their first squares get it.
function rightsNow() {
  let rights = castlingFor(editing.board);
  const was = editing.was; if (!was) return rights;
  const had = was.castlingRights;
  for (const color of ['white', 'black']) {
    const king = was.board.kingOf(color), still = sq => { const p = editing.board.get(sq), q = was.board.get(sq); return p && q && p.color === color && q.color === color && p.role === q.role; };
    if (king === undefined || !still(king)) continue;
    for (const rook of was.board.pieces(color, 'rook')) if (still(rook)) rights = had.has(rook) ? rights.with(rook) : rights.without(rook);
  }
  return rights;
}
function edRefresh() { editing.pos = { board: editing.board, turn: $('ed-turn').value, isCheck: () => false }; render(); }
function renderPalette() {
  $('palette').innerHTML = PAL.map(k => k === '' ? '<span></span>' : k === 'x' ? `<button data-k="x" class="${edPiece === 'x' ? 'on' : ''}" title="Eraser">🗑</button>`
    : `<button data-k="${k}" aria-label="${k[0] === 'w' ? 'white' : 'black'} ${ROLE[k[1]]}" class="${edPiece === k ? 'on' : ''}" style="background-image:url('${pieceImg(k[0] === 'w' ? 'white' : 'black', ROLE[k[1]])}')"></button>`).join('');
  for (const b of $('palette').querySelectorAll('button')) b.onclick = () => { edPiece = b.dataset.k; renderPalette(); };
}
function edTap(sq) {
  const cur = editing.board.get(sq);
  if (edPiece === 'x') editing.board.take(sq);
  else {
    const want = { color: edPiece[0] === 'w' ? 'white' : 'black', role: ROLE[edPiece[1]] };
    if (cur && cur.color === want.color && cur.role === want.role) editing.board.take(sq); else editing.board.set(sq, want);
  }
  edRefresh();
}
function edClose() { editing = null; $('editor').hidden = true; }
function edDone() {
  // Nothing was changed: the moves stay, and so does taking en passant.
  const was = cur().toSetup();
  if (makeFen({ ...edSetup(), epSquare: was.epSquare, halfmoves: was.halfmoves, fullmoves: was.fullmoves }) === makeFen(was)) { edClose(); render(); analyse(); return true; }
  const r = Chess.fromSetup(edSetup());
  if (r.isErr) {
    const e = String(r.error && r.error.message || r.error);
    $('ed-err').textContent = /KINGS|Kings|EMPTY/i.test(e) ? 'Each side needs exactly one king.' : /OPPOSITE_CHECK|opposite/i.test(e) ? "The side that isn't to move is in check — that can't happen." : /PAWNS|pawn/i.test(e) ? 'Pawns cannot stand on the first or last rank.' : 'That position is not legal: ' + e;
    return;
  }
  A.start = makeFen(r.value.toSetup()); A.moves = []; A.idx = 0;
  edClose(); rebuild(); save(); render(); analyse(); return true;
}

// ---------------------------------------------------------------- input
function sqAt(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest('#board .sq'); return s ? parseSquare(s.dataset.sq) : undefined; }
let press = null;
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
// A square was tapped or chosen with the keyboard. Returns true if it picked a piece up.
function choose(sq) {
  const pos = cur(), p = pos.board.get(sq);
  if (selected !== null && targets.has(sq)) { moveTo(selected, targets.get(sq)); return false; }
  const mine = !!p && p.color === pos.turn;
  selected = mine ? sq : null; targets = mine ? destsFor(pos, sq) : new Map(); render();
  return mine;
}
function setupInput() {
  const board = $('board');
  keys = boardKeys(board, sq => { if (editing) edTap(sq); else choose(sq); });
  board.addEventListener('contextmenu', e => e.preventDefault());
  board.addEventListener('pointerdown', e => {
    if (press && press.ghost && press.id !== e.pointerId) return; // another finger, while a piece is being dragged
    const sq = sqAt(e.clientX, e.clientY); if (sq === undefined) return;
    if (editing) { e.preventDefault(); edTap(sq); return; }
    if (e.button === 2 || drawMode) { e.preventDefault(); drawStart = sq; return; }
    if (targets.has(sq) || (cur().board.get(sq) || {}).color === cur().turn) e.preventDefault();
    if (!choose(sq)) return;
    const pcEl = board.querySelector(`.sq[data-sq="${makeSquare(sq)}"] .pc`);
    press = { id: e.pointerId, sq, x: e.clientX, y: e.clientY, ghost: null, size: board.getBoundingClientRect().width / 8, img: pcEl && pcEl.style.backgroundImage };
    board.setPointerCapture && board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', e => {
    if (!press || press.id !== e.pointerId) return;
    if (!press.ghost && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6 && press.img) {
      press.ghost = document.createElement('div'); press.ghost.className = 'ghost';
      press.ghost.style.width = press.ghost.style.height = press.size + 'px'; press.ghost.style.backgroundImage = press.img;
      document.body.appendChild(press.ghost);
    }
    if (press.ghost) { press.ghost.style.left = (e.clientX - press.size / 2) + 'px'; press.ghost.style.top = (e.clientY - press.size / 2) + 'px'; }
  });
  board.addEventListener('pointerup', e => {
    if (drawStart !== null) { const to = sqAt(e.clientX, e.clientY); if (to !== undefined) toggleMark(drawStart, to); drawStart = null; return; }
    if (!press || press.id !== e.pointerId) return;
    const p = press; press = null;
    if (p.ghost) { p.ghost.remove(); const to = sqAt(e.clientX, e.clientY); if (to !== undefined && targets.has(to)) { markDragDrop(); moveTo(p.sq, targets.get(to)); } else render(); }
  });  board.addEventListener('pointercancel', e => { drawStart = null; if (press && press.id !== e.pointerId) return; if (press && press.ghost) press.ghost.remove(); press = null; render(); });

}

function boot() {
  // ?fen=...&moves=e2e4,e7e5 opens a position (from a game review or the database).
  const q = new URLSearchParams(location.search);
  if (q.get('fen')) {
    try { Chess.fromSetup(parseFen(q.get('fen')).unwrap()).unwrap(); A.start = q.get('fen'); A.moves = (q.get('moves') || '').split(',').filter(Boolean); A.idx = +(q.get('ply') || A.moves.length); } catch (e) {}
    history.replaceState(null, '', '/analysis');
  }
  rebuild(); setupInput(); render(); analyse();
  $('colors').innerHTML = Object.entries(COLORS).map(([k, c]) => `<button data-c="${k}" class="${k === color ? 'on' : ''}" style="background:${c}" title="${k}"></button>`).join('');
  for (const b of $('colors').querySelectorAll('button')) b.onclick = () => { color = b.dataset.c; for (const o of $('colors').querySelectorAll('button')) o.classList.toggle('on', o === b); };
  $('b-first').onclick = () => go(0); $('b-prev').onclick = () => go(A.idx - 1); $('b-next').onclick = () => go(A.idx + 1); $('b-last').onclick = () => go(mvs.length);
  $('b-flip').onclick = () => { A.flipped = !A.flipped; save(); render(); $('evbar').classList.toggle('flip', A.flipped); renderLines(); };
  $('b-drawmode').onclick = () => { drawMode = !drawMode; selected = null; targets = new Map(); render(); };
  $('b-clear').onclick = () => { delete A.marks[posKey(cur())]; save(posKey(cur())); renderDraw(); };
  $('b-reset').onclick = () => { edClose(); A.start = INITIAL_FEN; A.moves = []; A.idx = 0; rebuild(); save(); render(); analyse(); };
  $('b-edit').onclick = openEditor;
  $('ed-done').onclick = edDone;
  $('ed-cancel').onclick = () => { edClose(); render(); };
  $('ed-start').onclick = () => { editing.was = null; editing.board = Chess.default().board.clone(); $('ed-turn').value = 'white'; edRefresh(); };
  $('ed-empty').onclick = () => { editing.was = null; editing.board = Chess.default().board.clone(); for (const sq of [...editing.board.occupied]) editing.board.take(sq); edRefresh(); };
  $('ed-turn').onchange = edRefresh;
  $('eng-on').onchange = analyse;
  $('note').oninput = () => { const k = posKey(cur()), t = $('note').value; if (t.trim()) A.notes[k] = t; else delete A.notes[k]; save(k); };
  $('fen-load').onclick = () => {
    try { const p = Chess.fromSetup(parseFen($('fen').value.trim()).unwrap()).unwrap(); edClose(); A.start = makeFen(p.toSetup()); A.moves = []; A.idx = 0; $('fen-err').textContent = ''; rebuild(); save(); render(); analyse(); }
    catch (e) { $('fen-err').textContent = 'That FEN is not a legal position.'; }
  };
  $('fen-copy').onclick = () => navigator.clipboard && navigator.clipboard.writeText($('fen').value);
  $('play-here').onclick = () => {
    if (editing && !edDone()) { $('ed-err').scrollIntoView({ block: 'center' }); return; } // the position that is being set up
    const p = cur();
    if (p.isEnd()) { $('fen-err').textContent = 'This position is already over.'; return; }
    location.href = '/guest?fen=' + encodeURIComponent(makeFen(p.toSetup())) + '&side=' + p.turn; // /guest passes it on (and lets visitors without an account play)
  };
  $('pgn-copy').onclick = () => {
    const start = positions[0]; let out = '', num = start.fullmoves;
    sans.forEach((s, i) => { const w = start.turn === 'black' ? i % 2 === 1 : i % 2 === 0; if (w) out += `${num}. ${s} `; else { out += (i === 0 ? `${num}... ` : '') + s + ' '; num++; } });
    const head = A.start !== INITIAL_FEN ? `[SetUp "1"]\n[FEN "${A.start}"]\n\n` : '';
    navigator.clipboard && navigator.clipboard.writeText(head + out.trim());
  };
  document.addEventListener('keydown', e => { if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' || !$('promo').hidden) return; if (e.key === 'ArrowRight') go(A.idx + 1); if (e.key === 'ArrowLeft') go(A.idx - 1); });
  window.__an = { get A() { return A; }, play: u => play(parseUci(u)), go, toggleMark, openEditor, edTap, edDone, get eng() { return eng; }, setPiece: k => { edPiece = k; } };
}
document.addEventListener('DOMContentLoaded', boot);
