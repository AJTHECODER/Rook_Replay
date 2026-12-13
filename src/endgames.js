// Rook_Replay endgame studies: play key endgame positions against full-strength Stockfish with a goal.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare, squareFile, squareRank, opposite } from 'chessops/util';
import PIECES from './pieces.json';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pieceImg = (c, r) => PIECES[(c === 'white' ? 'w' : 'b') + r];
const DONE_KEY = 'rook-replay-endgames';

// Every starting position was checked with Stockfish: the goal can be reached with correct play.
// goal: mate = deliver checkmate; promote = make a new piece and stay winning; draw = reach a draw or survive `survive` moves.
const LESSONS = [
  { id: 'q-mate', group: 'Basic checkmates', title: 'Queen and king vs king', goal: 'mate', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
    text: 'Use the queen to box the king in, staying a knight\'s move away from it, until it is stuck on the edge. Then walk your own king up and mate. Watch out for stalemate: always leave the enemy king a square to move to until the final blow.' },
  { id: 'rr-mate', group: 'Basic checkmates', title: 'The ladder: two rooks', goal: 'mate', fen: '8/8/8/4k3/8/8/8/R3K2R w - - 0 1',
    text: 'The rooks take turns: one cuts off a rank, the other checks on the next rank, pushing the king one step at a time to the edge. If the king attacks a rook, move that rook far away along its rank.' },
  { id: 'r-mate', group: 'Basic checkmates', title: 'Rook and king vs king', goal: 'mate', fen: '8/8/8/4k3/8/8/8/4K2R w - - 0 1',
    text: 'Cut the king off with the rook, bring your king close, and use the opposition (kings facing each other with one square between) to give a check that pushes it back. Repeat until it is on the edge, then mate.' },
  { id: 'bb-mate', group: 'Basic checkmates', title: 'Two bishops', goal: 'mate', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1',
    text: 'Bishops standing side by side form a wall the king cannot cross. Shrink its box step by step with king support and drive it into any corner.' },
  { id: 'bn-mate', group: 'Basic checkmates', title: 'Bishop and knight (hard!)', goal: 'mate', fen: '8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1',
    text: 'The hardest basic mate. You can only force mate in a corner of the same colour as your bishop (h1 or a8 here). Drive the king to the edge, then march it along the edge with the "W" knight manoeuvre. You have 50 moves before it is a draw.' },
  { id: 'kp-win', group: 'Pawn endgames', title: 'King in front of the pawn', goal: 'promote', fen: '8/4k3/8/4K3/8/4P3/8/8 w - - 0 1',
    text: 'Your king is two squares in front of its pawn, so you win whoever moves. Keep your king in front, use the opposition to gain key squares (d6, e6, f6), and only push the pawn when it is safe. Make a queen!' },
  { id: 'kp-draw', group: 'Pawn endgames', title: 'Defend: king vs king and pawn', goal: 'draw', survive: 15, fen: '4k3/8/8/4P3/4K3/8/8/8 b - - 0 1',
    text: 'You are Black. Stay in front of the pawn and keep the opposition: when the white king comes to the sixth rank, face it. When the pawn reaches the seventh rank with check, go to the square in front of it — White must give stalemate or let the pawn go.' },
  { id: 'breakthrough', group: 'Pawn endgames', title: 'The pawn breakthrough', goal: 'promote', fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1',
    text: 'Three pawns against three, and both kings are far away. There is a clever sacrifice that makes a queen by force. Hint: start in the middle.' },
  { id: 'outside', group: 'Pawn endgames', title: 'The outside passed pawn', goal: 'promote', fen: '8/5kpp/8/8/8/P7/5KPP/8 w - - 0 1',
    text: 'Your a-pawn is far away from the other pawns. Push it: Black\'s king has to run over to stop it, and then your king walks in and eats the kingside pawns.' },
  { id: 'reti', group: 'Famous studies', title: 'Réti\'s study (1921)', goal: 'draw', survive: 15, fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1',
    text: 'White to play and draw! Your king looks hopelessly far from the h-pawn, and Black is about to win your c-pawn. The trick: walk diagonally so you chase the h-pawn and help your own pawn at the same time.' },
  { id: 'saavedra', group: 'Famous studies', title: 'The Saavedra position (1895)', goal: 'promote', fen: '8/8/1KP5/3r4/8/8/8/k7 w - - 0 1',
    text: 'White to play and win — the most famous study ever. Escape the rook checks by walking down the board, then promote. Careful: making a queen at the wrong moment allows a stalemate trick. Is there a better piece to promote to?' },
  { id: 'lucena', group: 'Rook endgames', title: 'The Lucena position', goal: 'promote', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    text: 'The most important winning rook endgame. First push the black king away with a check, then "build a bridge": put your rook on the fourth rank so it can block the checks when your king steps out. Then promote.' },
  { id: 'philidor', group: 'Rook endgames', title: 'Defend: the Philidor position', goal: 'draw', survive: 20, fen: '3k4/7R/1r6/3PK3/8/8/8/8 b - - 0 1',
    text: 'You are Black. Keep your rook on the sixth rank so the white king cannot come forward. The moment White pushes the pawn to the sixth, swing your rook to the back of the board and check from behind: there is no shelter left.' },
  { id: 'rook-pawn', group: 'Rook endgames', title: 'Rook against a pawn', goal: 'mate', fen: '8/8/8/8/1k6/8/1p6/1K5R w - - 0 1',
    text: 'Your king blocks the pawn and your rook is free. Win the pawn safely, then finish with the rook mate. Do not let Black promote or stalemate you.' },
  { id: 'q-pawn', group: 'Other endgames', title: 'Queen against a pawn on the seventh', goal: 'mate', fen: '8/8/8/3Q4/8/8/3pk3/7K w - - 0 1',
    text: 'Check and approach until the black king has to stand in front of its own pawn. That gives you a free move to bring your king one step closer. Repeat, win the pawn, then mate.' },
  { id: 'wrong-bishop', group: 'Other endgames', title: 'Defend: the wrong bishop', goal: 'draw', survive: 15, fen: 'k7/8/1K6/P7/8/8/8/2B5 b - - 0 1',
    text: 'You are Black. White\'s bishop moves on dark squares, but the promotion square a8 is light. If your king stays in the corner, White can never drive it out: it is a draw.' },
];
const GOAL_NAME = { mate: 'Goal: checkmate', promote: 'Goal: make a queen', draw: 'Goal: hold the draw' };

// ---------------------------------------------------------------- settings & sound
let settings = { theme: 'green', sound: true };
try { settings = Object.assign(settings, JSON.parse(localStorage.getItem('rook-replay-settings') || '{}')); } catch (e) {}
{
  const T = { green: ['#eeeed2', '#769656'], brown: ['#f0d9b5', '#b58863'], blue: ['#dee3e6', '#8ca2ad'], grey: ['#e3e3e3', '#a3a3a3'], purple: ['#ece4f7', '#9f87c4'], coral: ['#f6e4d8', '#d58a6e'], night: ['#a5adb8', '#4f5966'] }[settings.theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
}
let actx = null;
function tone(f, d, type = 'triangle', g = 0.1, delay = 0) {
  if (!settings.sound) return;
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime + delay, o = actx.createOscillator(), gn = actx.createGain();
    o.type = type; o.frequency.value = f; gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
const sound = { move: () => tone(330, 0.06), capture: () => tone(160, 0.1, 'square', 0.07), good: () => { tone(523, 0.12, 'sine'); tone(784, 0.2, 'sine', 0.09, 0.1); }, bad: () => tone(140, 0.25, 'sawtooth', 0.05) };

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
let done = new Set();
try { done = new Set(JSON.parse(localStorage.getItem(DONE_KEY) || '[]')); } catch (e) {}

const repKey = pos => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
function startLesson(lesson) {
  L = lesson;
  const pos = Chess.fromSetup(parseFen(lesson.fen).unwrap()).unwrap();
  G = { pos, me: pos.turn, history: [], reps: new Map([[repKey(pos), 1]]), done: false, result: null, myMoves: 0, promoted: false, slip: 0, gen: (G ? G.gen : 0) + 1 };
  flipped = G.me === 'black';
  selected = null; targets = new Map(); hintMove = null; busy = false;
  $('l-title').textContent = lesson.title;
  $('l-goal').textContent = GOAL_NAME[lesson.goal] + (lesson.goal === 'draw' ? ` (or survive ${lesson.survive} moves)` : '');
  $('l-goal').className = 'goal ' + lesson.goal;
  $('l-group').textContent = lesson.group;
  $('l-text').textContent = lesson.text;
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
  (cap ? sound.capture : sound.move)();
}
function isCastle(pos, m) { const p = pos.board.get(m.from), t = pos.board.get(m.to); return !!(p && p.role === 'king' && t && t.role === 'rook' && t.color === p.color); }
function finish(success, text) {
  G.done = true; G.result = success ? 'won' : 'lost'; busy = false;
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
  let m = res.best ? parseUci(res.best) : null;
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
  const left = L.goal === 'draw' ? ` (${Math.max(0, L.survive - G.myMoves)} moves to survive)` : '';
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
  busy = true; setStatus('neutral', 'Looking for the best move…'); render();
  const gen = G.gen, ply = G.history.length;
  const res = await engine.search(makeFen(G.pos.toSetup()), 1500);
  busy = false;
  if (!G || G.gen !== gen || G.history.length !== ply) return;
  let m = res.best ? parseUci(res.best) : null;
  if (m && m.from !== undefined) m = normalizeMove(G.pos, m);
  hintMove = m;
  setStatus('neutral', m ? `Hint: ${makeSan(G.pos, m)} (shown in blue).` : 'No hint available.');
  render();
}
function undo() {
  if (!G || busy || !G.history.length) return;
  // Take back to your last turn (your move and Stockfish's reply).
  let h = G.history.pop();
  if (G.history.length && Chess.fromSetup(parseFen(h.fen).unwrap()).unwrap().turn !== G.me) h = G.history.pop();
  G.pos = Chess.fromSetup(parseFen(h.fen).unwrap()).unwrap();
  G.reps = h.reps; G.promoted = h.promoted; G.myMoves = h.myMoves; G.slip = h.slip; G.done = false; G.result = null; G.gen++;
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
  location.href = '/?import=1';
}

// ---------------------------------------------------------------- rendering
function setStatus(kind, text) { $('status').className = 'status' + (kind === 'good' ? ' good' : kind === 'bad' ? ' bad' : ''); $('status-text').textContent = text; }
function render() {
  const frag = document.createDocumentFragment();
  const pos = G ? G.pos : null;
  const last = G && G.history.length ? G.history[G.history.length - 1].move : null;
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
  $('board').replaceChildren(frag);
  $('side-dot').style.background = G ? (G.me === 'white' ? '#f2f2f2' : '#222') : 'transparent';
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
  for (const l of LESSONS) {
    if (l.group !== group) { group = l.group; html += `<div class="group">${esc(group)}</div>`; }
    html += `<button class="lesson${L && L.id === l.id ? ' on' : ''}" data-id="${l.id}"><span class="tick">${done.has(l.id) ? '✓' : ''}</span>${esc(l.title)}<span class="g">${l.goal === 'mate' ? 'mate' : l.goal === 'promote' ? 'win' : 'draw'}</span></button>`;
  }
  $('lesson-list').innerHTML = html;
  for (const b of $('lesson-list').querySelectorAll('.lesson')) b.onclick = () => { startLesson(LESSONS.find(l => l.id === b.dataset.id)); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const n = LESSONS.filter(l => done.has(l.id)).length;
  $('done-count').textContent = n; $('total-count').textContent = LESSONS.length;
  $('done-bar').style.width = (100 * n / LESSONS.length) + '%';
}
function askPromotion(color) {
  return new Promise(res => {
    const row = $('promo-row');
    row.innerHTML = ['queen', 'rook', 'bishop', 'knight'].map(r => `<button class="promo-btn" data-r="${r}" style="background-image:url('${pieceImg(color, r)}')" aria-label="${r}"></button>`).join('');
    $('promo').hidden = false;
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
const canMove = () => G && !G.done && !busy && G.pos.turn === G.me;
function squareAt(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest('#board .sq'); return s ? parseSquare(s.dataset.sq) : undefined; }
let press = null;
function setupInput() {
  const board = $('board');
  board.addEventListener('pointerdown', e => {
    if (!canMove()) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq === undefined) return;
    if (selected !== null && targets.has(sq)) { e.preventDefault(); tryMove(targets.get(sq)); return; }
    const p = G.pos.board.get(sq);
    if (!p || p.color !== G.me) { selected = null; targets = new Map(); render(); return; }
    e.preventDefault();
    selected = sq; targets = computeTargets(sq); render();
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
      const el = board.querySelector(`.sq[data-sq="${makeSquare(press.sq)}"] .pc`); if (el) el.classList.add('drag');
    }
    if (press.ghost) { press.ghost.style.left = (e.clientX - press.size / 2) + 'px'; press.ghost.style.top = (e.clientY - press.size / 2) + 'px'; }
  });
  board.addEventListener('pointerup', e => {
    if (!press) return;
    const p = press; press = null;
    if (p.ghost) { p.ghost.remove(); const to = squareAt(e.clientX, e.clientY); if (to !== undefined && targets.has(to)) tryMove(targets.get(to)); else render(); }
  });
  board.addEventListener('pointercancel', () => { if (press && press.ghost) press.ghost.remove(); press = null; render(); });
}

// ---------------------------------------------------------------- boot
async function boot() {
  setupInput();
  $('b-hint').onclick = hint;
  $('b-undo').onclick = undo;
  $('b-restart').onclick = () => startLesson(L);
  $('b-next').onclick = () => { const i = LESSONS.indexOf(L); startLesson(LESSONS[(i + 1) % LESSONS.length]); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  $('b-analyse').onclick = analyse;
  const want = new URLSearchParams(location.search).get('l');
  const first = LESSONS.find(l => l.id === want) || LESSONS.find(l => !done.has(l.id)) || LESSONS[0];
  startLesson(first);
  busy = true; render();
  try { await engine.start(); } catch (e) { setStatus('bad', 'Could not start Stockfish. Please refresh the page.'); return; }
  busy = false;
  setStatus('neutral', `You play ${G.me === 'white' ? 'White' : 'Black'}. Your move.`);
  render();
  window.__eg = { get G() { return G; }, get L() { return L; }, LESSONS, startLesson, tryMove, engine, get busy() { return busy; } };
}
document.addEventListener('DOMContentLoaded', boot);
