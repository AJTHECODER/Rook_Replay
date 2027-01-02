// CheckBlitz endgame studies: play key endgame positions against full-strength Stockfish with a goal.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare, squareFile, squareRank, opposite } from 'chessops/util';
import { glide, pieceImg, THEME_PAIRS, maybeAnimate, markDragDrop } from './style.js';
import { LESSONS, CHALLENGES, GOAL_NAME } from './endgame-lessons.js';
import { moveSound, moveKind, tone } from './move-sounds.js';
import { boardKeys, promoKeys, spoken, squareName } from './board-keys.js';
// Challenges borrow the explanation of the lesson they practise; their own "solution" is that lesson.
const CH = CHALLENGES.map(c => { const l = LESSONS.find(x => x.id === c.learn); return { ...c, group: '⭐ Challenges', explain: l ? l.explain : { idea: c.text, steps: [] }, demo: null, notes: [] }; });
const ALL = [...LESSONS, ...CH];
const STARS_KEY = 'rook-replay-eg-stars';
let stars = {};
try { stars = JSON.parse(localStorage.getItem(STARS_KEY) || '{}') || {}; } catch (e) {}
const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DONE_KEY = 'rook-replay-endgames';


// ---------------------------------------------------------------- settings & sound
let settings = { theme: 'club', sound: true };
try { settings = Object.assign(settings, JSON.parse(localStorage.getItem('rook-replay-settings') || '{}')); } catch (e) {}
{
  const T = THEME_PAIRS[settings.theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
}
const sound = { good: () => { tone(523, 0.12, 'sine'); tone(784, 0.2, 'sine', 0.09, 0.1); }, bad: () => tone(140, 0.25, 'sawtooth', 0.05) };

// ---------------------------------------------------------------- engine (Stockfish 19, full strength)
const engine = {
  w: null, queue: Promise.resolve(), listener: null, ready: false,
  start() {
    return new Promise((res, rej) => {
      try { this.w = new Worker('/engine/stockfish-19-lite-single.js'); } catch (e) { rej(e); return; }
      this.w.onmessage = e => { const l = String(e.data); if (l === 'readyok') { this.ready = true; res(); } if (this.listener) this.listener(l); };
      this.w.onerror = () => rej(new Error('engine'));
      this.w.postMessage('uci'); this.w.postMessage('isready');
    });
  },
  // -> { best, score: { type, value } from the side to move }
  search(fen, ms) {
    const run = () => new Promise(res => {
      let score = null;
      this.listener = l => {
        if (l.startsWith('info') && l.includes(' score ') && !l.includes('bound')) { const t = l.split(' '), i = t.indexOf('score'); score = { type: t[i + 1], value: +t[i + 2] }; }
        else if (l.startsWith('bestmove')) { this.listener = null; const b = l.split(' ')[1]; res({ best: b && b !== '(none)' ? b : null, score }); }
      };
      this.w.postMessage('position fen ' + fen);
      this.w.postMessage('go movetime ' + ms);
    });
    const p = this.queue.then(run);
    this.queue = p.catch(() => {});
    return p;
  },
};
// Score in centipawns from one side's point of view (mates are ±100000).
const cpFor = (score, sideToMoveIsMe) => {
  if (!score) return 0;
  const v = score.type === 'mate' ? (score.value > 0 ? 100000 - score.value : -100000 - score.value) : score.value;
  return sideToMoveIsMe ? v : -v;
};

// ---------------------------------------------------------------- state
let L = null;          // current lesson
let G = null;          // { pos, me, history:[{fen, move, san}], reps:Map, done, result, myMoves, promoted, slip, gen }
let selected = null, targets = new Map(), hintMove = null, flipped = false, busy = false;
let D = null;          // solution viewer: { positions:[pos], moves:[move], sans:[san], idx, timer }
let explainOpen = true;
try { explainOpen = localStorage.getItem('rook-replay-eg-explain') !== 'closed'; } catch (e) {}
let done = new Set();
try { done = new Set(JSON.parse(localStorage.getItem(DONE_KEY) || '[]')); } catch (e) {}

const repKey = pos => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
function startLesson(lesson) {
  stopDemo(true);
  L = lesson;
  const pos = Chess.fromSetup(parseFen(lesson.fen).unwrap()).unwrap();
  G = { pos, me: pos.turn, history: [], reps: new Map([[repKey(pos), 1]]), done: false, result: null, myMoves: 0, promoted: false, slip: 0, helped: false, gen: (G ? G.gen : 0) + 1 };
  flipped = G.me === 'black';
  selected = null; targets = new Map(); hintMove = null; busy = false;
  $('l-title').textContent = lesson.title;
  $('l-goal').textContent = GOAL_NAME[lesson.goal] + (lesson.goal === 'draw' ? ` (or survive ${lesson.survive} moves)` : '')
    + (lesson.stars ? ` in ${lesson.stars[2]} moves or fewer` : '');
  $('l-stars').hidden = !lesson.stars;
  if (lesson.stars) $('l-stars').innerHTML = `⭐⭐⭐ ${lesson.stars[0]} moves or fewer · ⭐⭐ ${lesson.stars[1]} or fewer · ⭐ ${lesson.stars[2]} or fewer`
    + ` · <a href="/endgames?l=${lesson.learn}" id="l-learn">Learn it first</a>${stars[lesson.id] ? ` · Your best: <b>${starText(stars[lesson.id])}</b>` : ''}`
    + '<br><span class="muted small">Hints and take-backs are allowed, but then you can only get one star.</span>';
  $('b-demo').hidden = !lesson.demo;
  $('l-goal').className = 'goal ' + lesson.goal;
  $('l-group').textContent = lesson.group;
  $('l-text').textContent = lesson.text;
  renderExplain();
  try { history.replaceState(null, '', '/endgames?l=' + lesson.id); } catch (e) {}
  setStatus('neutral', `You play ${G.me === 'white' ? 'White' : 'Black'}. Your move.`);
  renderList(); render();
}
function rulesEnd(pos) {
  if (pos.isCheckmate()) return { kind: 'mate', winner: opposite(pos.turn) };
  if (pos.isStalemate()) return { kind: 'draw', why: 'stalemate' };
  if (pos.isInsufficientMaterial()) return { kind: 'draw', why: 'not enough pieces left to mate' };
  if (pos.halfmoves >= 100) return { kind: 'draw', why: 'the 50-move rule' };
  if ((G.reps.get(repKey(pos)) || 0) >= 3) return { kind: 'draw', why: 'threefold repetition' };
  return null;
}
function play(move) {
  const before = G.pos.clone();
  const san = makeSan(G.pos, move);
  const cap = !!G.pos.board.get(move.to) && !isCastle(G.pos, move);
  G.history.push({ fen: makeFen(before.toSetup()), move, san, reps: new Map(G.reps), promoted: G.promoted, myMoves: G.myMoves, slip: G.slip });
  G.pos.play(move);
  G.reps.set(repKey(G.pos), (G.reps.get(repKey(G.pos)) || 0) + 1);
  moveSound(moveKind(G.pos, cap));
}
function isCastle(pos, m) { const p = pos.board.get(m.from), t = pos.board.get(m.to); return !!(p && p.role === 'king' && t && t.role === 'rook' && t.color === p.color); }
// Stars the account doesn't have yet (no account, or no internet) go the next time the page opens.
const UNSENT = 'cb-eg-stars-unsent';
const unsent = () => { try { return JSON.parse(localStorage.getItem(UNSENT) || '{}') || {}; } catch (e) { return {}; } };
async function sendStars() {
  for (const [id, n] of Object.entries(unsent())) {
    try {
      const r = await fetch('/api/endgames/stars', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, stars: n }) });
      if (!r.ok && r.status !== 400) return;
      const left = unsent(); if (left[id] === n) delete left[id];
      localStorage.setItem(UNSENT, JSON.stringify(left));
    } catch (e) { return; }
  }
}
// Stars won on another device of this player. The ones of this browser stay, if they are better.
async function otherStars() {
  try {
    if (!localStorage.getItem('cb-owner')) return; // nobody is logged in (src/pwa-head.html)
    const r = await fetch('/api/endgames/stars', { credentials: 'same-origin' }); if (!r.ok) return;
    let more = false;
    for (const [id, n] of Object.entries((await r.json()).stars || {})) if (n > (stars[id] || 0)) { stars[id] = n; more = true; }
    if (!more) return;
    localStorage.setItem(STARS_KEY, JSON.stringify(stars)); render();
  } catch (e) {}
}
function finish(success, text) {
  G.done = true; G.result = success ? 'won' : 'lost'; busy = false;
  if (success && L.stars) {
    let n = G.myMoves <= L.stars[0] ? 3 : G.myMoves <= L.stars[1] ? 2 : 1;
    if (G.helped) n = 1;
    const best = Math.max(n, stars[L.id] || 0);
    stars[L.id] = best; try { localStorage.setItem(STARS_KEY, JSON.stringify(stars)); } catch (e) {}
    try { localStorage.setItem(UNSENT, JSON.stringify({ ...unsent(), [L.id]: best })); } catch (e) {}
    sendStars();
    text = `${starText(n)} Done in ${G.myMoves} moves!${n < 3 ? (G.helped ? ' (One star because you used a hint or take-back.)' : ` Do it in ${n === 1 ? L.stars[1] : L.stars[0]} moves or fewer for ${n + 1} stars.`) : ' Perfect!'}`;
  }
  if (success) { sound.good(); done.add(L.id); try { localStorage.setItem(DONE_KEY, JSON.stringify([...done])); } catch (e) {} }
  else sound.bad();
  setStatus(success ? 'good' : 'bad', text);
  renderList(); render();
}
// Check the lesson goal. Called after each move with the rules outcome and (optionally) the engine's view.
function judge(end) {
  if (!end) return false;
  if (end.kind === 'mate') {
    if (end.winner === G.me) finish(true, L.goal === 'draw' ? 'You even won! Lesson complete. 🎉' : 'Checkmate! Lesson complete. 🎉');
    else finish(false, 'You were checkmated. Tap Take back or Restart to try again.');
    return true;
  }
  if (L.goal === 'draw') finish(true, `Draw by ${end.why}. You held it — lesson complete! 🎉`);
  else finish(false, `Draw by ${end.why} — the goal was to win. Take back a move or Restart.`);
  return true;
}
// The famous studies are about one line. As long as the player follows it, the other side does too: Stockfish finds other
// moves just as good, and then the point of the study never comes.
function studyMove() {
  if (L.group !== 'Famous studies' || !L.demo) return null;
  const pos = Chess.fromSetup(parseFen(L.fen).unwrap()).unwrap(), demo = L.demo.split(' '), n = G.history.length;
  for (let i = 0; i < n && i < demo.length; i++) pos.play(normalizeMove(pos, parseUci(demo[i])));
  return n < demo.length && repKey(pos) === repKey(G.pos) ? demo[n] : null;
}
async function afterMyMove(move) {
  const piece = G.pos.board.get(move.from);
  const promo = piece && piece.role === 'pawn' && move.promotion;
  play(move); G.myMoves++;
  if (promo) G.promoted = true;
  selected = null; targets = new Map(); hintMove = null;
  render();
  if (judge(rulesEnd(G.pos))) return;
  // Stockfish replies.
  busy = true; setStatus('neutral', 'Stockfish is thinking…'); render();
  const gen = G.gen, ply = G.history.length;
  const res = await engine.search(makeFen(G.pos.toSetup()), 900);
  if (!G || G.gen !== gen || G.history.length !== ply) return;
  const myEval = cpFor(res.score, false); // engine is to move, so its score is from its side
  const reply = studyMove() || res.best;
  let m = reply ? parseUci(reply) : null;
  if (m && m.from !== undefined) m = normalizeMove(G.pos, m);
  if (!m || !G.pos.isLegal(m)) { busy = false; render(); return; }
  play(m); busy = false;
  if (judge(rulesEnd(G.pos))) return;
  // Goal checks that use Stockfish's evaluation.
  if (L.goal === 'promote' && G.promoted && myEval >= 400) return finish(true, 'You promoted and the win is clear. Lesson complete! 🎉');
  if (L.goal === 'promote') {
    G.slip = myEval <= 50 ? G.slip + 1 : 0;
    if (G.slip >= 2) return finish(false, 'The win has slipped away — Stockfish now holds the draw. Take back or Restart.');
  }
  if (L.goal === 'draw') {
    G.slip = myEval <= -400 ? G.slip + 1 : 0;
    if (G.slip >= 2) return finish(false, 'This position is now lost. Take back a move or Restart.');
    if (G.myMoves >= L.survive && myEval > -150) return finish(true, `You held the position for ${L.survive} moves — lesson complete! 🎉`);
  }
  if (L.stars && G.myMoves >= L.stars[2]) return finish(false, `Out of moves — the limit was ${L.stars[2]}. Restart and try a faster plan!`);
  const left = L.goal === 'draw' ? ` (${Math.max(0, L.survive - G.myMoves)} moves to survive)` : L.stars ? ` Move ${G.myMoves + 1} of ${L.stars[2]}${G.myMoves + 1 <= L.stars[0] ? ' (still ⭐⭐⭐)' : G.myMoves + 1 <= L.stars[1] ? ' (⭐⭐)' : ' (⭐)'}.` : '';
  setStatus('neutral', 'Your move.' + left);
  render();
}
async function tryMove(move) {
  if (!G || G.done || busy || G.pos.turn !== G.me) return;
  const piece = G.pos.board.get(move.from);
  if (piece && piece.role === 'pawn' && (squareRank(move.to) === 7 || squareRank(move.to) === 0) && !move.promotion) {
    const role = await askPromotion(piece.color);
    if (!role) { selected = null; targets = new Map(); render(); return; }
    move = { ...move, promotion: role };
  }
  if (!G.pos.isLegal(move)) return;
  afterMyMove(move);
}
async function hint() {
  if (!G || G.done || busy || G.pos.turn !== G.me) return;
  G.helped = true;
  busy = true; setStatus('neutral', 'Looking for the best move…'); render();
  const gen = G.gen, ply = G.history.length;
  const res = await engine.search(makeFen(G.pos.toSetup()), 1500);
  busy = false;
  if (!G || G.gen !== gen || G.history.length !== ply) return;
  let m = res.best ? parseUci(res.best) : null;
  if (m && m.from !== undefined) m = normalizeMove(G.pos, m);
  hintMove = m;
  setStatus('neutral', m ? `Hint: ${makeSan(G.pos, m)} (marked on the board).` : 'No hint available.');
  render();
}
function undo() {
  if (!G || busy || !G.history.length) return;
  // Take back to your last turn (your move and Stockfish's reply).
  let h = G.history.pop();
  if (G.history.length && Chess.fromSetup(parseFen(h.fen).unwrap()).unwrap().turn !== G.me) h = G.history.pop();
  G.pos = Chess.fromSetup(parseFen(h.fen).unwrap()).unwrap();
  G.reps = h.reps; G.promoted = h.promoted; G.myMoves = h.myMoves; G.slip = h.slip; G.done = false; G.result = null; G.gen++; G.helped = true;
  hintMove = null; selected = null; targets = new Map();
  setStatus('neutral', 'Taken back. Your move.');
  render();
}
function analyse() {
  if (!G) return;
  const sans = G.history.map(h => h.san);
  const start = parseFen(L.fen).unwrap();
  let num = start.fullmoves, txt = '';
  const blackFirst = start.turn === 'black';
  sans.forEach((s, i) => { const white = blackFirst ? i % 2 === 1 : i % 2 === 0; if (white) txt += `${num}. ${s} `; else { txt += (i === 0 ? `${num}... ` : '') + s + ' '; num++; } });
  const pgn = `[Event "Endgame: ${L.title.replace(/"/g, '')}"]\n[White "${G.me === 'white' ? 'You' : 'Stockfish'}"]\n[Black "${G.me === 'black' ? 'You' : 'Stockfish'}"]\n[SetUp "1"]\n[FEN "${L.fen}"]\n\n${txt.trim()} *\n`;
  try { localStorage.setItem('rook-replay-import-pgn', pgn); } catch (e) {}
  location.href = '/board?import=1';
}

// ---------------------------------------------------------------- explanation & solution viewer
function renderExplain() {
  const e = L.explain;
  $('explain').innerHTML = `<h3>The idea</h3><p>${esc(e.idea)}</p><h3>Step by step</h3><ol>${e.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>`
    + (e.mistakes && e.mistakes.length ? `<h3>Common mistakes</h3><ul>${e.mistakes.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '');
  $('explain').hidden = !explainOpen;
  $('b-explain').textContent = explainOpen ? '📖 Hide explanation' : '📖 How it works';
}
function startDemo() {
  const pos = Chess.fromSetup(parseFen(L.fen).unwrap()).unwrap();
  const positions = [pos.clone()], moves = [], sans = [];
  for (const u of L.demo.split(' ')) {
    const m = normalizeMove(pos, parseUci(u));
    if (!pos.isLegal(m)) break;
    sans.push(makeSan(pos, m)); moves.push(m); pos.play(m); positions.push(pos.clone());
  }
  D = { positions, moves, sans, idx: 0, timer: null };
  selected = null; targets = new Map(); hintMove = null;
  flipped = positions[0].turn === 'black';
  render();
}
function stopDemo(quiet) {
  if (!D) return;
  if (D.timer) clearInterval(D.timer);
  D = null;
  if (!quiet) { render(); setStatus('neutral', G && !G.done ? 'Your turn. Try it yourself!' : 'Try it yourself!'); }
}
function demoGo(i) {
  if (!D) return;
  const n = Math.max(0, Math.min(D.moves.length, i));
  if (n === D.idx) return;
  if (n === D.idx + 1) { const before = D.positions[D.idx]; const m = D.moves[D.idx]; moveSound(moveKind(D.positions[n], before.board.get(m.to) && !isCastle(before, m))); }
  D.idx = n;
  render();
}
function demoAuto() {
  if (!D) return;
  if (D.timer) { clearInterval(D.timer); D.timer = null; render(); return; }
  if (D.idx >= D.moves.length) D.idx = 0;
  D.timer = setInterval(() => { if (!D) return; if (D.idx >= D.moves.length) { clearInterval(D.timer); D.timer = null; render(); return; } demoGo(D.idx + 1); }, 1100);
  render();
}
function moveListHtml(start, sans, current) {
  let num = start.fullmoves, html = '';
  const blackFirst = start.turn === 'black';
  sans.forEach((s, i) => {
    const white = blackFirst ? i % 2 === 1 : i % 2 === 0;
    const cls = i === current ? ' class="at"' : '';
    if (white) html += `<span class="num">${num}.</span><span${cls} data-i="${i}">${esc(s)}</span> `;
    else { html += (i === 0 ? `<span class="num">${num}...</span>` : '') + `<span${cls} data-i="${i}">${esc(s)}</span> `; num++; }
  });
  return html;
}

// ---------------------------------------------------------------- rendering
function setStatus(kind, text) { $('status').className = 'status' + (kind === 'good' ? ' good' : kind === 'bad' ? ' bad' : ''); $('status-text').textContent = text; }
function render() {
  const frag = document.createDocumentFragment();
  const pos = D ? D.positions[D.idx] : G ? G.pos : null;
  const last = D ? (D.idx ? D.moves[D.idx - 1] : null) : G && G.history.length ? G.history[G.history.length - 1].move : null;
  const checkSq = pos && pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (last && (sq === last.from || sq === last.to)) d.classList.add('last');
    if (sq === selected) d.classList.add('sel');
    if (hintMove && (sq === hintMove.from || sq === hintMove.to)) d.classList.add('hint');
    if (sq === checkSq) d.classList.add('check');
    const p = pos && pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (targets.has(sq)) d.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys.draw(frag, flipped, sq => squareName(sq, pos && pos.board.get(sq)) + (sq === selected ? ' · picked up' : targets.has(sq) ? ' · can move here' : hintMove && (sq === hintMove.from || sq === hintMove.to) ? ' · hint' : ''));
  keys.say(D ? (D.idx ? spoken(D.sans[D.idx - 1]) : '') : last && pos.turn === G.me ? 'Stockfish played ' + spoken(G.history[G.history.length - 1].san) : '', D ? D.idx : G && G.history.length);
  if (pos) maybeAnimate($('board'), last, flipped, makeFen(pos.toSetup()) + (D ? 'd' + D.idx : ''));
  $('side-dot').style.background = G ? (G.me === 'white' ? '#f2f2f2' : '#222') : 'transparent';
  $('play-btns').hidden = !!D;
  $('demo-nav').hidden = !D;
  $('demo-note').hidden = !D;
  $('b-demo').disabled = !!D;
  if (D) {
    $('d-prev').disabled = $('d-first').disabled = D.idx === 0;
    $('d-next').disabled = $('d-last').disabled = D.idx === D.moves.length;
    $('d-play').textContent = D.timer ? '⏸ Pause' : '▶ Auto-play';
    const note = D.idx > 0 ? L.notes[D.idx - 1] : null;
    $('demo-note').innerHTML = D.idx === 0 ? 'The starting position. Press ▶ to step through the solution.'
      : `<b>${esc(D.sans[D.idx - 1])}</b>${note ? ' — ' + esc(note) : ''}`;
    setStatus('neutral', `Solution: move ${D.idx} of ${D.moves.length}`);
    $('moves').innerHTML = moveListHtml(parseFen(L.fen).unwrap(), D.sans, D.idx - 1);
    for (const el of $('moves').querySelectorAll('[data-i]')) el.onclick = () => demoGo(+el.dataset.i + 1);
    return;
  }
  $('b-hint').disabled = !G || G.done || busy || !engine.ready;
  $('b-undo').disabled = !G || busy || !G.history.length;
  // move list
  let html = '';
  if (G) {
    const start = parseFen(L.fen).unwrap();
    let num = start.fullmoves; const blackFirst = start.turn === 'black';
    G.history.forEach((h, i) => {
      const white = blackFirst ? i % 2 === 1 : i % 2 === 0;
      if (white) html += `<span class="num">${num}.</span>${esc(h.san)} `;
      else { html += (i === 0 ? `<span class="num">${num}...</span>` : '') + esc(h.san) + ' '; num++; }
    });
  }
  $('moves').innerHTML = html || '<span class="muted small">No moves yet.</span>';
}
function renderList() {
  let html = '', group = '';
  for (const l of ALL) {
    if (l.group !== group) { group = l.group; html += `<div class="group">${esc(group)}${l.stars ? ` <span class="muted small" style="text-transform:none;letter-spacing:0">${CH.reduce((a, c) => a + (stars[c.id] || 0), 0)} of ${CH.length * 3} stars</span>` : ''}</div>`; }
    const tag = l.stars ? `<span class="g stars">${starText(stars[l.id] || 0)}</span>` : `<span class="g">${l.goal === 'mate' ? 'mate' : l.goal === 'promote' ? 'win' : 'draw'}</span>`;
    html += `<button class="lesson${L && L.id === l.id ? ' on' : ''}" data-id="${l.id}"><span class="tick">${!l.stars && done.has(l.id) ? '✓' : ''}</span>${esc(l.title)}${tag}</button>`;
  }
  $('lesson-list').innerHTML = html;
  for (const b of $('lesson-list').querySelectorAll('.lesson')) b.onclick = () => { startLesson(ALL.find(l => l.id === b.dataset.id)); window.scrollTo({ top: 0, behavior: glide() }); };
  const n = LESSONS.filter(l => done.has(l.id)).length;
  $('done-count').textContent = n; $('total-count').textContent = LESSONS.length;
  $('done-bar').style.width = (100 * n / LESSONS.length) + '%';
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

// ---------------------------------------------------------------- input (tap or drag)
function computeTargets(sq) {
  const map = new Map();
  for (const to of G.pos.dests(sq)) map.set(to, { from: sq, to });
  return map;
}
const canMove = () => !D && G && !G.done && !busy && G.pos.turn === G.me;
function squareAt(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest('#board .sq'); return s ? parseSquare(s.dataset.sq) : undefined; }
let press = null;
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
// A square was tapped or chosen with the keyboard. Returns true if it picked a piece up.
function choose(sq) {
  if (selected !== null && targets.has(sq)) { tryMove(targets.get(sq)); return false; }
  const p = G.pos.board.get(sq), mine = !!p && p.color === G.me;
  selected = mine ? sq : null; targets = mine ? computeTargets(sq) : new Map(); render();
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
    if (targets.has(sq) || (G.pos.board.get(sq) || {}).color === G.me) e.preventDefault();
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
    if (p.ghost) { p.ghost.remove(); const to = squareAt(e.clientX, e.clientY); if (to !== undefined && targets.has(to)) { markDragDrop(); tryMove(targets.get(to)); } else render(); }
  });
  board.addEventListener('pointercancel', e => { if (press && press.id !== e.pointerId) return; if (press && press.ghost) press.ghost.remove(); press = null; render(); });
}

// ---------------------------------------------------------------- boot
async function boot() {
  setupInput();
  $('b-hint').onclick = hint;
  $('b-undo').onclick = undo;
  $('b-restart').onclick = () => startLesson(L);
  $('b-next').onclick = () => { const i = ALL.indexOf(L); startLesson(ALL[(i + 1) % ALL.length]); window.scrollTo({ top: 0, behavior: glide() }); };
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  $('b-analyse').onclick = analyse;
  $('b-explain').onclick = () => { explainOpen = !explainOpen; try { localStorage.setItem('rook-replay-eg-explain', explainOpen ? 'open' : 'closed'); } catch (e) {} renderExplain(); if (explainOpen) $('explain').scrollIntoView({ block: 'nearest', behavior: glide() }); };
  $('b-demo').onclick = () => { startDemo(); window.scrollTo({ top: $('status').offsetTop - 10, behavior: glide() }); };
  $('d-first').onclick = () => demoGo(0);
  $('d-prev').onclick = () => D && demoGo(D.idx - 1);
  $('d-next').onclick = () => D && demoGo(D.idx + 1);
  $('d-last').onclick = () => D && demoGo(D.moves.length);
  $('d-play').onclick = demoAuto;
  $('d-exit').onclick = () => stopDemo(false);
  document.addEventListener('keydown', e => { if (!D) return; if (e.key === 'ArrowRight') demoGo(D.idx + 1); if (e.key === 'ArrowLeft') demoGo(D.idx - 1); });
  const want = new URLSearchParams(location.search).get('l');
  const first = ALL.find(l => l.id === want) || LESSONS.find(l => !done.has(l.id)) || LESSONS[0];
  startLesson(first);
  // Before 26 Dec 2026 a star that couldn't be sent stayed here: the first time, all of them go.
  try { if (localStorage.getItem(UNSENT) === null) localStorage.setItem(UNSENT, JSON.stringify(stars)); } catch (e) {}
  sendStars().then(otherStars);
  busy = true; render();
  try { await engine.start(); } catch (e) { setStatus('bad', 'Could not start Stockfish. Please refresh the page.'); return; }
  busy = false;
  setStatus('neutral', `You play ${G.me === 'white' ? 'White' : 'Black'}. Your move.`);
  render();
  window.__eg = { get G() { return G; }, get L() { return L; }, get D() { return D; }, LESSONS, ALL, startLesson, tryMove, engine, get busy() { return busy; } };
}
document.addEventListener('DOMContentLoaded', boot);
