// Rook_Replay Bughouse: you + a Stockfish partner vs two Stockfish opponents, on two boards.
// Board A: you vs Opponent A. Board B: your partner (opposite colour) vs Opponent B.
// Every capture goes to the capturer's PARTNER's pocket on the other board.
import { normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { setupPosition, defaultPosition } from 'chessops/variant';
import { makeSquare, parseSquare, parseUci, makeUci, opposite, squareFile, squareRank } from 'chessops/util';
import PIECES from './pieces.json';

const $ = id => document.getElementById(id);
const ROLES = ['queen', 'rook', 'bishop', 'knight', 'pawn'];
const LEVELS = {
  casual:       { label: 'Casual',       skill: 4,  ms: 250 },
  intermediate: { label: 'Intermediate', skill: 9,  ms: 400 },
  club:         { label: 'Club',         skill: 14, ms: 600 },
  strong:       { label: 'Strong',       skill: 18, ms: 800 },
  max:          { label: 'Stockfish Max', skill: 20, ms: 1000 },
};
const TIMES = { '1': '1 min', '2': '2 min', '3': '3 min', '5': '5 min', '0': 'No clock' };
const SETTINGS_KEY = 'rook-replay-settings';
const pieceImg = (c, r) => PIECES[(c === 'white' ? 'w' : 'b') + r];

// ---------------------------------------------------------------- engine (one Fairy-Stockfish shared by the three bots)
class Fairy {
  constructor() { this.listener = null; this.chain = Promise.resolve(); this.ready = false; this.failed = false; this.name = 'Fairy-Stockfish'; }
  async start() {
    if (typeof crossOriginIsolated !== 'undefined' && !crossOriginIsolated) throw new Error('not isolated');
    await new Promise((res, rej) => {
      if (window.Stockfish) return res();
      const s = document.createElement('script'); s.src = '/engine/fairy/stockfish.js'; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
    this.mod = await window.Stockfish({ locateFile: f => '/engine/fairy/' + f });
    this.mod.addMessageListener(l => { if (this.listener) this.listener(String(l)); });
    await this.wait('uciok', 'uci');
    this.mod.postMessage('setoption name UCI_Chess960 value false');
    this.mod.postMessage('setoption name UCI_Variant value ' + this.variant);
    await this.wait('readyok', 'isready');
    this.ready = true;
  }
  wait(token, cmd) {
    return new Promise(res => { this.listener = l => { if (l.startsWith('id name ')) this.name = l.slice(8); if (l.startsWith(token)) { this.listener = null; res(); } }; this.mod.postMessage(cmd); });
  }
  // -> bestmove string or null
  search(fen, skill, ms) {
    const run = () => new Promise(res => {
      this.listener = l => { if (l.startsWith('bestmove')) { this.listener = null; const b = l.split(' ')[1]; res(b && b !== '(none)' ? b : null); } };
      this.mod.postMessage('setoption name Skill Level value ' + skill);
      this.mod.postMessage('position fen ' + fen);
      this.mod.postMessage('go movetime ' + Math.max(40, Math.round(ms)));
    });
    const p = this.chain.then(run);
    this.chain = p.catch(() => null);
    return p;
  }
}
const engine = new Fairy();
engine.variant = 'bughouse';

// ---------------------------------------------------------------- game state
let G = null;
const startPos = () => defaultPosition('crazyhouse');
function newGame() {
  const tsel = $('b-time').value;
  let color = $('b-color').value;
  if (color === 'random') color = Math.random() < 0.5 ? 'white' : 'black';
  const base = parseInt(tsel, 10) * 60000;
  G = {
    you: color, level: LEVELS[$('b-level').value] || LEVELS.intermediate, base,
    boards: [
      { pos: startPos(), sans: [], ucis: [], last: null, human: color, clock: { white: base, black: base }, lastTs: null, started: false, thinking: false },
      { pos: startPos(), sans: [], ucis: [], last: null, human: null, clock: { white: base, black: base }, lastTs: null, started: false, thinking: false },
    ],
    over: null, selBoard: 0, selected: null, drop: null, targets: new Map(), startedAt: Date.now(),
    partnerHuman: $('b-partner').value === 'you', saved: false,
  };
  saveSettings();
  render();
  schedule();
}
// Seat names: board A = you vs Opponent A; board B = partner (opposite colour) vs Opponent B.
function seat(b, color) {
  if (b === 0) return color === G.you ? 'You' : 'Opponent A';
  return color === opposite(G.you) ? (G.partnerHuman ? 'You (partner seat)' : 'Partner') : 'Opponent B';
}
const humanColor = b => (b === 0 ? G.you : G.partnerHuman ? opposite(G.you) : null);
const teamOf = (b, color) => ((b === 0 && color === G.you) || (b === 1 && color === opposite(G.you)) ? 'us' : 'them');

function timeLeft(b, color) {
  const B = G.boards[b];
  if (!G.base) return Infinity;
  const running = !G.over && B.started && B.pos.turn === color;
  return B.clock[color] - (running && B.lastTs ? Date.now() - B.lastTs : 0);
}

// Play a move on board b; captured material goes to the partner on the other board.
function play(b, move) {
  const B = G.boards[b], O = G.boards[1 - b];
  const pos = B.pos;
  const mover = pos.turn;
  if (!pos.isLegal(move)) return false;
  const san = makeSan(pos, move);
  const before = {}; for (const r of ROLES) before[r] = pos.pockets[mover][r];
  const now = Date.now();
  if (G.base) {
    if (B.started && B.lastTs) B.clock[mover] = Math.max(0, B.clock[mover] - (now - B.lastTs));
    B.started = true;
  }
  B.lastTs = now;
  pos.play(move);
  // Move any newly captured piece from the capturer's pocket to the partner's pocket (opposite colour, other board).
  for (const r of ROLES) {
    const gained = pos.pockets[mover][r] - before[r] + (move.role === r ? 1 : 0);
    if (gained > 0) {
      pos.pockets[mover][r] -= gained;
      O.pos.pockets[opposite(mover)][r] += gained;
    }
  }
  B.sans.push(san.startsWith('@') ? 'P' + san : san);
  B.ucis.push(makeUci(move));
  B.last = move;
  checkEnd();
  if (!G.over) playSound(pos.isCheck() ? 'check' : san.includes('x') ? 'capture' : 'move');
  else playSound('end');
  return true;
}
function checkEnd() {
  if (G.over) return;
  for (let b = 0; b < 2; b++) {
    const pos = G.boards[b].pos;
    if (pos.isCheckmate()) return finish(teamOf(b, opposite(pos.turn)), `Checkmate on board ${b === 0 ? 'A' : 'B'} (${seat(b, opposite(pos.turn))} mated ${seat(b, pos.turn)})`);
    if (pos.isStalemate()) return finish(null, `Stalemate on board ${b === 0 ? 'A' : 'B'}`);
  }
  if (G.base) for (let b = 0; b < 2; b++) for (const c of ['white', 'black']) {
    if (timeLeft(b, c) <= 0) { G.boards[b].clock[c] = 0; return finish(teamOf(b, opposite(c)), `${seat(b, c)} ran out of time on board ${b === 0 ? 'A' : 'B'}`); }
  }
}
function finish(winnerTeam, reason) {
  for (const B of G.boards) if (B.started && B.lastTs && G.base) B.clock[B.pos.turn] = Math.max(0, B.clock[B.pos.turn] - (Date.now() - B.lastTs));
  G.over = { winnerTeam, reason };
  G.selected = null; G.drop = null; G.targets = new Map();
  render();
  saveToStats();
}
// Bughouse results go into your stats (board A moves are stored as the game record).
async function saveToStats() {
  if (G.saved) return;
  G.saved = true;
  const A = G.boards[0], Bb = G.boards[1];
  if (!A.ucis.length && !Bb.ucis.length) return;
  const num = sans => sans.map((x, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + x).join(' ');
  const res = G.over.winnerTeam === 'us' ? 'win' : G.over.winnerTeam === 'them' ? 'loss' : 'draw';
  const pgn = `[Event "Bughouse vs Stockfish"]\n[Site "Rook_Replay"]\n[Variant "Bughouse"]\n[Result "${res}"]\n[Termination "${G.over.reason}"]\n\n` +
    `{Board A — you (${G.you})} ${num(A.sans)}\n\n{Board B — ${G.partnerHuman ? 'you, partner seat' : 'Stockfish partner'} (${opposite(G.you)})} ${num(Bb.sans)}\n`;
  try {
    await fetch('/api/games', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
      variant: 'bughouse', start_fen: makeFen(startPos().toSetup()), moves: A.ucis, player_color: G.you, preset: null,
      variety: $('b-level').value, result: res, termination: G.over.reason.slice(0, 60),
      time_control: G.base ? `${G.base / 60000}+0` : null, opening: G.partnerHuman ? 'Both boards' : null, pgn,
    }) });
  } catch (e) { /* offline */ }
}

// ---------------------------------------------------------------- bots
async function botMove(b) {
  const B = G.boards[b];
  if (G.over || B.thinking) return;
  const color = B.pos.turn;
  if (color === humanColor(b)) return;
  B.thinking = true;
  const game = G;
  const fen = makeFen(B.pos.toSetup());
  let ms = G.level.ms * (0.6 + Math.random() * 0.8);
  if (G.base) ms = Math.min(ms, timeLeft(b, color) / 25);
  let uci = null;
  try { uci = await engine.search(fen, G.level.skill, ms); } catch (e) { uci = null; }
  B.thinking = false;
  if (game !== G || G.over) return;
  // If the pockets changed while thinking (a capture on the other board), the move is still legal-checked.
  let m = uci && parseUci(uci);
  if (m && m.from !== undefined) m = normalizeMove(B.pos, m);
  if (m && B.pos.turn === color && B.pos.isLegal(m)) play(b, m);
  render();
}
function schedule() {
  if (!G || G.over || !engine.ready) return;
  for (let b = 0; b < 2; b++) {
    const B = G.boards[b];
    if (!B.thinking && B.pos.turn !== humanColor(b)) botMove(b);
  }
}

// ---------------------------------------------------------------- your input (board A)
function myTurn(b = 0) { return !!G && !G.over && G.boards[b].pos.turn === humanColor(b); }
function anyTurn() { return myTurn(0) || myTurn(1); }
function targetsFor(b, sq) {
  const pos = G.boards[b].pos, map = new Map();
  for (const to of pos.dests(sq)) map.set(to, { from: sq, to });
  const p = pos.board.get(sq);
  if (p && p.role === 'king') for (const [to, mv] of [...map]) {
    const t = pos.board.get(to);
    if (t && t.role === 'rook' && t.color === p.color) { const land = (squareFile(to) > squareFile(sq) ? 6 : 2) + squareRank(sq) * 8; if (!map.has(land)) map.set(land, mv); }
  }
  return map;
}
function onSquare(b, sq) {
  if (!myTurn(b)) return;
  const pos = G.boards[b].pos;
  if (G.selBoard === b && (G.selected !== null || G.drop) && G.targets.has(sq)) {
    const mv = G.targets.get(sq);
    const pc = mv.from !== undefined && pos.board.get(mv.from);
    if (pc && pc.role === 'pawn' && (squareRank(mv.to) === 7 || squareRank(mv.to) === 0)) {
      return askPromotion(pos.turn).then(role => { if (role && myTurn(b)) { play(b, { ...mv, promotion: role }); clearSel(); render(); schedule(); } });
    }
    play(b, mv); clearSel(); render(); schedule();
    return;
  }
  const p = pos.board.get(sq);
  if (p && p.color === pos.turn && !(G.selBoard === b && G.selected === sq)) { clearSel(); G.selBoard = b; G.selected = sq; G.targets = targetsFor(b, sq); }
  else clearSel();
  render();
}
function onPocket(b, role) {
  if (!myTurn(b)) return;
  if (G.selBoard === b && G.drop === role) { clearSel(); render(); return; }
  clearSel(); G.selBoard = b; G.drop = role;
  const pos = G.boards[b].pos;
  for (let sq = 0; sq < 64; sq++) if (pos.isLegal({ role, to: sq })) G.targets.set(sq, { role, to: sq });
  render();
}
function clearSel() { G.selected = null; G.drop = null; G.targets = new Map(); }
function askPromotion(color) {
  return new Promise(resolve => {
    const row = $('promo-row'); row.innerHTML = '';
    for (const r of ['queen', 'rook', 'bishop', 'knight']) {
      const b = document.createElement('button'); b.className = 'promo-btn'; b.style.backgroundImage = `url("${pieceImg(color, r)}")`; b.setAttribute('aria-label', r);
      b.onclick = () => { $('promo').hidden = true; resolve(r); }; row.appendChild(b);
    }
    $('promo-cancel').onclick = () => { $('promo').hidden = true; resolve(null); };
    $('promo').hidden = false;
  });
}

// ---------------------------------------------------------------- sounds
let actx = null;
function tone(f, d, type = 'triangle', g = 0.1, delay = 0) {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime + delay, o = actx.createOscillator(), gn = actx.createGain();
    o.type = type; o.frequency.value = f; gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
let settings = { theme: 'green', sound: true };
function playSound(k) {
  if (!settings.sound) return;
  if (k === 'move') tone(330, 0.06); else if (k === 'capture') tone(160, 0.1, 'square', 0.07);
  else if (k === 'check') { tone(660, 0.08); tone(880, 0.1, 'triangle', 0.1, 0.08); } else if (k === 'end') { tone(523, 0.3, 'sine'); tone(784, 0.4, 'sine', 0.08, 0.15); }
}
function loadSettings() {
  try { settings = Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
  const T = { green: ['#eeeed2', '#769656'], brown: ['#f0d9b5', '#b58863'], blue: ['#dee3e6', '#8ca2ad'], grey: ['#e3e3e3', '#a3a3a3'], purple: ['#ece4f7', '#9f87c4'], coral: ['#f6e4d8', '#d58a6e'], night: ['#a5adb8', '#4f5966'] }[settings.theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
  try { const b = JSON.parse(localStorage.getItem('rook-replay-bughouse') || '{}'); for (const k of ['b-time', 'b-level', 'b-color', 'b-partner']) if (b[k]) $(k).value = b[k]; } catch (e) {}
}
function saveSettings() { try { localStorage.setItem('rook-replay-bughouse', JSON.stringify({ 'b-time': $('b-time').value, 'b-level': $('b-level').value, 'b-color': $('b-color').value, 'b-partner': $('b-partner').value })); } catch (e) {} }

// ---------------------------------------------------------------- rendering
const fmt = ms => {
  if (ms === Infinity) return '∞';
  ms = Math.max(0, ms);
  if (ms < 10000) return '0:' + (ms / 1000).toFixed(1).padStart(4, '0');
  const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
function drawBoard(b) {
  const B = G.boards[b], pos = B.pos;
  const flipped = b === 0 ? G.you === 'black' : opposite(G.you) === 'black';
  const el = $(b === 0 ? 'board-a' : 'board-b');
  const checkSq = pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  const frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (B.last && (sq === B.last.from || sq === B.last.to)) d.classList.add('last');
    if (b === G.selBoard && sq === G.selected) d.classList.add('sel');
    if (sq === checkSq) d.classList.add('check');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (b === G.selBoard && G.targets.has(sq)) d.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    if (humanColor(b)) d.onclick = () => onSquare(b, sq);
    frag.appendChild(d);
  }
  el.replaceChildren(frag);
  const top = flipped ? 'white' : 'black', bot = opposite(top);
  for (const [where, color] of [['top', top], ['bot', bot]]) {
    const id = `${b === 0 ? 'a' : 'b'}-${where}`;
    const pk = pos.pockets[color];
    const mine = color === humanColor(b);
    let h = `<span class="who ${teamOf(b, color)}">${seat(b, color)}</span>`;
    for (const r of ROLES) if (pk[r]) h += `<button class="pk${mine && G.drop === r ? ' on' : ''}" data-role="${r}" data-b="${b}" ${mine && myTurn(b) ? '' : 'disabled'} style="background-image:url('${pieceImg(color, r)}')" aria-label="${r}">${pk[r] > 1 ? `<i>${pk[r]}</i>` : ''}</button>`;
    $(id).innerHTML = h;
    const ck = $(id + '-clock');
    ck.hidden = !G.base;
    ck.textContent = fmt(timeLeft(b, color));
    ck.classList.toggle('run', !G.over && B.started && pos.turn === color);
    ck.classList.toggle('low', G.base && timeLeft(b, color) < 10000);
  }
  for (const btn of document.querySelectorAll(`#${b === 0 ? 'a' : 'b'}-bot .pk:not([disabled]), #${b === 0 ? 'a' : 'b'}-top .pk:not([disabled])`)) btn.onclick = () => onPocket(b, btn.dataset.role);
  el.classList.toggle('live', !!humanColor(b));
  $(b === 0 ? 'moves-a' : 'moves-b').textContent = B.sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s).join(' ') || '—';
}
// Clocks only (cheap; runs several times a second without touching the boards).
function updateClocks() {
  if (!G || !G.base) return;
  for (let b = 0; b < 2; b++) {
    const B = G.boards[b];
    const flipped = b === 0 ? G.you === 'black' : opposite(G.you) === 'black';
    const top = flipped ? 'white' : 'black';
    for (const [where, color] of [['top', top], ['bot', opposite(top)]]) {
      const ck = $(`${b === 0 ? 'a' : 'b'}-${where}-clock`);
      const t = timeLeft(b, color);
      ck.textContent = fmt(t);
      ck.classList.toggle('run', !G.over && B.started && B.pos.turn === color);
      ck.classList.toggle('low', t < 10000);
    }
  }
}
function render() {
  if (!G) return;
  drawBoard(0); drawBoard(1);
  let st;
  if (engine.failed) st = 'Could not load the engine. Please refresh the page.';
  else if (!engine.ready) st = 'Loading Stockfish…';
  else if (G.over) st = (G.over.winnerTeam === 'us' ? 'Your team wins! ' : G.over.winnerTeam === 'them' ? 'Your team loses. ' : 'Draw. ') + G.over.reason;
  else {
    const parts = [];
    if (myTurn(0)) parts.push('Your move on board A' + (G.boards[0].pos.isCheck() ? ' (check!)' : ''));
    if (myTurn(1)) parts.push('Your move on board B' + (G.boards[1].pos.isCheck() ? ' (check!)' : ''));
    st = parts.join(' · ') || (G.partnerHuman ? 'Opponents are thinking…' : 'Opponent A is thinking…');
  }
  $('b-title').textContent = G.partnerHuman ? 'Board B — you play your partner’s seat too' : 'Board B — your partner';
  $('b-status').textContent = st;
  $('b-status').classList.toggle('over', !!G.over);
  $('b-resign').disabled = !!G.over;
}

// ---------------------------------------------------------------- boot
function boot() {
  $('b-time').innerHTML = Object.entries(TIMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('b-time').value = '3';
  $('b-level').innerHTML = Object.entries(LEVELS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  $('b-level').value = 'intermediate';
  loadSettings();
  $('b-new').onclick = newGame;
  $('b-resign').onclick = () => { if (G && !G.over && confirm('Resign for your team?')) finish('them', 'You resigned'); };
  newGame();
  engine.start().then(() => { render(); schedule(); }).catch(() => { engine.failed = true; render(); });
  setInterval(() => { if (G && !G.over) { checkEnd(); updateClocks(); schedule(); } }, 150);
  window.__bug = { get G() { return G; }, play, engine, newGame, onPocket, onSquare, render, myTurn,
    setFen(b, fen) { G.boards[b].pos = setupPosition('crazyhouse', parseFen(fen).unwrap()).unwrap(); G.boards[b].last = null; render(); } };
}
document.addEventListener('DOMContentLoaded', boot);
