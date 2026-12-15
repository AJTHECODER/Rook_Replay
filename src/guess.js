// CheckBlitz · Guess the move: play through famous games as the winner and guess each of the master's moves.
// 10 points for the master's move; otherwise Stockfish compares your move with the master's:
// 7 if it's about as good (within 0.3 pawns), 3 if playable (within 1 pawn), 0 if it's a mistake.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci, makeUci, makeSquare, parseSquare } from 'chessops/util';
import { pieceImg, THEME_PAIRS, volume, maybeAnimate, markDragDrop } from './style.js';
import GAMES from './guess-games.json';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let settings = { theme: 'green', sound: true };
try { settings = Object.assign(settings, JSON.parse(localStorage.getItem('rook-replay-settings') || '{}')); } catch (e) {}
{
  const T = THEME_PAIRS[settings.theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
}
let actx = null;
function tone(f, d, type = 'triangle', g = 0.1, delay = 0) {
  if (!settings.sound || !volume()) return;
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime + delay, o = actx.createOscillator(), gn = actx.createGain();
    o.type = type; o.frequency.value = f; gn.gain.setValueAtTime(Math.max(0.0001, g * volume()), t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
const sound = { move: () => tone(330, 0.06), good: () => { tone(523, 0.12, 'sine'); tone(784, 0.2, 'sine', 0.09, 0.1); }, ok: () => tone(440, 0.12, 'sine'), bad: () => tone(140, 0.25, 'sawtooth', 0.05) };

// ---------------------------------------------------------------- engine: compares your move with the master's
const engine = {
  w: null, queue: Promise.resolve(), listener: null, starting: null,
  start() {
    if (this.starting) return this.starting;
    this.starting = new Promise((res, rej) => {
      try { this.w = new Worker('/engine/stockfish-19-lite-single.js'); } catch (e) { rej(e); return; }
      this.w.onmessage = e => { const l = String(e.data); if (l === 'readyok') res(); if (this.listener) this.listener(l); };
      this.w.onerror = () => rej(new Error('engine'));
      this.w.postMessage('uci'); this.w.postMessage('setoption name MultiPV value 2'); this.w.postMessage('isready');
    });
    return this.starting;
  },
  // Scores (centipawns, from the side to move) for the given moves only. -> { uci: cp }
  compare(fen, moves, ms) {
    const run = () => new Promise(res => {
      const got = {};
      this.listener = l => {
        if (l.startsWith('info') && l.includes(' score ') && l.includes(' pv ') && !l.includes('bound')) {
          const t = l.split(' '), i = t.indexOf('score'), m = t[t.indexOf('pv') + 1];
          const v = +t[i + 2];
          got[m] = t[i + 1] === 'mate' ? (v > 0 ? 100000 - v : -100000 - v) : v;
        } else if (l.startsWith('bestmove')) { this.listener = null; res(got); }
      };
      this.w.postMessage('position fen ' + fen);
      this.w.postMessage('go movetime ' + ms + ' searchmoves ' + moves.join(' '));
    });
    const p = this.queue.then(run);
    this.queue = p.catch(() => {});
    return p;
  },
};

// ---------------------------------------------------------------- state
let G = null;   // { game, pos, ply, me, score, max, matched, guesses, marks:[], hintUsed, busy, done, last, mine, startTime }
let selected = null, targets = new Map(), hintSq = null, flipped = false;
let best = {};  // game key -> best % (from the server)
let level = '';

function showList() {
  $('play').hidden = true; $('pick').hidden = false;
  const list = GAMES.filter(g => !level || g.level === level);
  $('list').innerHTML = list.map(g => {
    const b = best[g.key];
    return `<button class="game" data-k="${g.key}"><b>${esc(g.title)}</b><span class="who">${esc(g.white)} – ${esc(g.black)}, ${esc(g.event ? g.event + ', ' : '')}${g.year}</span>
      <span class="blurb">${esc(g.blurb)}</span>
      <span class="meta"><span>You play <b>${g.side === 'white' ? 'White' : 'Black'}</b> · ${Math.ceil(g.moves.length / 2)} moves</span><span>${b != null ? `<span class="best">Best ${b}%</span> · ` : ''}<span class="lvl ${g.level}">${g.level}</span></span></span></button>`;
  }).join('');
  for (const el of $('list').querySelectorAll('.game')) el.onclick = () => startGame(GAMES.find(g => g.key === el.dataset.k));
}
function startGame(game) {
  const pos = Chess.default();
  G = { game, pos, ply: 0, me: game.side, score: 0, max: 0, matched: 0, guesses: 0, marks: [], hintUsed: false, busy: false, done: false, last: null, mine: null, saved: false };
  flipped = game.side === 'black';
  selected = null; targets = new Map(); hintSq = null;
  $('pick').hidden = true; $('play').hidden = false; $('done').hidden = true;
  $('g-title').textContent = game.title;
  $('g-who').textContent = `${game.white} – ${game.black} · ${game.event ? game.event + ', ' : ''}${game.year} · ${game.result}`;
  $('g-blurb').textContent = game.blurb;
  engine.start().catch(() => {});
  window.scrollTo({ top: 0 });
  advance();
}
const masterName = () => { const n = G.me === 'white' ? G.game.white : G.game.black; return n.split(' & ')[0].split(' ').slice(-1)[0]; };
// Play the opponent's moves until it's the player's turn (or the game is over).
function advance() {
  if (G.ply >= G.game.moves.length) { finish(); return; }
  if (G.pos.turn !== G.me) {
    G.busy = true; render();
    setTimeout(() => { if (!G || G.done) return; playMaster(); G.busy = false; advance(); }, G.ply === 0 ? 300 : 650);
    return;
  }
  G.hintUsed = false; hintSq = null;
  const q = `What did ${masterName()} play${G.guesses ? ' next' : ''}?`;
  if (G.verdict) { setStatus(G.verdict.kind, `${G.verdict.text}  ${q}`); G.verdict = null; }
  else setStatus('', `${G.me === 'white' ? 'White' : 'Black'} to move. ${q}`);
  render();
}
function playMaster() {
  const m = parseUci(G.game.moves[G.ply]);
  const san = makeSan(G.pos, m);
  G.pos.play(m); G.last = m; G.ply++;
  sound.move();
  return san;
}
async function guess(move) {
  if (!G || G.busy || G.done || G.pos.turn !== G.me) return;
  const n = normalizeMove(G.pos, move);
  if (!G.pos.isLegal(n)) return;
  const masterUci = G.game.moves[G.ply], mine = makeUci(n);
  const masterMove = parseUci(masterUci), mySan = makeSan(G.pos, n), masterSan = makeSan(G.pos, masterMove);
  const cap = G.hintUsed ? 5 : 10;
  G.guesses++; G.max += 10;
  selected = null; targets = new Map();
  let pts, kind, text;
  if (mine === masterUci) {
    pts = cap; G.matched++; kind = 'good'; text = `✓ ${masterSan}! That's exactly what ${masterName()} played. +${pts}`;
    sound.good();
  } else {
    // Show your move on the board while Stockfish compares it with the master's.
    G.busy = true;
    const before = makeFen(G.pos.toSetup());
    const shown = G.pos.clone(); shown.play(n);
    G.mine = n; renderPos(shown, n);
    setStatus('', `You played ${mySan}. Checking it with Stockfish…`);
    let sc = {};
    try { await engine.start(); sc = await engine.compare(before, [masterUci, mine], 900); } catch (e) {}
    G.busy = false; G.mine = null;
    const a = sc[masterUci], b = sc[mine];
    const loss = a == null || b == null ? 999 : a - b;
    if (loss <= 30) { pts = Math.min(cap, 7); kind = 'good'; text = `${mySan} is a good move too${loss < -80 ? ' (Stockfish even prefers it!)' : ''}. ${masterName()} played ${masterSan}. +${pts}`; sound.ok(); }
    else if (loss <= 100) { pts = Math.min(cap, 3); kind = 'ok'; text = `${mySan} is playable, but ${masterName()}'s ${masterSan} is stronger. +${pts}`; sound.ok(); }
    else { pts = 0; kind = 'bad'; text = `${mySan} is a mistake here. ${masterName()} played ${masterSan}.`; sound.bad(); }
  }
  G.score += pts;
  G.marks[G.ply] = pts;
  playMaster();
  setStatus(kind, text);
  render();
  if (G.ply >= G.game.moves.length) { finish(); return; }
  G.verdict = { kind, text };
  G.busy = true;
  setTimeout(() => { if (!G || G.done) return; G.busy = false; advance(); }, 900);
}
function showHint() {
  if (!G || G.busy || G.done || G.pos.turn !== G.me) return;
  G.hintUsed = true;
  hintSq = parseUci(G.game.moves[G.ply]).from;
  setStatus('', `Hint: ${masterName()} moved the highlighted piece. (This move now scores at most 5.)`);
  render();
}
function skip() {
  if (!G || G.busy || G.done || G.pos.turn !== G.me) return;
  G.guesses++; G.max += 10; G.marks[G.ply] = 0;
  const san = playMaster();
  setStatus('bad', `${masterName()} played ${san}.`);
  G.verdict = { kind: 'bad', text: `${masterName()} played ${san}.` };
  hintSq = null; selected = null; targets = new Map();
  render();
  if (G.ply >= G.game.moves.length) { finish(); return; }
  G.busy = true;
  setTimeout(() => { if (!G || G.done) return; G.busy = false; advance(); }, 900);
}
function finish() {
  if (G.done) return;
  G.done = true; G.busy = false;
  const pct = G.max ? Math.round(100 * G.score / G.max) : 0;
  const end = G.game.end === 'mate' ? 'The game ended in checkmate.' : `${G.me === 'white' ? 'Black' : 'White'} resigned here.`;
  const verdict = pct >= 80 ? '🧙 You think like a master!' : pct >= 60 ? '👏 Very good!' : pct >= 40 ? '👍 Not bad!' : '📚 These games are hard. Try another one!';
  $('done').hidden = false;
  $('done').innerHTML = `<h3>${verdict}</h3><div>${end} You scored <b>${G.score}</b> of ${G.max} (${pct}%) and matched ${G.matched} of ${G.guesses} moves exactly.</div>
    <div class="row"><button class="primary" id="b-again">Play it again</button><button id="b-list">Choose another game</button></div>`;
  $('b-again').onclick = () => startGame(G.game);
  $('b-list').onclick = () => { loadBest(); showList(); };
  setStatus(pct >= 60 ? 'good' : '', `Game over: ${G.game.result}. ${end}`);
  render();
  if (!G.saved && G.guesses) {
    G.saved = true;
    fetch('/api/guess/result', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ game: G.game.key, side: G.me, score: G.score, max: G.max, matched: G.matched, guesses: G.guesses }) })
      .then(() => { best[G.game.key] = Math.max(best[G.game.key] || 0, pct); }).catch(() => {});
  }
}

// ---------------------------------------------------------------- drawing
function setStatus(kind, text) { $('status').className = 'status' + (kind ? ' ' + kind : ''); $('status-text').textContent = text; }
function render() { renderPos(G.pos, G.last); renderSide(); }
function renderPos(pos, last) {
  const frag = document.createDocumentFragment();
  const checkSq = pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (last && (sq === last.from || sq === last.to)) d.classList.add(G.mine ? 'mine' : 'last');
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
  $('board').replaceChildren(frag);
  maybeAnimate($('board'), last, flipped, makeFen(pos.toSetup()));
}
function renderSide() {
  $('side-dot').style.background = G.me === 'white' ? '#f2f2f2' : '#222';
  $('sc').textContent = G.score;
  $('sc-of').textContent = `of ${G.max}${G.max ? ` · ${Math.round(100 * G.score / G.max)}%` : ''}`;
  $('sc-bar').style.width = (G.max ? 100 * G.score / G.max : 0) + '%';
  const total = G.game.moves.filter((_, i) => (i % 2 === 0) === (G.me === 'white')).length;
  $('sc-line').textContent = `Move ${Math.min(G.guesses + (G.done ? 0 : 1), total)} of ${total} · ${G.matched} exact match${G.matched === 1 ? '' : 'es'}`;
  // Move list so far; your moves are coloured by how many points you got.
  const pos = Chess.default();
  let html = '';
  for (let i = 0; i < G.ply; i++) {
    const m = parseUci(G.game.moves[i]), san = makeSan(pos, m); pos.play(m);
    const mark = G.marks[i] != null ? ` class="m${G.marks[i] >= 10 ? 10 : G.marks[i] >= 5 ? 7 : G.marks[i] > 0 ? 3 : 0}"` : '';
    html += (i % 2 === 0 ? `<span class="num">${i / 2 + 1}.</span>` : '') + `<span${mark}>${esc(san)}</span> `;
  }
  $('moves').innerHTML = html || '<span class="muted">The game starts…</span>';
  $('moves').scrollTop = 99999;
  $('b-hint').disabled = $('b-skip').disabled = G.busy || G.done || G.pos.turn !== G.me;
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
async function moveTo(from, to) {
  const p = G.pos.board.get(from);
  let promotion;
  if (p && p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) { promotion = await askPromotion(p.color); if (!promotion) { render(); return; } }
  guess({ from, to, promotion });
}

// ---------------------------------------------------------------- input (tap or drag)
const canMove = () => G && !G.busy && !G.done && G.pos.turn === G.me;
function squareAt(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest('#board .sq'); return s ? parseSquare(s.dataset.sq) : undefined; }
let press = null;
function setupInput() {
  const board = $('board');
  board.addEventListener('pointerdown', e => {
    if (!canMove()) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq === undefined) return;
    if (selected !== null && targets.has(sq)) { e.preventDefault(); moveTo(selected, sq); return; }
    const p = G.pos.board.get(sq);
    if (!p || p.color !== G.me) { selected = null; targets = new Map(); render(); return; }
    e.preventDefault();
    selected = sq; targets = new Map([...G.pos.dests(sq)].map(t => [t, true])); render();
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
    if (p.ghost) { p.ghost.remove(); const to = squareAt(e.clientX, e.clientY); if (to !== undefined && targets.has(to)) { markDragDrop(); moveTo(p.sq, to); } else render(); }
  });
  board.addEventListener('pointercancel', () => { if (press && press.ghost) press.ghost.remove(); press = null; render(); });
}
async function loadBest() {
  try {
    const r = await fetch('/api/guess', { credentials: 'same-origin' });
    if (!r.ok) return;
    for (const s of (await r.json()).scores) best[s.game] = Math.max(best[s.game] || 0, s.best);
    if (!$('pick').hidden) showList();
  } catch (e) {}
}

function boot() {
  setupInput();
  $('b-hint').onclick = showHint;
  $('b-skip').onclick = skip;
  $('b-flip').onclick = () => { flipped = !flipped; render(); };
  $('b-quit').onclick = () => { if (G) G.done = true; G = null; loadBest(); showList(); };
  for (const b of $('filters').querySelectorAll('button')) b.onclick = () => {
    level = b.dataset.l;
    for (const x of $('filters').querySelectorAll('button')) x.classList.toggle('on', x === b);
    showList();
  };
  const want = new URLSearchParams(location.search).get('g');
  const g = GAMES.find(x => x.key === want);
  if (g) startGame(g); else showList();
  loadBest();
  window.__guess = { get G() { return G; }, GAMES, startGame, guess: u => guess(parseUci(u)), skip, showHint };
}
document.addEventListener('DOMContentLoaded', boot);
