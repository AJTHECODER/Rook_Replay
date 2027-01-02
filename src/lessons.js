// CheckBlitz beginner lessons: short explanations and practice positions (every position checked with Stockfish).
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare } from 'chessops/util';
import { glide, pieceImg, THEME_PAIRS, maybeAnimate, markDragDrop } from './style.js';
import { destsFor } from './moves.js';
import LESSONS from './lesson-data.json';
import { LESSONS as ENDGAME_LESSONS } from './endgame-lessons.js';
import { loadPlan, proLockHtml } from './plan.js';
import { moveSound, moveKind, tone } from './move-sounds.js';
import { lessonOpenFor } from './lesson-access.js';
import { boardKeys, promoKeys, saidMove, squareName } from './board-keys.js';

let tier = 'pro'; // until the plan has loaded
const lessonOpen = l => lessonOpenFor(l, tier);

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DONE_KEY = 'rook-replay-lessons';

let settings = { theme: 'club', sound: true };
try { settings = Object.assign(settings, JSON.parse(localStorage.getItem('rook-replay-settings') || '{}')); } catch (e) {}
{
  const T = THEME_PAIRS[settings.theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
}
const sound = { good: () => { tone(523, 0.12, 'sine'); tone(784, 0.2, 'sine', 0.09, 0.1); }, bad: () => tone(140, 0.25, 'sawtooth', 0.05) };

let done = {};
try { done = JSON.parse(localStorage.getItem(DONE_KEY) || '{}') || {}; } catch (e) {}
const saveDone = () => { try { localStorage.setItem(DONE_KEY, JSON.stringify(done)); } catch (e) {} };

// Finished lessons are also saved to your account (for badges, the weekly report and other devices).
function postDone(ids) {
  if (!ids.length) return;
  fetch('/api/lessons/done', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => {});
}
async function syncDone() {
  try {
    const r = await fetch('/api/lessons/done', { credentials: 'same-origin' });
    if (!r.ok) return;
    const server = new Set((await r.json()).done);
    const valid = new Set(LESSONS.map(l => l.id));
    let changed = false;
    for (const id of server) if (valid.has(id) && !done[id]) { done[id] = true; changed = true; }
    postDone(Object.keys(done).filter(id => done[id] && valid.has(id) && !server.has(id)));
    if (changed) { saveDone(); renderList(); }
  } catch (e) {}
}
let L = null, xi = 0, X = null;   // lesson, exercise index, exercise
let S = null;                      // { pos, me, step, last, wrong, solved, busy }
let selected = null, targets = new Map(), hintSq = null, flipped = false;

const norm = (pos, u) => { const m = parseUci(u); if (!m) return null; const n = normalizeMove(pos, m); return pos.isLegal(n) ? makeUci(n) : null; };
const posFrom = fen => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

function startLesson(lesson, i = 0) {
  L = lesson; xi = i; X = L.exercises[xi];
  const pos = posFrom(X.fen);
  S = { pos, me: pos.turn, step: 0, last: null, wrong: 0, solved: false, busy: false };
  flipped = S.me === 'black';
  selected = null; targets = new Map(); hintSq = null;
  $('l-title').textContent = L.title;
  $('l-group').textContent = `${L.group} · Exercise ${xi + 1} of ${L.exercises.length}`;
  $('l-text').innerHTML = L.text.map(p => `<p class="para">${esc(p)}</p>`).join('');
  renderPractice();
  $('hintbox').hidden = true; $('after').hidden = true; $('b-next').hidden = true; $('b-answer').hidden = true;
  setStatus('neutral', X.prompt);
  history.replaceState(null, '', '/lessons?l=' + L.id);
  if (!lessonOpen(L)) {
    S.busy = true; S.locked = true;
    const needsPro = !lessonOpenFor(L, 'free'); // a free account is not enough for it
    $('l-text').innerHTML = (tier === 'guest' && needsPro
      ? proLockHtml('This lesson', 'New accounts start with Pro for free. Without Pro, a free account keeps the basics and the first tactics and checkmate patterns.', true)
      : tier === 'guest'
      ? `<div style="background:var(--good-bg);border:1px solid var(--good-line);border-radius:12px;padding:14px 16px;margin:6px 0">🔒 <b>Create a free account</b> to open this lesson and many more.<br><a href="/login?signup=1" style="display:inline-block;margin-top:10px;background:var(--go);color:var(--on-go);font-weight:800;text-decoration:none;padding:8px 14px;border-radius:9px">Sign up free</a></div>`
      : proLockHtml('This lesson', 'Free accounts get the basics and the first tactics and checkmate patterns. Pro opens every lesson.'));
    setStatus('neutral', '🔒 ' + (needsPro ? 'Pro lesson' : 'Free account needed'));
    $('hintbox').hidden = true; $('b-hint').hidden = true;
  } else $('b-hint').hidden = false;
  renderList(); render();
}
// The moves accepted at this point of the exercise (empty when any checkmate is accepted).
function expected() {
  const pos = S.pos;
  if (X.goal === 'mate' || (X.goal === 'line' && X.then === 'mate' && S.step >= X.moves.length)) return { mate: true, list: [] };
  if (X.goal === 'line') {
    const lastUser = X.moves.length - 1 - ((X.moves.length - 1) % 2);
    const list = [X.moves[S.step]].concat(S.step === lastUser && !X.then ? (X.accept || []) : []);
    return { mate: false, list: list.map(u => norm(pos, u)).filter(Boolean) };
  }
  return { mate: false, list: (X.accept || []).map(u => norm(pos, u)).filter(Boolean) };
}
function firstAnswer() {
  const e = expected();
  if (!e.mate) return e.list[0] ? parseUci(e.list[0]) : null;
  for (const [from, dests] of S.pos.allDests()) for (const to of dests) {
    const p = S.pos.board.get(from);
    const m = { from, to, promotion: p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0) ? 'queen' : undefined };
    const q = S.pos.clone(); q.play(m); if (q.isCheckmate()) return m;
  }
  return null;
}
function lineFinished() { return X.goal !== 'line' || (S.step >= X.moves.length && X.then !== 'mate'); }

function tryMove(move) {
  if (!S || S.solved || S.busy) return;
  const pos = S.pos;
  const n = normalizeMove(pos, move);
  if (!pos.isLegal(n)) return;
  const u = makeUci(n), e = expected();
  const after = pos.clone(); after.play(n);
  const right = e.mate ? after.isCheckmate() : e.list.includes(u);
  selected = null; targets = new Map(); hintSq = null;
  if (!right) {
    S.wrong++;
    S.busy = true;
    const keep = S.pos; S.pos = after; S.last = n; render(); sound.bad();
    const msg = after.isCheckmate() ? 'That’s checkmate too! But here you’re looking for another one, the one this lesson shows. Try again!'
      : after.isStalemate() ? "That's stalemate — the opponent has no legal move but isn't in check, so it's a draw. Try again!"
      : e.mate && after.isCheck() ? "That's check, but not checkmate — the king can escape. Try again!"
      : 'Not quite — try again.';
    setStatus('bad', msg);
    if (S.wrong >= 2) $('b-answer').hidden = false;
    const s = S;
    setTimeout(() => { if (S !== s) return; S.pos = keep; S.last = null; S.busy = false; render(); if (s.after) { const go = s.after; s.after = null; go(); } }, 1100);
    return;
  }
  S.pos = after; S.last = n; S.step++;
  const pieces = pos.board.occupied.size(), took = p => p.board.occupied.size() < pieces;
  if (lineFinished() || e.mate) moveSound(took(after) ? 'capture' : 'move'); else moveSound(moveKind(after, took(after))); // the sound for solving it comes with the last move
  if (X.goal === 'line' && S.step < X.moves.length) {
    S.busy = true; render();
    setStatus('neutral', 'Good! Now watch the reply…');
    const s = S;
    setTimeout(() => {
      if (S !== s) return;
      const r = parseUci(norm(S.pos, X.moves[S.step]));
      const before = S.pos.board.occupied.size();
      S.pos.play(r); S.last = r; S.step++; S.busy = false; moveSound(moveKind(S.pos, S.pos.board.occupied.size() < before));
      if (lineFinished()) solved(); else { setStatus('neutral', 'Your move — keep going!'); render(); if (s.after) { const go = s.after; s.after = null; go(); } }
    }, 650);
    return;
  }
  if (lineFinished() || e.mate) solved(); else render();
}
function solved() {
  S.solved = true;
  sound.good();
  setStatus('good', xi + 1 < L.exercises.length ? 'Correct!' : 'Correct — lesson complete! 🎉');
  $('after').hidden = false; $('after').textContent = X.after;
  $('hintbox').hidden = true; $('b-answer').hidden = true;
  if (xi + 1 >= L.exercises.length) { done[L.id] = true; saveDone(); postDone([L.id]); }
  const li = LESSONS.indexOf(L);
  $('b-next').hidden = xi + 1 >= L.exercises.length && li + 1 >= LESSONS.length;
  $('b-next').textContent = xi + 1 < L.exercises.length ? 'Next exercise →' : 'Next lesson →';
  renderList(); render();
}
function showHint() {
  if (!S || S.solved || later(showHint)) return;
  $('hintbox').hidden = false; $('hintbox').textContent = '💡 ' + (X.hint || 'Look for the most forcing move.');
  const m = firstAnswer();
  if (m) hintSq = m.from;
  render();
}
// The board still shows a wrong move or waits for the reply: the button does its work when that is over.
const later = go => { if (S.busy) S.after = go; return S.busy; };
function showAnswer() {
  if (later(showAnswer)) return;
  const m = firstAnswer();
  if (!m) return;
  $('hintbox').hidden = false; $('hintbox').textContent = 'The answer is ' + makeSan(S.pos, m) + '. Play it on the board.';
  hintSq = m.from; render();
}

function setStatus(kind, text) { $('status').className = 'status' + (kind === 'good' ? ' good' : kind === 'bad' ? ' bad' : ''); $('status-text').textContent = text; }
let before = null; // the pieces before the other side's move
function render() {
  const frag = document.createDocumentFragment();
  const pos = S.pos, last = S.last;
  const checkSq = pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (last && (sq === last.from || sq === last.to)) d.classList.add('last');
    if (sq === selected) d.classList.add('sel');
    if (sq === hintSq) d.classList.add('hint');
    if (sq === checkSq) d.classList.add('check');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (targets.has(sq)) d.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys.draw(frag, flipped, sq => squareName(sq, pos.board.get(sq)) + (sq === selected ? ' · picked up' : targets.has(sq) ? ' · can move here' : sq === hintSq ? ' · hint' : ''));
  keys.say(last && pos.turn === S.me ? saidMove(pos, last.from, last.to, before) : '', makeFen(pos.toSetup()));
  if (!last || pos.turn !== S.me) before = pos.board.clone();
  maybeAnimate($('board'), last, flipped, makeFen(pos.toSetup()));
  $('side-dot').style.background = S.me === 'white' ? '#f2f2f2' : '#222';
  $('b-hint').disabled = S.solved;
  $('dots').innerHTML = L.exercises.map((_, i) => `<i class="${i < xi || (i === xi && S.solved) ? 'on' : ''}${i === xi ? ' cur' : ''}"></i>`).join('');
}
// ---------------------------------------------------------------- practise panel: puzzles on this lesson's tactic
const THEME_NAMES = { fork: 'fork', pin: 'pin', skewer: 'skewer', discoveredAttack: 'discovered attack', doubleCheck: 'double check',
  capturingDefender: 'remove the defender', deflection: 'deflection', attraction: 'decoy', intermezzo: 'in-between move',
  hangingPiece: 'free piece', trappedPiece: 'trapped piece', xRayAttack: 'X-ray', interference: 'interference', clearance: 'clearance',
  attackingF2F7: 'attack on f2/f7', backRankMate: 'back-rank mate', smotheredMate: 'smothered mate', arabianMate: 'Arabian mate',
  anastasiaMate: "Anastasia's mate", bodenMate: "Boden's mate", hookMate: 'hook mate', operaMate: 'Opera mate', pillsburysMate: "Pillsbury's mate", epauletteMate: 'epaulette mate', zugzwang: 'zugzwang', promotion: 'promotion', enPassant: 'en passant', castling: 'castling' };
let themeStats = null;   // { overall: {played, solved}, themes: { fork: {played, solved}, ... } }
function themeVerdict(theme) {
  if (!themeStats) return null;
  const t = themeStats.themes[theme] || { played: 0, solved: 0 };
  const o = themeStats.overall || { played: 0, solved: 0 };
  const pct = t.played ? Math.round(100 * t.solved / t.played) : 0;
  const opct = o.played ? Math.round(100 * o.solved / o.played) : 0;
  let kind = '';
  if (t.played >= 5 && (pct <= opct - 10 || pct < 50)) kind = 'weak';
  else if (t.played >= 5 && pct >= opct) kind = 'good';
  return { ...t, pct, opct, kind };
}
function renderPractice() {
  const box = $('practice');
  if (!L || !L.puzzles) { box.hidden = true; return; }
  const name = THEME_NAMES[L.puzzles] || L.puzzles;
  box.hidden = false;
  $('p-title').textContent = `🧩 Practise ${name} puzzles`;
  $('p-go').href = '/puzzles?mode=themes&theme=' + encodeURIComponent(L.puzzles);
  const v = themeVerdict(L.puzzles);
  box.classList.toggle('weak', !!v && v.kind === 'weak');
  box.classList.toggle('good', !!v && v.kind === 'good');
  let txt = 'Real puzzles from games, picked near your puzzle rating.';
  if (v && !v.played) txt = `You haven't tried any ${name} puzzles yet.`;
  else if (v) {
    txt = `You've solved ${v.solved} of ${v.played} (${v.pct}%).`;
    if (v.kind === 'weak') txt += ` ⚠ A weak spot: your overall puzzle score is ${v.opct}%.`;
    else if (v.kind === 'good') txt += ' 👍 You\'re good at these.';
    else if (v.played < 5) txt += ' Try a few more to see how you do.';
  }
  $('p-stats').textContent = txt;
}
async function loadThemeStats() {
  try {
    const r = await fetch('/api/puzzles/themes', { credentials: 'same-origin' });
    if (!r.ok) return;
    themeStats = await r.json();
    renderPractice(); renderList();
  } catch (e) {}
}

// The mate table: every checkmate pattern (and the basic endgame mates) with its final mating position.
function finalMate(fen, moves) {
  const setup = parseFen(fen); if (setup.isErr) return null;
  const pos = Chess.fromSetup(setup.value); if (pos.isErr) return null;
  const p = pos.value;
  for (const u of moves || []) { const m = parseUci(u); if (!m) return null; p.play(normalizeMove(p, m)); }
  if (!p.isCheckmate()) {
    let found = null;
    for (const [from, dests] of p.allDests()) for (const to of dests) {
      if (found) break;
      const pc = p.board.get(from);
      const m = { from, to, promotion: pc.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0) ? 'queen' : undefined };
      const q = p.clone(); q.play(m); if (q.isCheckmate()) found = q;
    }
    return found;
  }
  return p;
}
function miniBoard(pos) {
  const loser = pos.turn, flip = loser === 'white'; // show the board from the mating side
  let html = '';
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) {
    const sq = flip ? (7 - r) * 8 + (7 - f) : r * 8 + f, pc = pos.board.get(sq);
    const king = pc && pc.role === 'king' && pc.color === loser;
    html += `<i class="${(((sq >> 3) + (sq & 7)) % 2 === 0) ? 'd' : ''}${king ? ' k' : ''}"${pc ? ` style="background-image:url('${pieceImg(pc.color, pc.role)}')"` : ''}></i>`;
  }
  return `<div class="mini">${html}</div>`;
}
function renderMateTable() {
  const rows = [];
  for (const l of ENDGAME_LESSONS.filter(l => l.group === 'Basic checkmates' && l.goal === 'mate')) {
    const p = finalMate(l.fen, l.demo.split(' '));
    if (p) rows.push({ html: miniBoard(p), title: l.title, text: l.text, tag: 'Endgame · step by step', href: '/endgames?l=' + l.id });
  }
  for (const l of LESSONS.filter(l => l.group === 'Checkmate patterns')) {
    const X = l.exercises.find(x => x.goal === 'mate' || x.goal === 'line');
    const p = X && finalMate(X.fen, X.goal === 'line' ? X.moves : []);
    if (p) rows.push({ html: miniBoard(p), title: l.title, text: Array.isArray(l.text) ? l.text[0] : l.text, tag: `${l.exercises.length} ${l.exercises.length === 1 ? 'exercise' : 'exercises'}${done[l.id] ? ' · ✓ done' : ''}`, id: l.id });
  }
  $('mate-table').innerHTML = rows.map((r, i) => `<button class="mt" data-i="${i}">${r.html}<div><b>${esc(r.title)}</b><small>${esc(r.text)}</small><div class="tag">${esc(r.tag)}</div></div></button>`).join('');
  for (const b of $('mate-table').querySelectorAll('.mt')) b.onclick = () => {
    const r = rows[+b.dataset.i];
    if (r.href) { location.href = r.href; return; }
    startLesson(LESSONS.find(l => l.id === r.id)); window.scrollTo({ top: 0, behavior: glide() });
  };
}
function renderList() {
  let html = '', group = '';
  for (const l of LESSONS) {
    if (l.group !== group) { group = l.group; html += `<div class="group">${esc(group)}</div>`; }
    const weak = l.puzzles && (themeVerdict(l.puzzles) || {}).kind === 'weak' ? '<span class="weak-tag" title="You find these puzzles hard. Practise them!">weak</span>' : '';
    const lock = lessonOpen(l) ? '' : lessonOpenFor(l, 'free') ? '<span class="lock" title="Free account needed">🔒</span>' : '<span class="lock" title="Pro lesson">⭐</span>';
    html += `<button class="lesson${L && L.id === l.id ? ' on' : ''}${lock ? ' locked' : ''}" data-id="${l.id}"><span class="tick">${done[l.id] ? '✓' : ''}</span>${esc(l.title)}${lock}${weak}<span class="g">${l.exercises.length} ${l.exercises.length === 1 ? 'exercise' : 'exercises'}</span></button>`;
  }
  $('lesson-list').innerHTML = html;
  for (const b of $('lesson-list').querySelectorAll('.lesson')) b.onclick = () => { startLesson(LESSONS.find(l => l.id === b.dataset.id)); window.scrollTo({ top: 0, behavior: glide() }); };
  const n = LESSONS.filter(l => done[l.id]).length;
  $('done-count').textContent = n; $('total-count').textContent = LESSONS.length;
  $('done-bar').style.width = (100 * n / LESSONS.length) + '%';
  try { renderMateTable(); } catch (e) { console.warn(e); }
}
function askPromotion(color) {
  return new Promise(ok => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" style="background-image:url('${pieceImg(color, r)}')" aria-label="${r}"></button>`).join('');
    $('promo').hidden = false;
    const res = promoKeys(keys, $('promo'), ok);
    const fin = r => { $('promo').hidden = true; res(r); };
    for (const b of row.querySelectorAll('button')) b.onclick = () => fin(b.dataset.r);
    $('promo-cancel').onclick = () => fin(null);
  });
}
async function moveTo(from, to) {
  const p = S.pos.board.get(from);
  let promotion;
  if (p && p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) { promotion = await askPromotion(p.color); if (!promotion) { render(); return; } }
  tryMove({ from, to, promotion });
}

// ---------------------------------------------------------------- input (tap or drag)
const canMove = () => S && !S.solved && !S.busy && S.pos.turn === S.me;
function squareAt(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest('#board .sq'); return s ? parseSquare(s.dataset.sq) : undefined; }
let press = null;
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
// A square was tapped or chosen with the keyboard. Returns true if it picked a piece up.
function choose(sq) {
  if (selected !== null && targets.has(sq)) { moveTo(selected, targets.get(sq)); return false; }
  const p = S.pos.board.get(sq), mine = !!p && p.color === S.me;
  selected = mine ? sq : null; targets = mine ? destsFor(S.pos, sq) : new Map(); render();
  return mine;
}
function setupInput() {
  const board = $('board');
  keys = boardKeys(board, sq => { if (canMove()) choose(sq); });
  board.addEventListener('pointerdown', e => {
    if (press && press.ghost && press.id !== e.pointerId) return; // another finger, while a piece is being dragged
    if (!canMove()) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq === undefined) return;
    if (targets.has(sq) || (S.pos.board.get(sq) || {}).color === S.me) e.preventDefault();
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
      const el = board.querySelector(`.sq[data-sq="${makeSquare(press.sq)}"] .pc`); if (el) el.classList.add('drag');
    }
    if (press.ghost) { press.ghost.style.left = (e.clientX - press.size / 2) + 'px'; press.ghost.style.top = (e.clientY - press.size / 2) + 'px'; }
  });
  board.addEventListener('pointerup', e => {
    if (!press || press.id !== e.pointerId) return;
    const p = press; press = null;
    if (p.ghost) { p.ghost.remove(); const to = squareAt(e.clientX, e.clientY); if (to !== undefined && targets.has(to)) { markDragDrop(); moveTo(p.sq, targets.get(to)); } else render(); }
  });
  board.addEventListener('pointercancel', e => { if (press && press.id !== e.pointerId) return; if (press && press.ghost) press.ghost.remove(); press = null; render(); });
}

function boot() {
  setupInput();
  $('b-hint').onclick = showHint;
  $('b-answer').onclick = showAnswer;
  $('b-retry').onclick = () => startLesson(L, xi);
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  $('b-next').onclick = () => {
    if (xi + 1 < L.exercises.length) startLesson(L, xi + 1);
    else { const i = LESSONS.indexOf(L); if (i + 1 < LESSONS.length) startLesson(LESSONS[i + 1]); }
    window.scrollTo({ top: 0, behavior: glide() });
  };
  const want = new URLSearchParams(location.search).get('l');
  const first = LESSONS.find(l => l.id === want) || LESSONS.find(l => !done[l.id]) || LESSONS[0];
  startLesson(first);
  loadPlan().then(p => {
    tier = p.pro ? 'pro' : p.guest ? 'guest' : 'free';
    if (tier === 'pro') return;
    // The answer can take a while: a lesson the player has opened or begun since then stays.
    if (!lessonOpen(L)) startLesson(L === first && L.id !== want && LESSONS.find(l => !done[l.id] && lessonOpen(l)) || L);
    renderList();
  });
  loadThemeStats();
  syncDone();
  window.__lessons = { get S() { return S; }, get L() { return L; }, get xi() { return xi; }, LESSONS, startLesson, tryMove: (u) => tryMove(parseUci(u)), firstAnswer, done: () => done, get themeStats() { return themeStats; } };
}
document.addEventListener('DOMContentLoaded', boot);
