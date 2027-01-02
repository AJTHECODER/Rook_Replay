// CheckBlitz opening repertoire: save your lines for White and Black and drill them with spaced repetition.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare } from 'chessops/util';
import { glide, pieceImg, readSettings, applyBoardTheme, maybeAnimate, markDragDrop } from './style.js';
import { destsFor } from './moves.js';
import { loadOpenings, openingsList, openingFor, searchable } from './opening-names.js';
import { limitPopup, loadPlan } from './plan.js';
import { moveSound, moveKind, tone } from './move-sounds.js';
import { replay, keyOf, answersIn, nextCardState, DAY } from './repertoire-core.js';
import { boardKeys, promoKeys, saidMove, squareName } from './board-keys.js';
const FREE_LINES = 3; // per colour on the Free plan
let pro = true;
loadPlan().then(p => { pro = !!p.pro; });

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOCAL = 'rook-replay-repertoire';
applyBoardTheme(readSettings().theme);

let R = { white: [], black: [], cards: {} }; // lines: { name, moves:[uci] }, cards: key -> { box, due }
let side = 'white';
let B = { moves: [] };          // the line being built
let D = null;                   // drill: { queue:[key], key, card, prefix, answer, pos, wrong }
let selected = null, targets = new Map(), hintSq = null;

// ---------------------------------------------------------------- storage (account, with a local copy)
// Saving replaces everything the account has, so nothing is sent before the account's own lines have been loaded: after a
// failed load this page may know none of them. Each change also waits in `todo` until it is saved, here and in the
// browser's copy, and is made again on what the account has when that is loaded.
// base: the account's version these lines come from. If another tab or device saved since, they are loaded again first.
//   { add: [colour, line] }, { del: [colour, moves] }, { card: [key, card] }
let todo = [], loaded = false, base = 0, sending = false, saveTimer = null;
const lineKey = l => l.moves.join(' ');
function apply(c) {
  if (c.add) { const [color, line] = c.add; if (!R[color].some(l => lineKey(l) === lineKey(line))) R[color].push(line); }
  if (c.del) {
    const [color, moves] = c.del; R[color] = R[color].filter(l => lineKey(l) !== moves);
    // Its cards go too, unless another line has the same position: another move there would be taken for learned.
    const left = answersIn(R, color);
    for (const k of Object.keys(R.cards)) if (k.startsWith(color + ':') && !left.has(k)) delete R.cards[k];
  }
  if (c.card) R.cards[c.card[0]] = c.card[1];
}
const keep = () => { try { localStorage.setItem(LOCAL, JSON.stringify({ ...R, todo })); } catch (e) {} };
function change(c) { apply(c); todo.push(c); keep(); saveSoon(500); }
function saveSoon(ms) { clearTimeout(saveTimer); saveTimer = setTimeout(save, ms); }
function note(text) { $('unsaved').hidden = !text; $('unsaved').textContent = text || ''; }
async function load() {
  try {
    const l = JSON.parse(localStorage.getItem(LOCAL) || 'null');
    if (l && !todo.length) { todo = Array.isArray(l.todo) ? l.todo : []; delete l.todo; R = Object.assign(R, l); }
  } catch (e) {}
  await loadAccount();
}
// Returns true when the account's lines are here. If not, it is tried again until they are.
async function loadAccount() {
  let status = 0;
  try {
    const r = await fetch('/api/repertoire', { credentials: 'same-origin' }); status = r.status;
    if (r.ok) {
      const j = await r.json();
      if (j.data) R = Object.assign({ white: [], black: [], cards: {} }, j.data);
      base = j.updated || 0; todo.forEach(apply); loaded = true; keep(); note('');
      if (todo.length) saveSoon(0);
      return true;
    }
  } catch (e) {}
  if (status === 401) note('You are logged out. Log in again to see and save all your lines.');
  else { note(`Your lines could not be loaded from your account. ${todo.length ? 'What you add is kept here. ' : ''}Trying again…`); saveSoon(8000); }
  return false;
}
async function save() {
  if (sending) return;
  sending = true;
  try {
    if (!loaded) { if (await loadAccount() && !D) { render(); renderSide(); } return; }
    if (!todo.length) return;
    const n = todo.length;
    let r = null, j = {};
    try { r = await fetch('/api/repertoire', { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: R, base }) }); j = await r.json().catch(() => ({})); } catch (e) {}
    if (r && r.ok) { base = j.updated; todo = todo.slice(n); keep(); note(''); if (todo.length) saveSoon(500); }
    else if (r && r.status === 409) { loaded = false; if (await loadAccount() && !D) { render(); renderSide(); } }
    else if (r && r.status === 401) note('Not saved yet: you are logged out. Log in again and it will be saved.');
    else if (r && r.status < 500) { // the account can't take it, for example over the Free plan's number of lines: back to what it has
      todo = []; loaded = false;
      if (await loadAccount()) { if (!D) { render(); renderSide(); } note('Your last change was not saved. ' + (j.error || '')); }
    } else { note('Not saved yet. Check your internet connection. Trying again…'); saveSoon(8000); }
  } finally { sending = false; }
}
// Saved in another tab: this one gets those lines too.
window.addEventListener('storage', e => {
  if (e.key !== LOCAL || !e.newValue) return;
  let theirs = null; try { theirs = JSON.parse(e.newValue); } catch (x) {}
  if (theirs && !(theirs.todo || []).length) { loaded = false; saveSoon(0); }
});
window.addEventListener('online', () => { if (!loaded || todo.length) saveSoon(0); });

// ---------------------------------------------------------------- positions and cards
const answers = color => answersIn(R, color); // every position in my lines where it's my move, with my answer
function lineText(moves) {
  const { sans } = replay(moves); let out = '';
  sans.forEach((s, i) => { out += (i % 2 === 0 ? `${i / 2 + 1}.` : '') + s + ' '; });
  return out.trim();
}
// Adding a line: my moves must not contradict moves already in the repertoire.
function addLine(moves, name) {
  if (!moves.length) return 'Play some moves first.';
  const color = side, { positions } = replay(moves);
  if (!moves.some((_, i) => positions[i].turn === color)) return `This line has no ${color === 'white' ? 'White' : 'Black'} moves for you to learn.`;
  const known = answers(color);
  for (let i = 0; i < moves.length; i++) {
    if (positions[i].turn !== color) continue;
    const k = keyOf(color, positions[i]), a = known.get(k);
    if (a && a.answer !== moves[i]) {
      const p = positions[i];
      return `After ${lineText(moves.slice(0, i)) || 'the start'} your repertoire already plays ${makeSan(p, normalizeMove(p, parseUci(a.answer)))}, not ${makeSan(p, normalizeMove(p, parseUci(moves[i])))}. Delete that line first if you want to change it.`;
    }
  }
  if (R[color].some(l => l.moves.join(' ') === moves.join(' '))) return 'That line is already in your repertoire.';
  if (!pro && R[color].length >= FREE_LINES) return `PRO:Free accounts can save ${FREE_LINES} lines for each colour.`;
  const on = openingFor(replay(moves).sans);
  change({ add: [color, { name: name || (on ? on.name : 'My line'), moves: moves.slice() }] });
  return null;
}
function dueKeys(all) {
  const now = Date.now(), map = answers(side);
  return [...map.keys()].filter(k => all || !R.cards[k] || R.cards[k].due <= now);
}

// ---------------------------------------------------------------- drill
function startDrill(all) {
  const keys = dueKeys(all);
  if (!keys.length) { $('err').textContent = all ? 'Add some lines first.' : 'Nothing is due — well done! Use “Practise all” to go through everything.'; return; }
  // Shorter (earlier) positions first, so lines are learned from the start.
  const map = answers(side);
  keys.sort((a, b) => map.get(a).prefix.length - map.get(b).prefix.length || Math.random() - 0.5);
  D = { queue: keys, done: 0, right: 0, total: keys.length };
  $('err').textContent = '';
  nextCard();
}
function nextCard() {
  if (!D.queue.length) {
    const msg = `Practice finished: ${D.right} of ${D.total} right first time.`;
    D = null; render(); renderSide(); setStatus('good', msg); return;
  }
  const k = D.queue.shift(), a = answers(side).get(k);
  if (!a) return nextCard();
  const { positions } = replay(a.prefix);
  D.key = k; D.answer = a.answer; D.name = a.name; D.prefix = a.prefix; D.pos = positions[positions.length - 1]; D.wrong = 0; D.last = null; D.answered = false;
  hintSq = null;
  setStatus('neutral', `${D.name} — your move (${D.total - D.queue.length} of ${D.total})`);
  $('line-now').textContent = D.prefix.length ? lineText(D.prefix) : 'Starting position';
  if (D.prefix.length) { const m = normalizeMove(D.pos, parseUci(D.prefix[D.prefix.length - 1])); D.last = m; }
  render();
}
function drillMove(n) {
  if (D.answered) return; // answered: the next card is on its way
  const u = makeUci(n), right = u === makeUci(normalizeMove(D.pos, parseUci(D.answer)));
  if (right) {
    if (D.wrong === 0) D.right++;
    // A line that was deleted meanwhile leaves no card: another move there would be taken for learned.
    const a = answers(side).get(D.key), kept = a && a.answer === D.answer;
    if (kept) change({ card: [D.key, nextCardState(R.cards[D.key], D.wrong === 0)] });
    const days = kept ? Math.max(1, Math.ceil((R.cards[D.key].due - Date.now()) / DAY)) : 0;
    D.answered = true;
    const pieces = D.pos.board.occupied.size();
    D.pos = D.pos.clone(); D.pos.play(n); moveSound(moveKind(D.pos, D.pos.board.occupied.size() < pieces)); tone(880, .08, 'sine', .08, .12); D.last = n; hintSq = null;
    setStatus('good', D.wrong ? 'Right — this one will come back soon.' : !kept ? 'Correct!' : `Correct! Next practice in ${days} ${days === 1 ? 'day' : 'days'}.`);
    render();
    setTimeout(() => D && nextCard(), 900);
  } else {
    D.wrong++; tone(160, .2, 'sine', .08);
    const p = D.pos, want = normalizeMove(p, parseUci(D.answer));
    setStatus('bad', D.wrong >= 2 ? `Your repertoire move here is ${makeSan(p, want)}. Play it to continue.` : "That's not your repertoire move — try again.");
    if (D.wrong >= 2) hintSq = want.from;
    render();
  }
}

// ---------------------------------------------------------------- board
const curPos = () => D ? D.pos : replay(B.moves).positions.slice(-1)[0];
function setStatus(kind, text) { $('status').className = 'status' + (kind === 'good' ? ' good' : kind === 'bad' ? ' bad' : ''); $('status-text').textContent = text; }
function render() {
  const pos = curPos();
  let last = null;
  if (D) last = D.last; else if (B.moves.length) { const r = replay(B.moves.slice(0, -1)); last = normalizeMove(r.positions.slice(-1)[0], parseUci(B.moves[B.moves.length - 1])); }
  const flipped = side === 'black';
  const frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (last && (sq === last.from || sq === last.to)) d.classList.add('last');
    if (sq === selected) d.classList.add('sel');
    if (sq === hintSq) d.classList.add('hint');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (targets.has(sq)) d.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys.draw(frag, flipped, sq => squareName(sq, pos.board.get(sq)) + (sq === selected ? ' · picked up' : targets.has(sq) ? ' · can move here' : sq === hintSq ? ' · hint' : ''));
  keys.say(last ? saidMove(pos, last.from, last.to) : '', makeFen(pos.toSetup()));
  maybeAnimate($('board'), last, flipped, (D ? 'd' + D.key + (D.last ? makeUci(D.last) : '') : 'b' + B.moves.join('')));
  $('side-dot').style.background = pos.turn === 'white' ? '#f2f2f2' : '#222';
  $('build-btns').hidden = !!D; $('drill-btns').hidden = !D;
  if (!D) {
    $('line-now').textContent = B.moves.length ? lineText(B.moves) + (openingFor(replay(B.moves).sans) ? ' · ' + openingFor(replay(B.moves).sans).name : '') : 'Play moves for both sides to build a line.';
    $('b-undo').disabled = !B.moves.length; $('b-save').disabled = !B.moves.length;
  }
}
function renderSide() {
  $('t-white').classList.toggle('on', side === 'white'); $('t-black').classList.toggle('on', side === 'black');
  const map = answers(side), now = Date.now();
  const due = [...map.keys()].filter(k => !R.cards[k] || R.cards[k].due <= now).length;
  const learned = [...map.keys()].filter(k => R.cards[k] && R.cards[k].box >= 3).length;
  $('stats').innerHTML = `<div><b class="big">${R[side].length}</b><span>Lines</span></div><div><b class="big">${map.size}</b><span>Your moves</span></div><div><b class="big">${due}</b><span>Due now</span></div><div><b class="big">${learned}</b><span>Well learned</span></div>`;
  $('b-train').disabled = !due; $('b-all').disabled = !map.size;
  $('lines').innerHTML = R[side].map((l, i) => `<div class="line"><div class="t"><b>${esc(l.name)}</b><span>${esc(lineText(l.moves))}</span></div><button data-show="${i}">Show</button><button data-del="${i}">Delete</button></div>`).join('')
    || '<div class="muted small">No lines yet.</div>';
  for (const b of $('lines').querySelectorAll('[data-del]')) b.onclick = () => { if (confirm('Delete this line?')) { change({ del: [side, lineKey(R[side][+b.dataset.del])] }); renderSide(); } };
  for (const b of $('lines').querySelectorAll('[data-show]')) b.onclick = () => { if (D) return; B.moves = R[side][+b.dataset.show].moves.slice(); render(); };
  if (!D) setStatus('neutral', `Building your ${side === 'white' ? 'White' : 'Black'} repertoire`);
}
function renderHits() {
  const list = openingsList(), q = searchable($('search').value);
  if (!list || q.length < 2) { $('hits').innerHTML = ''; return; }
  const hits = [];
  for (let i = 0; i < list.length && hits.length < 12; i++) if (searchable(list[i][1]).includes(q) || list[i][0].toLowerCase() === q) hits.push(i);
  $('hits').innerHTML = hits.map(i => `<button data-i="${i}">${esc(list[i][1])}<span>${esc(list[i][0])} · ${esc(list[i][2])}</span></button>`).join('') || '<div class="muted small">No opening found.</div>';
  for (const b of $('hits').querySelectorAll('button')) b.onclick = () => {
    const [, name, line] = list[+b.dataset.i];
    const pos = Chess.default(), moves = [];
    for (const s of line.split(' ')) { const m = parseSan(pos, s); if (!m) break; moves.push(makeUci(m)); pos.play(m); }
    const e = addLine(moves, name);
    showErr(e); if (!e) { B.moves = moves; render(); }
    renderSide(); if (!e) setStatus('good', `Added: ${name}`);
  };
}

// What addLine said: 'PRO:' in front means that Pro has no such limit.
function showErr(e) {
  $('err').textContent = (e || '').replace('PRO:', '');
  if (e && e.startsWith('PRO:')) return limitPopup('lines', { limit: FREE_LINES, colour: side === 'white' ? 'White' : 'Black' });
  // The list of openings is far below the board on a phone.
  const at = $('err').getBoundingClientRect(); if (e && (at.top < 56 || at.bottom > innerHeight)) $('err').scrollIntoView({ block: 'center', behavior: glide() });
}

// ---------------------------------------------------------------- input
function sqAt(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest('#board .sq'); return s ? parseSquare(s.dataset.sq) : undefined; }
function askPromotion(c) {
  return new Promise(ok => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" style="background-image:url('${pieceImg(c, r)}')" aria-label="${r}"></button>`).join('');
    $('promo').hidden = false;
    const res = promoKeys(keys, $('promo'), ok);
    const fin = r => { $('promo').hidden = true; res(r); };
    for (const b of row.querySelectorAll('button')) b.onclick = () => fin(b.dataset.r);
    $('promo-cancel').onclick = () => fin(null);
  });
}
async function moveTo(from, to) {
  const pos = curPos(), p = pos.board.get(from);
  let promotion;
  if (p && p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) { promotion = await askPromotion(p.color); if (!promotion) { render(); return; } }
  const n = normalizeMove(pos, { from, to, promotion });
  if (!pos.isLegal(n)) return;
  selected = null; targets = new Map();
  if (D) drillMove(n); else { B.moves.push(makeUci(n)); $('err').textContent = ''; render(); }
}
let press = null;
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
// A square was tapped or chosen with the keyboard. Returns true if it picked a piece up.
function choose(sq) {
  const pos = curPos(), p = pos.board.get(sq);
  if (D && pos.turn !== side) return false;
  if (selected !== null && targets.has(sq)) { moveTo(selected, targets.get(sq)); return false; }
  const mine = !!p && p.color === pos.turn;
  selected = mine ? sq : null; targets = mine ? destsFor(pos, sq) : new Map(); render();
  return mine;
}
function setupInput() {
  const board = $('board');
  keys = boardKeys(board, choose);
  board.addEventListener('pointerdown', e => {
    if (press && press.ghost && press.id !== e.pointerId) return; // another finger, while a piece is being dragged
    const sq = sqAt(e.clientX, e.clientY); if (sq === undefined) return;
    const pos = curPos();
    if (!(D && pos.turn !== side) && (targets.has(sq) || (pos.board.get(sq) || {}).color === pos.turn)) e.preventDefault();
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
    if (!press || press.id !== e.pointerId) return;
    const p = press; press = null;
    if (p.ghost) { p.ghost.remove(); const to = sqAt(e.clientX, e.clientY); if (to !== undefined && targets.has(to)) { markDragDrop(); moveTo(p.sq, targets.get(to)); } else render(); }
  });  board.addEventListener('pointercancel', e => { if (press && press.id !== e.pointerId) return; if (press && press.ghost) press.ghost.remove(); press = null; render(); });

}

async function boot() {
  setupInput();
  await Promise.all([load(), loadOpenings()]);
  render(); renderSide();
  $('t-white').onclick = () => { if (D) return; side = 'white'; B.moves = []; render(); renderSide(); };
  $('t-black').onclick = () => { if (D) return; side = 'black'; B.moves = []; render(); renderSide(); };
  $('b-undo').onclick = () => { B.moves.pop(); render(); };
  $('b-clear').onclick = () => { B.moves = []; render(); };
  $('b-save').onclick = () => {
    const e = addLine(B.moves);
    showErr(e); renderSide(); if (!e) setStatus('good', 'Line saved to your repertoire.'); };
  $('b-train').onclick = () => startDrill(false);
  $('b-all').onclick = () => startDrill(true);
  $('b-hint').onclick = () => { if (!D || D.answered) return; const want = normalizeMove(D.pos, parseUci(D.answer)); D.wrong = Math.max(D.wrong, 1); hintSq = want.from; setStatus('neutral', `Your repertoire move: ${makeSan(D.pos, want)}`); render(); };
  $('b-stop').onclick = () => { D = null; hintSq = null; render(); renderSide(); };
  $('search').oninput = renderHits;
  window.__rep = { get R() { return R; }, get D() { return D; }, get B() { return B; }, addLine, startDrill, play: u => moveTo(parseUci(u).from, parseUci(u).to), answers, setSide: s => { side = s; renderSide(); render(); } };
}
document.addEventListener('DOMContentLoaded', boot);
