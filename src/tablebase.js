// CheckBlitz endgame tablebase: exact results for every position with up to 7 pieces,
// every move ranked, and play against perfect play. Lookups go through /api/tablebase.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen, EMPTY_FEN } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare, squareRank, squareFile, opposite } from 'chessops/util';
import { SquareSet } from 'chessops/squareSet';
import { pieceImg, THEME_PAIRS, volume, maybeAnimate, markDragDrop } from './style.js';
import { boardKeys, promoKeys, spoken, squareName } from './board-keys.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => s[0].toUpperCase() + s.slice(1);

const EXAMPLES = [
  ['King and queen vs king', '8/8/8/4k3/8/8/8/4K2Q w - - 0 1'],
  ['King and rook vs king', '8/8/8/4k3/8/8/8/R3K3 w - - 0 1'],
  ['Two bishops mate', '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1'],
  ['Bishop and knight mate (the hardest basic mate)', '8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1'],
  ['King and pawn vs king', '8/8/8/8/4k3/8/4P3/4K3 w - - 0 1'],
  ['Lucena position (rook endgame win)', '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1'],
  ['Philidor defence: rook on the 6th rank', '4k3/8/r7/4PK2/8/8/8/7R b - - 0 1'],
  ['Queen vs rook', '8/2k5/3r4/8/8/8/8/1Q2K3 w - - 0 1'],
  ['Rook and two pawns vs rook and pawn (7 pieces)', '8/6k1/6p1/8/5PKP/8/8/r6R w - - 0 1'],
];

// ---------------------------------------------------------------- state
let start = null;          // FEN the line started from
let pos = null;            // current position
let line = [];             // [{ uci, san, before }]
let flipped = false, editing = false, pick = 'wq', selected = null, targets = new Map();
let vs = 'none', busy = false, judge = '';
const cache = new Map();   // fen -> tablebase answer
let shown = null;          // answer for the current position

// ---------------------------------------------------------------- tablebase lookups
const key = p => { const f = makeFen(p.toSetup()).split(' '); f[4] = '0'; f[5] = '1'; return f.join(' '); };
async function lookup(p) {
  const fen = key(p);
  if (cache.has(fen)) return cache.get(fen);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch('/api/tablebase?fen=' + encodeURIComponent(fen), { credentials: 'same-origin' });
      if (r.status === 401) { location.href = '/login'; return null; }
      const j = await r.json();
      if (r.status === 503 && attempt < 2) { await new Promise(res => setTimeout(res, 1500)); continue; }
      if (!r.ok) return { error: j.error || 'The tablebase could not answer.' };
      cache.set(fen, j);
      return j;
    } catch (e) {
      if (attempt === 2) return { error: navigator.onLine === false ? 'You are offline: the tablebase needs internet.' : 'The tablebase could not be reached.' };
    }
  }
  return { error: 'The tablebase is busy. Try again in a moment.' };
}
// Result for the side to move -> 'win' | 'draw' | 'loss' (+ notes).
function outcomeOf(cat) {
  if (cat === 'win' || cat === 'syzygy-win' || cat === 'maybe-win') return 'win';
  if (cat === 'loss' || cat === 'syzygy-loss' || cat === 'maybe-loss') return 'loss';
  return 'draw'; // draw, cursed-win, blessed-loss, unknown
}
const flip = o => (o === 'win' ? 'loss' : o === 'loss' ? 'win' : 'draw');
const flipCat = c => ({ win: 'loss', loss: 'win', 'syzygy-win': 'syzygy-loss', 'syzygy-loss': 'syzygy-win', 'maybe-win': 'maybe-loss', 'maybe-loss': 'maybe-win', 'cursed-win': 'blessed-loss', 'blessed-loss': 'cursed-win' }[c] || c);
const movesToMate = plies => Math.ceil(Math.abs(plies) / 2);

// ---------------------------------------------------------------- moving
function setStart(fen) {
  const setup = parseFen(fen);
  if (setup.isErr) return 'That FEN is not valid.';
  const p = Chess.fromSetup(setup.value);
  if (p.isErr) return 'That position is not legal (check the kings, and pawns can\'t stand on the first or last rank).';
  const n = [...p.value.board.occupied].length;
  if (n > 7) return `That position has ${n} pieces. The tablebase covers up to 7 (kings included).`;
  // Tablebases have no castling: drop any castling rights.
  const s = setup.value; s.castlingRights = SquareSet.empty();
  start = makeFen(Chess.fromSetup(s).unwrap().toSetup());
  pos = Chess.fromSetup(parseFen(start).unwrap()).unwrap();
  line = []; selected = null; targets = new Map(); judge = '';
  flipped = pos.turn === 'black' && vs !== 'white';
  if (vs !== 'none') flipped = vs === 'black';
  history.replaceState(null, '', '/endgames/tablebase?fen=' + encodeURIComponent(start).replace(/%20/g, '_'));
  refresh();
  return null;
}
function play(uci, byComputer) {
  const m = normalizeMove(pos, parseUci(uci));
  if (!pos.isLegal(m)) return false;
  const before = pos.clone();
  const san = makeSan(pos, m);
  const was = shown && !shown.error ? outcomeOf(shown.category) : null;
  const best = shown && !shown.error && shown.moves && shown.moves[0] ? shown.moves[0].uci : null;
  const info = shown && !shown.error && shown.moves ? shown.moves.find(x => x.uci === makeUci(m) || x.uci === uci) : null;
  // Another move can win just as fast. Without the number of moves to mate, nobody knows which is the fastest.
  const top = shown && !shown.error && shown.moves && shown.moves[0], known = !!(top && info && top.dtm != null && info.dtm != null);
  const asFast = known && Math.abs(info.dtm) === Math.abs(top.dtm) && outcomeOf(info.category) === outcomeOf(top.category);
  pos.play(m);
  line.push({ uci: makeUci(m), san, before });
  selected = null; targets = new Map();
  if (!byComputer && was && info) {
    const now = flip(outcomeOf(info.category));
    if (was === 'win' && now !== 'win') judge = `<span style="color:var(--bad-ink)">✗ ${esc(san)} throws away the win: ${now === 'draw' ? 'it is a draw now' : 'you are now losing'}.</span>`;
    else if (was === 'draw' && now === 'loss') judge = `<span style="color:var(--bad-ink)">✗ ${esc(san)} loses: the position was a draw.</span>`;
    else if (best && (info.uci === best || asFast)) judge = `<span style="color:var(--good-ink)">✓ ${esc(san)} is a perfect move.</span>`;
    else judge = `<span style="color:var(--good-ink)">✓ ${esc(san)} keeps the ${was === 'win' ? 'win' : was === 'draw' ? 'draw' : 'result'}</span>${was === 'win' && known ? ' <span class="muted">(but not the fastest way)</span>' : ''}.`;
  }
  refresh();
  return true;
}
function takeBack() {
  if (!line.length || busy) return;
  let n = 1;
  if (vs !== 'none' && line.length >= 2 && line[line.length - 1].before.turn !== vs) n = 2;
  for (let i = 0; i < n && line.length; i++) pos = line.pop().before;
  judge = ''; selected = null; targets = new Map();
  refresh();
}
const computerTurn = () => vs !== 'none' && pos.turn !== vs && !pos.isEnd();

async function refresh() {
  render();
  const at = key(pos);
  shown = null;
  renderVerdict();
  if (pos.isEnd()) { renderMoves(); return; }
  const ans = await lookup(pos);
  if (editing || key(pos) !== at) return;
  shown = ans;
  renderVerdict(); renderMoves(); render();
  if (computerTurn() && ans && !ans.error && ans.moves && ans.moves.length) {
    busy = true; render();
    await new Promise(r => setTimeout(r, 450));
    busy = false;
    if (key(pos) === at && computerTurn()) play(ans.moves[0].uci, true);
  }
}

// ---------------------------------------------------------------- rendering
function renderVerdict() {
  if (editing) return;
  const v = $('verdict'), big = $('v-big'), sub = $('v-sub');
  const stm = cap(pos.turn), other = cap(opposite(pos.turn));
  v.className = 'verdict';
  if (pos.isCheckmate()) { big.textContent = `Checkmate: ${other} wins`; sub.textContent = ''; v.classList.add(pos.turn === 'white' ? 'loss' : 'win'); return; }
  if (pos.isStalemate()) { big.textContent = 'Stalemate: draw'; sub.textContent = ''; return; }
  if (pos.isInsufficientMaterial()) { big.textContent = 'Draw: not enough material to mate'; sub.textContent = ''; return; }
  if (!shown) { big.textContent = 'Looking it up…'; sub.textContent = `${stm} to move`; return; }
  if (shown.error) { big.textContent = shown.error; sub.textContent = ''; v.classList.add('bad'); return; }
  const c = shown.category, o = outcomeOf(c);
  const winner = o === 'win' ? pos.turn : o === 'loss' ? opposite(pos.turn) : null;
  if (c === 'cursed-win' || c === 'blessed-loss') {
    big.textContent = 'Draw (50-move rule)';
    sub.textContent = `${cap(c === 'cursed-win' ? pos.turn : opposite(pos.turn))} would win, but can't force it within the 50-move rule.`;
    return;
  }
  big.textContent = winner ? `${cap(winner)} wins` : 'Draw';
  if (c.startsWith('maybe') || c === 'unknown') big.textContent += ' (probably)';
  const bits = [`${stm} to move`];
  if (winner && shown.dtm != null) bits.push(`mate in ${movesToMate(shown.dtm)}`);
  else if (winner && shown.dtz != null) bits.push(`${Math.ceil(Math.abs(shown.dtz) / 2)} moves to the next capture or pawn move`);
  if (!winner) bits.push('with best play from both sides');
  sub.textContent = bits.join(' · ');
  if (winner) v.classList.add(winner === (vs === 'none' ? 'white' : vs) ? 'win' : 'loss');
}
function moveLabel(m) {
  const o = flip(outcomeOf(m.category));
  const c = flipCat(m.category);
  if (m.checkmate) return { o: 'win', txt: 'Checkmate!' };
  if (m.stalemate) return { o: 'draw', txt: 'Stalemate (draw)' };
  if (c === 'cursed-win') return { o: 'draw', txt: 'Win, but drawn by the 50-move rule' };
  if (c === 'blessed-loss') return { o: 'draw', txt: 'Loses, but saved by the 50-move rule' };
  if (o === 'win') return { o, txt: m.dtm != null ? `Wins · mate in ${Math.ceil((Math.abs(m.dtm) + 1) / 2)}` : 'Wins' };
  if (o === 'loss') return { o, txt: m.dtm != null ? `Loses · mated in ${movesToMate(m.dtm)}` : 'Loses' };
  return { o, txt: m.insufficient_material ? 'Draw (not enough material)' : 'Draw' };
}
function renderMoves() {
  if (editing) return;
  const el = $('moves');
  if (pos.isEnd()) { el.innerHTML = '<div class="muted small">The game is over.</div>'; return; }
  if (!shown) { el.innerHTML = '<div class="muted small">Looking it up…</div>'; return; }
  if (shown.error || !shown.moves) { el.innerHTML = `<div class="muted small">${esc(shown.error || 'No moves.')}</div>`; return; }
  el.innerHTML = shown.moves.map((m, i) => {
    const L = moveLabel(m);
    return `<button class="mv ${L.o}" data-uci="${esc(m.uci)}"><b>${esc(m.san)}</b><span>${esc(L.txt)}${i === 0 ? ' · best' : ''}</span></button>`;
  }).join('');
  for (const b of el.querySelectorAll('.mv')) b.onclick = () => { if (!busy && !computerTurn()) play(b.dataset.uci, false); };
}
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
function render() {
  const frag = document.createDocumentFragment();
  const checkSq = !editing && pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  const last = line.length ? normalizeMove(line[line.length - 1].before, parseUci(line[line.length - 1].uci)) : null;
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (!editing && last && (sq === last.from || sq === last.to)) d.classList.add('last');
    if (sq === selected) d.classList.add('sel');
    if (sq === checkSq) d.classList.add('check');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (targets.has(sq)) d.classList.add(p ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys.draw(frag, flipped, sq => squareName(sq, pos.board.get(sq)) + (sq === selected ? ' · picked up' : targets.has(sq) ? ' · can move here' : ''));
  keys.say(!editing && line.length ? `${pos.turn === 'white' ? 'Black' : 'White'}: ${spoken(line[line.length - 1].san)}` : '', line.length);
  // move list text
  let txt = '', n = parseInt(start.split(' ')[5], 10) || 1;
  line.forEach((x, i) => {
    if (x.before.turn === 'white') txt += `${n}. ${x.san} `;
    else { txt += (i === 0 ? `${n}… ` : '') + x.san + ' '; n++; }
  });
  $('hist').innerHTML = (txt ? esc(txt) : '') + (judge ? (txt ? '<br>' : '') + judge : '');
  $('b-back').disabled = !line.length || busy;
  $('b-reset').disabled = !line.length || busy;
  $('play-btns').hidden = editing;
}

// ---------------------------------------------------------------- board input (tap to move, or tap to edit)
function askPromotion(color) {
  return new Promise(ok => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" style="background-image:url('${pieceImg(color, r)}')" aria-label="${r}"></button>`).join('');
    $('promo').hidden = false;
    const res = promoKeys(keys, $('promo'), ok);
    const done = r => { $('promo').hidden = true; res(r); };
    for (const b of row.querySelectorAll('button')) b.onclick = () => done(b.dataset.r);
    $('promo-cancel').onclick = () => done(null);
  });
}
async function onSquare(sq) {
  if (editing) return editSquare(sq);
  if (busy || computerTurn() || pos.isEnd()) return;
  if (selected !== null && targets.has(sq)) {
    let mv = { from: selected, to: sq };
    const p = pos.board.get(selected);
    if (p.role === 'pawn' && (squareRank(sq) === 7 || squareRank(sq) === 0)) {
      const role = await askPromotion(p.color);
      if (!role) { selected = null; targets = new Map(); render(); return; }
      mv.promotion = role;
    }
    play(makeUci(mv), false);
    return;
  }
  const p = pos.board.get(sq);
  if (p && p.color === pos.turn) { selected = sq; targets = new Map([...pos.dests(sq)].map(t => [t, true])); }
  else { selected = null; targets = new Map(); }
  render();
}

// ---------------------------------------------------------------- position editor
const ROLE = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
let draft = null; // setup being edited
function openEditor() {
  editing = true; selected = null; targets = new Map();
  draft = pos.toSetup();
  $('editor').hidden = false; $('e-turn').value = pos.turn; $('e-msg').textContent = ''; $('e-fen').value = '';
  pos = editPos();
  render();
  $('verdict').className = 'verdict';
  $('v-big').textContent = 'Setting up…'; $('v-sub').textContent = 'Tap squares to place pieces, then press Done.';
}
function editPos() {
  // A loose position object for drawing only (may be illegal while editing).
  const s = draft;
  return { board: s.board, turn: s.turn, isCheck: () => false, isEnd: () => false, clone() { return this; } };
}
function editSquare(sq) {
  const color = pick[0] === 'w' ? 'white' : 'black', role = ROLE[pick[1]];
  const cur = draft.board.get(sq);
  if (pick === 'x' || (cur && cur.color === color && cur.role === role)) draft.board.take(sq);
  else {
    if (role === 'king') for (const s of [...draft.board.occupied]) { const q = draft.board.get(s); if (q && q.role === 'king' && q.color === color) draft.board.take(s); }
    if (role === 'pawn' && (squareRank(sq) === 0 || squareRank(sq) === 7)) { $('e-msg').textContent = 'Pawns can\'t stand on the first or last rank.'; return; }
    draft.board.set(sq, { color, role });
  }
  const n = [...draft.board.occupied].length;
  $('e-msg').textContent = n > 7 ? `${n} pieces: remove ${n - 7} (the tablebase covers up to 7).` : '';
  pos = editPos(); render();
}
function finishEditor() {
  draft.turn = $('e-turn').value;
  draft.epSquare = undefined;
  draft.halfmoves = 0; draft.fullmoves = 1;
  const fen = makeFen(draft);
  editing = false;
  const msg = setStart(fen);
  if (msg) { editing = true; pos = editPos(); $('e-msg').textContent = msg; render(); return; }
  $('editor').hidden = true;
}

// ---------------------------------------------------------------- boot
function boot() {
  keys = boardKeys($('board'), onSquare);
  $('board').addEventListener('click', e => {
    const s = e.target.closest('.sq');
    if (s) onSquare(parseSquare(s.dataset.sq));
  });
  $('palette').innerHTML = ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'x', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'].map(k => k === 'x'
    ? '<button class="erase" data-k="x" title="Remove pieces">✕</button>'
    : `<button data-k="${k}" style="background-image:url('${pieceImg(k[0] === 'w' ? 'white' : 'black', ROLE[k[1]])}')" aria-label="${k[0] === 'w' ? 'white' : 'black'} ${ROLE[k[1]]}"></button>`).join('');
  const syncPal = () => { for (const b of $('palette').querySelectorAll('button')) b.classList.toggle('on', b.dataset.k === pick); };
  for (const b of $('palette').querySelectorAll('button')) b.onclick = () => { pick = b.dataset.k; syncPal(); };
  syncPal();
  $('examples').innerHTML = '<option value="">Choose a position…</option>' + EXAMPLES.map(([n, f], i) => `<option value="${i}">${esc(n)}</option>`).join('');
  $('examples').onchange = e => {
    if (e.target.value === '') return;
    if (editing) { editing = false; $('editor').hidden = true; }
    const msg = setStart(EXAMPLES[+e.target.value][1]);
    if (msg) { judge = `<span style="color:var(--bad-ink)">${esc(msg)}</span>`; render(); }
  };
  $('b-back').onclick = takeBack;
  $('b-reset').onclick = () => setStart(start);
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  $('b-edit').onclick = openEditor;
  $('e-clear').onclick = () => { draft = parseFen(EMPTY_FEN).unwrap(); pos = editPos(); render(); };
  $('e-done').onclick = finishEditor;
  $('e-fen-go').onclick = () => { editing = false; const msg = setStart($('e-fen').value.trim().replace(/_/g, ' ')); if (msg) { editing = true; $('e-msg').textContent = msg; } else $('editor').hidden = true; };
  $('vs').onchange = e => { vs = e.target.value; judge = ''; if (vs !== 'none') flipped = vs === 'black'; refresh(); };
  const q = new URLSearchParams(location.search).get('fen');
  const msg = q ? setStart(q.replace(/_/g, ' ')) : 'x';
  if (msg) { setStart(EXAMPLES[5][1]); $('examples').value = '5'; if (q) judge = `<span style="color:var(--bad-ink)">${esc(msg)}</span>`; render(); }
  window.__tb = { get pos() { return pos; }, get shown() { return shown; }, get line() { return line; }, play, setStart, key, get busy() { return busy; } };
}
document.addEventListener('DOMContentLoaded', boot);
