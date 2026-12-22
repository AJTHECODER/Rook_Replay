// CheckBlitz opening repertoire: save your lines for White and Black and drill them with spaced repetition.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare } from 'chessops/util';
import { pieceImg, readSettings, applyBoardTheme, maybeAnimate, markDragDrop, volume } from './style.js';
import { destsFor } from './moves.js';
import { loadOpenings, openingsList, openingFor } from './opening-names.js';
import { loadPlan } from './plan.js';
import { audioContext } from './sound.js';
const FREE_LINES = 3; // per colour on the Free plan
let pro = true;
loadPlan().then(p => { pro = !!p.pro; });

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOCAL = 'rook-replay-repertoire';
const DAY = 86400000, BOXES = [0, 1, 3, 7, 14, 30, 60]; // days until the next practice, by box
applyBoardTheme(readSettings().theme);

let R = { white: [], black: [], cards: {} }; // lines: { name, moves:[uci] }, cards: key -> { box, due }
let side = 'white';
let B = { moves: [] };          // the line being built
let D = null;                   // drill: { queue:[key], key, card, prefix, answer, pos, wrong }
let selected = null, targets = new Map(), hintSq = null;

// ---------------------------------------------------------------- storage (account, with a local copy)
let saveTimer = null;
function persist() {
  try { localStorage.setItem(LOCAL, JSON.stringify(R)); } catch (e) {}
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { fetch('/api/repertoire', { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: R }) }).catch(() => {}); }, 500);
}
async function load() {
  try { const l = JSON.parse(localStorage.getItem(LOCAL) || 'null'); if (l) R = Object.assign(R, l); } catch (e) {}
  try { const r = await fetch('/api/repertoire', { credentials: 'same-origin' }); if (r.ok) { const j = await r.json(); if (j.data) R = Object.assign({ white: [], black: [], cards: {} }, j.data); } } catch (e) {}
}

// ---------------------------------------------------------------- positions and cards
function replay(moves) {
  const pos = Chess.default(), out = [pos.clone()], sans = [];
  for (const u of moves) { const m = parseUci(u); if (!m) break; const n = normalizeMove(pos, m); if (!pos.isLegal(n)) break; sans.push(makeSan(pos, n)); pos.play(n); out.push(pos.clone()); }
  return { positions: out, sans };
}
const keyOf = (color, pos) => color + ':' + makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
// Every position in my lines where it's my move, with my answer.
function answers(color) {
  const map = new Map();
  for (const line of R[color]) {
    const { positions } = replay(line.moves);
    for (let i = 0; i < line.moves.length; i++) {
      if (positions[i].turn !== color) continue;
      const k = keyOf(color, positions[i]);
      if (!map.has(k)) map.set(k, { answer: line.moves[i], prefix: line.moves.slice(0, i), name: line.name });
    }
  }
  return map;
}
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
  R[color].push({ name: name || (on ? on.name : 'My line'), moves: moves.slice() });
  persist(); return null;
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
  D.key = k; D.answer = a.answer; D.name = a.name; D.prefix = a.prefix; D.pos = positions[positions.length - 1]; D.wrong = 0; D.last = null;
  hintSq = null;
  setStatus('neutral', `${D.name} — your move (${D.total - D.queue.length} of ${D.total})`);
  $('line-now').textContent = D.prefix.length ? lineText(D.prefix) : 'Starting position';
  if (D.prefix.length) { const m = normalizeMove(D.pos, parseUci(D.prefix[D.prefix.length - 1])); D.last = m; }
  render();
}
function drillMove(n) {
  const u = makeUci(n), right = u === makeUci(normalizeMove(D.pos, parseUci(D.answer)));
  const card = R.cards[D.key] || { box: 0, due: 0 };
  if (right) {
    if (D.wrong === 0) { card.box = Math.min(BOXES.length - 1, card.box + 1); D.right++; } else card.box = 0;
    card.due = Date.now() + BOXES[card.box] * DAY;
    R.cards[D.key] = card; persist();
    beep(880, 0.08);
    D.pos = D.pos.clone(); D.pos.play(n); D.last = n; hintSq = null;
    setStatus('good', D.wrong ? 'Right — this one will come back soon.' : `Correct! Next practice in ${BOXES[card.box]} ${BOXES[card.box] === 1 ? 'day' : 'days'}.`);
    render();
    setTimeout(() => D && nextCard(), 900);
  } else {
    D.wrong++; beep(160, 0.2);
    const p = D.pos, want = normalizeMove(p, parseUci(D.answer));
    setStatus('bad', D.wrong >= 2 ? `Your repertoire move here is ${makeSan(p, want)}. Play it to continue.` : "That's not your repertoire move — try again.");
    if (D.wrong >= 2) hintSq = want.from;
    render();
  }
}
function beep(f, d) {
  if (readSettings().sound === false || !volume()) return;
  try { const actx = audioContext(); const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(Math.max(0.0001, 0.08 * volume()), t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02); } catch (e) {}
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
  $('board').replaceChildren(frag);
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
  for (const b of $('lines').querySelectorAll('[data-del]')) b.onclick = () => { if (confirm('Delete this line?')) { R[side].splice(+b.dataset.del, 1); persist(); renderSide(); } };
  for (const b of $('lines').querySelectorAll('[data-show]')) b.onclick = () => { if (D) return; B.moves = R[side][+b.dataset.show].moves.slice(); render(); };
  if (!D) setStatus('neutral', `Building your ${side === 'white' ? 'White' : 'Black'} repertoire`);
}
function renderHits() {
  const list = openingsList(), q = $('search').value.trim().toLowerCase();
  if (!list || q.length < 2) { $('hits').innerHTML = ''; return; }
  const hits = [];
  for (let i = 0; i < list.length && hits.length < 12; i++) if (list[i][1].toLowerCase().includes(q) || list[i][0].toLowerCase() === q) hits.push(i);
  $('hits').innerHTML = hits.map(i => `<button data-i="${i}">${esc(list[i][1])}<span>${esc(list[i][0])} · ${esc(list[i][2])}</span></button>`).join('') || '<div class="muted small">No opening found.</div>';
  for (const b of $('hits').querySelectorAll('button')) b.onclick = () => {
    const [, name, line] = list[+b.dataset.i];
    const pos = Chess.default(), moves = [];
    for (const s of line.split(' ')) { const m = parseSan(pos, s); if (!m) break; moves.push(makeUci(m)); pos.play(m); }
    const e = addLine(moves, name);
    $('err').textContent = e || ''; if (!e) { setStatus('good', `Added: ${name}`); B.moves = moves; render(); }
    renderSide();
  };
}

// ---------------------------------------------------------------- input
function sqAt(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest('#board .sq'); return s ? parseSquare(s.dataset.sq) : undefined; }
function askPromotion(c) {
  return new Promise(res => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" style="background-image:url('${pieceImg(c, r)}')"></button>`).join('');
    $('promo').hidden = false;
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
function setupInput() {
  const board = $('board');
  board.addEventListener('pointerdown', e => {
    const sq = sqAt(e.clientX, e.clientY); if (sq === undefined) return;
    const pos = curPos();
    if (D && pos.turn !== side) return;
    if (selected !== null && targets.has(sq)) { e.preventDefault(); moveTo(selected, targets.get(sq)); return; }
    const p = pos.board.get(sq);
    if (!p || p.color !== pos.turn) { selected = null; targets = new Map(); render(); return; }
    e.preventDefault();
    selected = sq; targets = destsFor(pos, sq); render();
    const pcEl = board.querySelector(`.sq[data-sq="${makeSquare(sq)}"] .pc`);
    press = { sq, x: e.clientX, y: e.clientY, ghost: null, size: board.getBoundingClientRect().width / 8, img: pcEl && pcEl.style.backgroundImage };
    board.setPointerCapture && board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', e => {
    if (!press) return;
    if (!press.ghost && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6 && press.img) {
      press.ghost = document.createElement('div'); press.ghost.className = 'ghost';
      press.ghost.style.width = press.ghost.style.height = press.size + 'px'; press.ghost.style.backgroundImage = press.img;
      document.body.appendChild(press.ghost);
    }
    if (press.ghost) { press.ghost.style.left = (e.clientX - press.size / 2) + 'px'; press.ghost.style.top = (e.clientY - press.size / 2) + 'px'; }
  });
  board.addEventListener('pointerup', e => {
    if (!press) return;
    const p = press; press = null;
    if (p.ghost) { p.ghost.remove(); const to = sqAt(e.clientX, e.clientY); if (to !== undefined && targets.has(to)) { markDragDrop(); moveTo(p.sq, targets.get(to)); } else render(); }
  });  board.addEventListener('pointercancel', () => { if (press && press.ghost) press.ghost.remove(); press = null; render(); });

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
    if (e && e.startsWith('PRO:')) { $('err').innerHTML = e.slice(4) + ' <a href="/pro" style="color:#f2c94c;font-weight:700">⭐ Get Pro</a> for unlimited lines.'; return; }
    $('err').textContent = e || ''; if (!e) setStatus('good', 'Line saved to your repertoire.'); renderSide(); };
  $('b-train').onclick = () => startDrill(false);
  $('b-all').onclick = () => startDrill(true);
  $('b-hint').onclick = () => { if (!D) return; const want = normalizeMove(D.pos, parseUci(D.answer)); D.wrong = Math.max(D.wrong, 1); hintSq = want.from; setStatus('neutral', `Your repertoire move: ${makeSan(D.pos, want)}`); render(); };
  $('b-stop').onclick = () => { D = null; hintSq = null; render(); renderSide(); };
  $('search').oninput = renderHits;
  window.__rep = { get R() { return R; }, get D() { return D; }, get B() { return B; }, addLine, startDrill, play: u => moveTo(parseUci(u).from, parseUci(u).to), answers, setSide: s => { side = s; renderSide(); render(); } };
}
document.addEventListener('DOMContentLoaded', boot);
