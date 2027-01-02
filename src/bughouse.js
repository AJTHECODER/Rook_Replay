// CheckBlitz Bughouse: you + a Stockfish partner vs two Stockfish opponents, on two boards.
// Board A: you vs Opponent A. Board B: your partner (opposite colour) vs Opponent B.
// Every capture goes to the capturer's PARTNER's pocket on the other board.
import { normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { setupPosition, defaultPosition } from 'chessops/variant';
import { makeSquare, parseSquare, parseUci, makeUci, opposite, squareFile, squareRank } from 'chessops/util';
import { glide, pieceImg, THEME_PAIRS, maybeAnimate, markDragDrop } from './style.js';
import { winPct, classify, moveAccuracy, CLASSES, CLASS_ORDER } from './review.js';

import { loadFairy } from './fairy-loader.js';
import { weakParams, pickWeakMove, WEAK_LIMIT, WEAK_MULTIPV } from './weak-play.js';
import { moveSound } from './move-sounds.js';
import { newSaveKey } from './save-key.js';
import { boardWith, confirmBar, confirmOn, confirmSwitch, isAsked } from './confirm-move.js';
import { boardKeys, promoKeys, spoken, squareName } from './board-keys.js';
const $ = id => document.getElementById(id);
const ROLES = ['queen', 'rook', 'bishop', 'knight', 'pawn'];
// Strength by rating. Fairy-Stockfish's Skill Level covers the top end; below 1320 the bots choose among
// the engine's top moves like a player of that rating (see weak-play.js).
const LEVELS = {};
for (let e = 100; e <= 3000; e += 100) {
  LEVELS['e' + e] = e < WEAK_LIMIT
    ? { label: e + ' Elo', elo: e, skill: 20, ms: 250, weak: weakParams(e), blunder: 0 }
    : { label: e + ' Elo', elo: e, skill: Math.max(0, Math.min(20, Math.round((e - 1100) / 90))), ms: Math.round(200 + Math.max(0, e - 1000) * 0.3), blunder: 0 };
}
LEVELS.max = { label: 'Stockfish Max', elo: 3200, skill: 20, ms: 1000, blunder: 0 };
const OLD_LEVELS = { casual: 'e1200', intermediate: 'e1600', club: 'e1900', strong: 'e2300', max: 'max' };
// How long the bots take per move (thinking time is spent on their clocks, like a real player).
const PACES = { match: { label: 'Match my speed' }, slow: { label: 'Slow (~8 s a move)', ms: 8000 }, normal: { label: 'Normal (~4 s a move)', ms: 4000 }, fast: { label: 'Fast (~1 s a move)', ms: 900 } };
const TIMES = { '1': '1 min', '2': '2 min', '3': '3 min', '5': '5 min', '0': 'No clock' };
const SETTINGS_KEY = 'rook-replay-settings';

// ---------------------------------------------------------------- engine (one Fairy-Stockfish shared by the three bots)
class Fairy {
  constructor() { this.listener = null; this.chain = Promise.resolve(); this.ready = false; this.failed = false; this.name = 'Fairy-Stockfish'; }
  async start() {
    this.mod = await loadFairy();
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
  // -> { best, lines: [{ score: {type, value}, pv: [uci] }] }
  search(fen, skill, ms, multipv = 1) {
    const run = () => new Promise(res => {
      const lines = new Map();
      this.listener = l => {
        if (l.startsWith('info') && l.includes(' pv ') && !l.includes('bound')) {
          const t = l.split(' ');
          const mi = t.indexOf('multipv'), si = t.indexOf('score');
          const k = mi >= 0 ? parseInt(t[mi + 1], 10) : 1;
          lines.set(k, { score: si >= 0 ? { type: t[si + 1], value: parseInt(t[si + 2], 10) } : null, pv: t.slice(t.indexOf('pv') + 1) });
        } else if (l.startsWith('bestmove')) {
          this.listener = null;
          const b = l.split(' ')[1];
          res({ best: b && b !== '(none)' ? b : null, lines: [...lines.entries()].sort((x, y) => x[0] - y[0]).map(e => e[1]) });
        }
      };
      this.mod.postMessage('setoption name Skill Level value ' + skill);
      this.mod.postMessage('setoption name MultiPV value ' + multipv);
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
// keep: false for the empty boards behind a review, which must not take the place of the game in this tab.
let keeping = true;
function newGame(keep = true) {
  keeping = keep;
  const tsel = $('b-time').value;
  let color = $('b-color').value;
  if (color === 'random') color = Math.random() < 0.5 ? 'white' : 'black';
  const base = parseInt(tsel, 10) * 60000;
  G = {
    you: color, levelName: $('b-level').value, level: LEVELS[$('b-level').value] || LEVELS.e1200, base, pace: PACES[$('b-pace').value] ? $('b-pace').value : 'match', mySamples: [],
    boards: [
      { pos: startPos(), sans: [], ucis: [], last: null, human: color, clock: { white: base, black: base }, lastTs: null, started: false, thinking: false, turnSince: Date.now() },
      { pos: startPos(), sans: [], ucis: [], last: null, human: null, clock: { white: base, black: base }, lastTs: null, started: false, thinking: false, turnSince: Date.now() },
    ],
    over: null, selBoard: 0, selected: null, drop: null, targets: new Map(), startedAt: Date.now(),
    partnerHuman: $('b-partner').value === 'you', saved: false, timeline: [],
  };
  R = null;
  if (keep) keepGame();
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

// A phone that sleeps, or a tab far in the background, stops the bots too: what they missed doesn't come off their clocks.
let beat = Date.now();
function wokeUp() {
  const now = Date.now(), gone = now - beat; beat = now;
  if (gone < 3000 || !G || G.over || R) return;
  G.boards.forEach((B, b) => { if (B.started && B.lastTs && B.pos.turn !== humanColor(b)) B.lastTs = Math.min(now, B.lastTs + gone); });
}

// The game going on is kept in this tab after every move, so a refresh or a look at another page doesn't lose it.
// The clocks stand still while Bughouse isn't open.
const GAME_KEY = 'cb-bughouse-game';
function keepGame() {
  try {
    if (!G || G.over || !G.timeline.length) { sessionStorage.removeItem(GAME_KEY); return; }
    const { you, levelName, base, pace, mySamples, startedAt, partnerHuman, timeline } = G;
    sessionStorage.setItem(GAME_KEY, JSON.stringify({ who: owner(), you, levelName, base, pace, mySamples, startedAt, partnerHuman, timeline, clocks: [0, 1].map(b => ({ white: timeLeft(b, 'white'), black: timeLeft(b, 'black') })) }));
  } catch (e) { /* storage unavailable */ }
}
// Puts that game back on the boards. False when there is none.
function bringBack() {
  let k = null; try { k = JSON.parse(sessionStorage.getItem(GAME_KEY) || 'null'); } catch (e) {}
  if (!k || k.who !== owner() || !Array.isArray(k.timeline) || !k.timeline.length) return false;
  const now = Date.now(), side = human => ({ pos: startPos(), sans: [], ucis: [], last: null, human, clock: { white: k.base, black: k.base }, lastTs: null, started: false, thinking: false, turnSince: now });
  G = { you: k.you, levelName: k.levelName, level: LEVELS[k.levelName] || LEVELS.e1200, base: k.base, pace: k.pace, mySamples: k.mySamples || [], boards: [side(k.you), side(null)],
    over: null, selBoard: 0, selected: null, drop: null, targets: new Map(), startedAt: k.startedAt, partnerHuman: k.partnerHuman, saved: false, timeline: [] };
  for (const [b, uci] of k.timeline) {
    const move = parseUci(uci); if (!move || !G.boards[b].pos.isLegal(move)) { G = null; return false; }
    putMove(b, move);
  }
  G.boards.forEach((B, b) => { if (!B.ucis.length && !G.base) return; B.lastTs = now; B.started = !!G.base; if (G.base) B.clock = k.clocks[b]; });
  render(); return true;
}
// Play a move on board b; captured material goes to the partner on the other board.
function play(b, move) {
  const B = G.boards[b];
  const pos = B.pos;
  const mover = pos.turn;
  if (!pos.isLegal(move)) return false;
  wokeUp();
  const now = Date.now();
  // Learn how long you take per move, so the bots can match your pace.
  if (mover === humanColor(b)) G.mySamples = G.mySamples.concat(Math.max(800, Math.min(30000, now - (B.turnSince || now)))).slice(-6);
  B.turnSince = now;
  if (G.base) {
    if (B.started && B.lastTs) B.clock[mover] = Math.max(0, B.clock[mover] - (now - B.lastTs));
    // Both boards start with the first move of the game, as in a real match: White on the other board can't think for free.
    for (const x of G.boards) if (!x.started) { x.started = true; x.lastTs = now; }
  }
  B.lastTs = now;
  const san = putMove(b, move);
  checkEnd();
  keepGame();
  if (!G.over) moveSound(pos.isCheck() ? 'check' : san.includes('x') ? 'capture' : 'move');
  else moveSound('end');
  return true;
}
// The move itself, on the board and in the pockets. Returns how it is written.
function putMove(b, move) {
  const B = G.boards[b], O = G.boards[1 - b], pos = B.pos, mover = pos.turn, san = makeSan(pos, move);
  const before = {}; for (const r of ROLES) before[r] = pos.pockets[mover][r];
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
  G.timeline.push([b, makeUci(move)]);
  B.last = move;
  return san;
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
  keepGame();
  render();
  if ($('b-status').getBoundingClientRect().top < 56 || $('b-status').getBoundingClientRect().bottom > innerHeight) $('b-status').scrollIntoView({ block: 'center', behavior: glide() }); // on a phone the result is far above the boards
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
  const pgn = `[Event "Bughouse vs Stockfish"]\n[Site "CheckBlitz"]\n[Variant "Bughouse"]\n[Result "${res}"]\n[Termination "${G.over.reason}"]\n\n` +
    `{Board A — you (${G.you})} ${num(A.sans)}\n\n{Board B — ${G.partnerHuman ? 'you, partner seat' : 'Stockfish partner'} (${opposite(G.you)})} ${num(Bb.sans)}\n`;
  const data = JSON.stringify({
    key: newSaveKey(), variant: 'bughouse', start_fen: makeFen(startPos().toSetup()), moves: A.ucis, player_color: G.you, preset: null,
    variety: $('b-level').value, result: res, termination: G.over.reason.slice(0, 60),
    time_control: G.base ? `${G.base / 60000}+0` : null, opening: G.partnerHuman ? 'Both boards' : null, pgn,
    extra: JSON.stringify({ timeline: G.timeline, you: G.you, partnerHuman: G.partnerHuman, result: G.over }),
  });
  sendGames([data]);
}
// Games that could not be saved wait in this browser, each with the account that played it, and are sent when Bughouse is
// opened again. The key in them stays the same, so the server keeps a game once.
const UNSAVED_KEY = 'cb-bughouse-unsaved';
const owner = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } }; // see src/pwa-head.html
const unsaved = () => { try { return JSON.parse(localStorage.getItem(UNSAVED_KEY) || '[]'); } catch (e) { return []; } };
const keepUnsaved = list => { try { if (list.length) localStorage.setItem(UNSAVED_KEY, JSON.stringify(list.slice(-10))); else localStorage.removeItem(UNSAVED_KEY); } catch (e) {} };
let notKept = []; // games there was no room for in this browser (its storage is full or off): tried again from here
async function sendGames(list, who = owner()) {
  const box = $('b-save');
  let why = null;
  for (const data of list) {
    let r = null;
    try { r = await fetch('/api/games', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: data, keepalive: data.length < 60000 }); } catch (e) {} // keepalive: see saveGameToServer in app.js
    const rest = unsaved().filter(g => g.data !== data);
    notKept = notKept.filter(g => g.data !== data);
    if (r && r.ok) { keepUnsaved(rest); continue; }
    keepUnsaved([...rest, { who, data, t: (unsaved().find(g => g.data === data) || { t: Date.now() }).t }]);
    if (!unsaved().some(g => g.data === data)) notKept.push({ who, data });
    why = !r ? 'Check your internet connection.' : r.status === 401 ? 'You are logged out: <a href="/login?next=/bughouse">log in</a> and it will be saved.' : 'Something went wrong on the server.';
  }
  box.hidden = !why;
  if (!why) return;
  box.innerHTML = `Your game is not saved yet. ${why} <button id="b-save-again">Try again</button>`;
  $('b-save-again').onclick = () => { box.hidden = true; sendGames([...unsaved(), ...notKept].filter(g => g.who === who).map(g => g.data), who); };
}
async function sendUnsaved() {
  if (!unsaved().length) return;
  try {
    const r = await fetch('/api/me', { credentials: 'same-origin' }), me = r.ok ? (await r.json()).user : null;
    // A game a visitor played goes only to an account made after it.
    if (me) sendGames(unsaved().filter(g => (g.who ? g.who === String(me.id) : !(me.joined < g.t))).map(g => g.data), String(me.id));
  } catch (e) {} // still no internet: next time
}

// ---------------------------------------------------------------- bots
async function botMove(b) {
  const B = G.boards[b];
  if (G.over || B.thinking) return;
  const color = B.pos.turn;
  if (color === humanColor(b)) return;
  B.thinking = true;
  const game = G;
  const plyAt = B.ucis.length;
  // Think like a person: wait a human-like time before answering (it comes off the bot's clock).
  let wait = paceMs() * (0.6 + Math.random() * 0.8);
  if (G.base) wait = Math.min(wait, timeLeft(b, color) / 30);
  if (B.ucis.length < 2) wait = Math.min(wait, 1500); // don't stall the very first moves
  await new Promise(r => setTimeout(r, Math.max(0, wait)));
  if (game !== G || G.over || R || B.ucis.length !== plyAt) { if (game === G) B.thinking = false; return; }
  const fen = makeFen(B.pos.toSetup());
  let ms = G.level.ms * (0.6 + Math.random() * 0.8);
  if (G.base) ms = Math.min(ms, timeLeft(b, color) / 25);
  let uci = null;
  let lines = [];
  try { const res = await engine.search(fen, G.level.skill, ms, G.level.weak ? WEAK_MULTIPV : 1); uci = res.best; lines = res.lines; } catch (e) { uci = null; }
  B.thinking = false;
  if (game !== G || G.over) return;
  // Lower ratings choose among the engine's top moves like a player of that rating.
  if (G.level.weak) {
    const legal = () => {
      const all = [];
      for (const [from, dests] of B.pos.allDests()) for (const to of dests) {
        const p = B.pos.board.get(from);
        all.push(makeUci({ from, to, promotion: p && p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0) ? 'queen' : undefined }));
      }
      return all;
    };
    uci = pickWeakMove(lines, legal, G.level.weak, Math.random, B.pos.fullmoves) || uci;
  }
  // If the pockets changed while thinking (a capture on the other board), the move is still legal-checked.
  let m = uci && parseUci(uci);
  if (m && m.from !== undefined) m = normalizeMove(B.pos, m);
  if (m && B.pos.turn === color && B.pos.isLegal(m)) play(b, m);
  render();
}
function paceMs() {
  const p = PACES[G.pace] || PACES.match;
  if (p.ms) return p.ms;
  const s = G.mySamples;
  return s.length ? Math.max(1200, s.reduce((a, b) => a + b, 0) / s.length) : 4000;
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
// Each board can have a move that waits for a yes (confirm-move.js): { move, at, ply }. at: the square that was tapped.
const askedOn = b => { const B = G.boards[b]; return B.asked && myTurn(b) && B.asked.ply === B.ucis.length ? B.asked : null; };
function chooseMove(b, move, at) {
  if (confirmOn()) { G.boards[b].asked = { move, at, ply: G.boards[b].ucis.length }; clearSel(); render(); return; }
  play(b, move); clearSel(); render(); schedule();
}
function confirmYes(b) { const ask = askedOn(b); if (!ask) return; G.boards[b].asked = null; markDragDrop(); play(b, ask.move); render(); schedule(); }
function confirmNo(b) { G.boards[b].asked = null; render(); }
function onSquare(b, sq) {
  if (!myTurn(b)) return;
  if (askedOn(b)) { if (sq === askedOn(b).at) return; G.boards[b].asked = null; } // the same square again is a double click; any other calls the move off
  const pos = G.boards[b].pos;
  if (G.selBoard === b && (G.selected !== null || G.drop) && G.targets.has(sq)) {
    const mv = G.targets.get(sq);
    const pc = mv.from !== undefined && pos.board.get(mv.from);
    if (pc && pc.role === 'pawn' && (squareRank(mv.to) === 7 || squareRank(mv.to) === 0)) {
      return askPromotion(pos.turn).then(role => { if (role && myTurn(b)) chooseMove(b, { ...mv, promotion: role }, sq); });
    }
    chooseMove(b, mv, sq);
    return;
  }
  const p = pos.board.get(sq);
  if (p && p.color === pos.turn && !(G.selBoard === b && G.selected === sq)) { clearSel(); G.selBoard = b; G.selected = sq; G.targets = targetsFor(b, sq); }
  else clearSel();
  render();
}
function onPocket(b, role) {
  if (!myTurn(b)) return;
  G.boards[b].asked = null;
  if (G.selBoard === b && G.drop === role) { clearSel(); render(); return; }
  clearSel(); G.selBoard = b; G.drop = role;
  const pos = G.boards[b].pos;
  for (let sq = 0; sq < 64; sq++) if (pos.isLegal({ role, to: sq })) G.targets.set(sq, { role, to: sq });
  render();
}
const showConfirm = [];
const keys = []; // both boards for the keyboard and screen readers (board-keys.js)
const announce = b => { if (G.over) return b === 0 ? G.over.reason : ''; const B = G.boards[b], san = B.sans[B.sans.length - 1]; return san && B.pos.turn === humanColor(b) ? `${seat(b, opposite(B.pos.turn))} played ${spoken(san)}` : ''; };
function clearSel() { G.selected = null; G.drop = null; G.targets = new Map(); }
function askPromotion(color) {
  const from = keys.find(k => k.active()); // chosen with the keyboard: go to the window with it, and back afterwards
  return new Promise(done => {
    let resolve = done;
    const row = $('promo-row'); row.innerHTML = '';
    for (const r of ['queen', 'rook', 'bishop', 'knight']) {
      const b = document.createElement('button'); b.className = 'promo-btn'; b.style.backgroundImage = `url("${pieceImg(color, r)}")`; b.setAttribute('aria-label', r);
      b.onclick = () => { $('promo').hidden = true; resolve(r); }; row.appendChild(b);
    }
    $('promo-cancel').onclick = () => { $('promo').hidden = true; resolve(null); };
    $('promo').hidden = false;
    resolve = promoKeys(from || { active: () => false }, $('promo'), done);
  });
}

// ---------------------------------------------------------------- settings
let settings = { theme: 'club', sound: true };
function loadSettings() {
  try { settings = Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}
  const T = THEME_PAIRS[settings.theme];
  if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
  try { const b = JSON.parse(localStorage.getItem('rook-replay-bughouse') || '{}'); for (const k of ['b-time', 'b-level', 'b-color', 'b-partner', 'b-pace']) if (b[k]) $(k).value = OLD_LEVELS[b[k]] && k === 'b-level' ? OLD_LEVELS[b[k]] : b[k]; } catch (e) {}
  if (!LEVELS[$('b-level').value]) $('b-level').value = 'e1200';
  if (!PACES[$('b-pace').value]) $('b-pace').value = 'match';
}
function saveSettings() { try { localStorage.setItem('rook-replay-bughouse', JSON.stringify({ 'b-time': $('b-time').value, 'b-level': $('b-level').value, 'b-color': $('b-color').value, 'b-partner': $('b-partner').value, 'b-pace': $('b-pace').value })); } catch (e) {} }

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
  const ask = askedOn(b), shown = ask ? boardWith(pos, ask.move) : pos.board;
  const checkSq = pos.isCheck() && !ask ? pos.board.kingOf(pos.turn) : undefined;
  const frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (ask && isAsked(ask.move, sq)) d.classList.add('chosen');
    if (B.last && (sq === B.last.from || sq === B.last.to)) d.classList.add('last');
    if (b === G.selBoard && sq === G.selected) d.classList.add('sel');
    if (sq === checkSq) d.classList.add('check');
    const p = shown.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (b === G.selBoard && G.targets.has(sq)) d.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    if (humanColor(b)) d.onclick = () => onSquare(b, sq);
    frag.appendChild(d);
  }
  keys[b].draw(frag, flipped, sq => squareName(sq, shown.get(sq)) + (b !== G.selBoard ? '' : sq === G.selected ? ' · picked up' : G.targets.has(sq) ? ' · can move here' : ''));
  keys[b].say(announce(b), B.sans.length);
  const top = flipped ? 'white' : 'black', bot = opposite(top);
  for (const [where, color] of [['top', top], ['bot', bot]]) {
    const id = `${b === 0 ? 'a' : 'b'}-${where}`;
    const pk = pos.pockets[color];
    const mine = color === humanColor(b);
    let h = `<span class="who ${teamOf(b, color)}">${seat(b, color)}</span>`;
    for (const r of ROLES) if (pk[r]) h += `<button class="pk${mine && G.drop === r ? ' on' : ''}" data-role="${r}" data-b="${b}" ${mine && myTurn(b) ? '' : 'disabled'} style="background-image:url('${pieceImg(color, r)}')" aria-label="${r}">${pk[r] > 1 ? `<i>${pk[r]}</i>` : ''}</button>`;
    const held = $(id).contains(document.activeElement) && document.activeElement.dataset.role;
    $(id).innerHTML = h;
    if (held) { const again = $(id).querySelector(`[data-role="${held}"]:not([disabled])`); if (again) again.focus(); } // stay on it when a bot moves
    const ck = $(id + '-clock');
    ck.hidden = !G.base;
    ck.textContent = fmt(timeLeft(b, color));
    ck.classList.toggle('run', !G.over && B.started && pos.turn === color);
    ck.classList.toggle('low', G.base && timeLeft(b, color) < 10000);
  }
  for (const btn of document.querySelectorAll(`#${b === 0 ? 'a' : 'b'}-bot .pk:not([disabled]), #${b === 0 ? 'a' : 'b'}-top .pk:not([disabled])`)) btn.onclick = e => { onPocket(b, btn.dataset.role); if (!e.detail) keys[b].focus(); }; // pressed with the keyboard: on to the board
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
  for (const b of [0, 1]) { const ask = !R && G ? askedOn(b) : null; showConfirm[b](confirmOn() && !R && !!G && !G.over && !!humanColor(b), ask, ask && makeSan(G.boards[b].pos, ask.move)); }
  if (R) { renderReview(); return; }
  renderReviewPanel();
  if (!G) return;
  drawBoard(0); drawBoard(1);
  $('b-review').hidden = !G.over || !G.timeline.length;
  let st;
  if (G.shown && cannot) st = cannot;
  else if (G.shown) st = 'Opening your game…';
  else if (engine.failed) st = window.crossOriginIsolated === false ? 'Bughouse can’t start in this browser window. A browser add-on may be blocking it: try a private window, or switch your add-ons off for this site.' : 'Could not load the engine. Please refresh the page.';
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

// ---------------------------------------------------------------- review (both boards, all four seats)
let R = null;
const REVIEW_MS = 300;
const cloneCz = pos => setupPosition('crazyhouse', pos.toSetup()).unwrap();
// data: { timeline: [[board, uci]], you, partnerHuman, result }
async function startReview(data) {
  const you = data.you === 'black' ? 'black' : 'white';
  const pos = [startPos(), startPos()];
  const states = [[makeFen(pos[0].toSetup()), makeFen(pos[1].toSetup())]];
  const events = [];
  for (const [b, uci] of data.timeline) {
    const P = pos[b], O = pos[1 - b];
    let m = parseUci(uci);
    if (!m) break;
    if (m.from !== undefined) m = normalizeMove(P, m);
    if (!P.isLegal(m)) break;
    const mover = P.turn;
    const before = makeFen(P.toSetup());
    const pk = {}; for (const r of ROLES) pk[r] = P.pockets[mover][r];
    const san = makeSan(P, m);
    P.play(m);
    for (const r of ROLES) {
      const gained = P.pockets[mover][r] - pk[r] + (m.role === r ? 1 : 0);
      if (gained > 0) { P.pockets[mover][r] -= gained; O.pockets[opposite(mover)][r] += gained; }
    }
    const n = events.filter(e => e.b === b).length;
    events.push({ b, uci: makeUci(m), move: m, san: san.startsWith('@') ? 'P' + san : san, color: mover, num: Math.floor(n / 2) + 1, before, after: makeFen(P.toSetup()) });
    states.push([makeFen(pos[0].toSetup()), makeFen(pos[1].toSetup())]);
  }
  R = { you, partnerHuman: !!data.partnerHuman, result: data.result || null, events, states, idx: events.length, cache: new Map(), done: false, progress: 0, gen: Math.random() };
  if (G) { G.selected = null; G.drop = null; G.targets = new Map(); }
  render();
  if (!engine.ready) { try { await engine.readyPromise; } catch (e) {} }
  if (!engine.ready) { render(); return; }
  const myGen = R.gen;
  // Every position that appears (including ones changed only by a pocket refill from the other board).
  const fens = [...new Set(events.flatMap(e => [e.before, e.after]).concat(states.flat()))];
  for (let i = 0; i < fens.length; i++) {
    if (!R || R.gen !== myGen) return;
    const fen = fens[i];
    const P = setupPosition('crazyhouse', parseFen(fen).unwrap()).unwrap();
    let item;
    if (P.isCheckmate()) item = { w: 0, end: opposite(P.turn) };
    else if (P.isStalemate()) item = { w: 50, end: 'draw' };
    else {
      const res = await engine.search(fen, 20, REVIEW_MS, 2);
      if (!R || R.gen !== myGen) return;
      const l1 = res.lines[0], l2 = res.lines[1];
      let bm = parseUci((l1 && l1.pv[0]) || res.best || '');
      if (bm && bm.from !== undefined) bm = normalizeMove(P, bm);
      item = { sc: l1 && l1.score, w: l1 && l1.score ? winPct(l1.score) : 50, w2: l2 && l2.score ? winPct(l2.score) : null,
        best: bm && P.isLegal(bm) ? makeUci(bm) : null, bestSan: bm && P.isLegal(bm) ? makeSan(P, bm) : null };
    }
    R.cache.set(fen, item);
    R.progress = (i + 1) / fens.length;
    renderReviewPanel();
    renderBars();
  }
  for (const e of events) {
    const a = R.cache.get(e.before), c = R.cache.get(e.after);
    const { cls, loss } = classify({ book: false, isBest: a.best === e.uci, wBest: a.w, wAfter: 100 - c.w, wSecond: a.w2, sacrifice: false, allowBrilliant: false });
    e.cls = cls; e.acc = moveAccuracy(loss); e.best = a.best; e.bestSan = a.best && a.best !== e.uci ? a.bestSan : null;
  }
  R.done = true;
  render();
  if (reviewGameId) fetch('/api/reviewed', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: reviewGameId }) }).catch(() => {});
}
function seatR(b, color) {
  if (b === 0) return color === R.you ? 'You' : 'Opponent A';
  return color === opposite(R.you) ? (R.partnerHuman ? 'You (partner seat)' : 'Partner') : 'Opponent B';
}
const SEATS = r => [[0, r.you, 'You'], [1, opposite(r.you), r.partnerHuman ? 'You (B)' : 'Partner'], [0, opposite(r.you), 'Opp. A'], [1, r.you, 'Opp. B']];
function drawStatic(b, pos, last, best) {
  const flipped = b === 0 ? R.you === 'black' : opposite(R.you) === 'black';
  const el = $(b === 0 ? 'board-a' : 'board-b');
  el.classList.remove('live');
  const checkSq = pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  const frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = makeSquare(sq);
    if (last && (sq === last.from || sq === last.to)) d.classList.add('last');
    if (best && (sq === best.from || sq === best.to)) d.classList.add('best');
    if (sq === checkSq) d.classList.add('check');
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys[b].draw(frag, flipped, sq => squareName(sq, pos.board.get(sq)));
  const top = flipped ? 'white' : 'black';
  for (const [where, color] of [['top', top], ['bot', opposite(top)]]) {
    const id = `${b === 0 ? 'a' : 'b'}-${where}`;
    let h = `<span class="who ${(b === 0) === (color === R.you) ? 'us' : 'them'}">${seatR(b, color)}</span>`;
    for (const r of ROLES) if (pos.pockets[color][r]) h += `<button class="pk" disabled style="background-image:url('${pieceImg(color, r)}')">${pos.pockets[color][r] > 1 ? `<i>${pos.pockets[color][r]}</i>` : ''}</button>`;
    $(id).innerHTML = h;
    $(id + '-clock').hidden = true;
  }
}
// One evaluation bar per board while reviewing.
function renderBars() {
  for (let b = 0; b < 2; b++) {
    const bar = $(b === 0 ? 'a-evbar' : 'b-evbar');
    bar.hidden = !R;
    if (!R) continue;
    const fen = R.states[R.idx][b];
    const r = R.cache.get(fen);
    const turn = fen.split(' ')[1] === 'w' ? 'white' : 'black';
    const flipped = b === 0 ? R.you === 'black' : opposite(R.you) === 'black';
    bar.classList.toggle('flip', flipped);
    bar.classList.toggle('pending', !r);
    let white = 50, label = '…';
    if (r) {
      white = turn === 'white' ? r.w : 100 - r.w;
      if (r.end) label = r.end === 'white' ? '1-0' : r.end === 'black' ? '0-1' : '½';
      else if (r.sc) { const v = r.sc.value * (turn === 'white' ? 1 : -1); label = r.sc.type === 'mate' ? 'M' + Math.abs(v) : (Math.abs(v) / 100).toFixed(1); }
    }
    bar.querySelector('i').style.height = white + '%';
    bar.classList.toggle('blackfav', white < 50);
    bar.querySelector('span').textContent = label;
  }
}
function renderReview() {
  const st = R.states[R.idx];
  const cur = R.idx > 0 ? R.events[R.idx - 1] : null;
  for (let b = 0; b < 2; b++) {
    const pos = setupPosition('crazyhouse', parseFen(st[b]).unwrap()).unwrap();
    const lastOnB = [...R.events.slice(0, R.idx)].reverse().find(e => e.b === b);
    const best = cur && cur.b === b && R.done && cur.bestSan && !['best', 'great', 'brilliant'].includes(cur.cls) ? parseUci(cur.best) : null;
    drawStatic(b, pos, lastOnB ? lastOnB.move : null, best);
    $(b === 0 ? 'moves-a' : 'moves-b').textContent = '';
  }
  const res = R.result;
  $('b-status').textContent = 'Game review' + (res ? ` — ${res.winnerTeam === 'us' ? 'your team won' : res.winnerTeam === 'them' ? 'your team lost' : 'draw'}${res.reason ? ` (${res.reason})` : ''}` : '') + (R.done ? '' : ' — analysing…');
  $('b-status').classList.remove('over');
  $('b-title').textContent = R.partnerHuman ? 'Board B — you played your partner’s seat too' : 'Board B — your partner';
  renderReviewPanel();
  renderBars();
}
function renderReviewPanel() {
  $('rv').hidden = !R; $('play-ctrl').hidden = !!R; $('rv-nav').hidden = !R; $('b-goal').hidden = !!R;
  if (!R) return;
  $('rv-progress-wrap').hidden = R.done;
  $('rv-progress').style.width = Math.round(R.progress * 100) + '%';
  $('rv-progress-text').textContent = engine.ready ? `Analysing every move on both boards… ${Math.round(R.progress * 100)}%` : 'Loading Stockfish…';
  $('rv-summary').hidden = !R.done;
  // timeline list
  const html = R.events.map((e, i) => {
    const c = R.done && e.cls ? CLASSES[e.cls] : null;
    return `<a href="#" data-i="${i}" class="tl${i === R.idx - 1 ? ' at' : ''}"><b class="bd">${e.b === 0 ? 'A' : 'B'}</b>${e.num}${e.color === 'black' ? '…' : '.'} ${e.san}${c ? `<span class="badge" style="background:${c.color}">${c.sym}</span>` : ''}</a>`;
  }).join(' ');
  $('rv-list').innerHTML = html || '<span class="muted">No moves.</span>';
  for (const a of $('rv-list').querySelectorAll('a')) a.onclick = ev => { ev.preventDefault(); R.idx = +a.dataset.i + 1; render(); if (!ev.detail) $('rv-list').querySelector('a.at').focus(); };
  const at = $('rv-list').querySelector('a.at'); if (at) $('rv-list').scrollTop = at.offsetTop - $('rv-list').offsetTop - 30;
  $('rv-prev').disabled = $('rv-first').disabled = R.idx === 0;
  $('rv-next').disabled = $('rv-last').disabled = R.idx === R.events.length;
  if (!R.done) return;
  const seats = SEATS(R);
  const pick = (b, c) => R.events.filter(e => e.b === b && e.color === c);
  $('rv-acc').innerHTML = seats.map(([b, c, label]) => {
    const ev = pick(b, c);
    const acc = ev.length ? ev.reduce((x, e) => x + e.acc, 0) / ev.length : null;
    return `<div><b>${acc == null ? '–' : acc.toFixed(1) + '%'}</b><span>${label}</span></div>`;
  }).join('');
  $('rv-counts').innerHTML = `<tr><td></td>${seats.map(s => `<td class="n muted">${s[2]}</td>`).join('')}</tr>` + CLASS_ORDER.filter(k => !['brilliant', 'speculative', 'book', 'forced', 'miss'].includes(k)).map(k =>
    `<tr><td><span class="badge" style="background:${CLASSES[k].color}">${CLASSES[k].sym}</span> ${CLASSES[k].label}</td>${seats.map(([b, c]) => `<td class="n">${pick(b, c).filter(e => e.cls === k).length}</td>`).join('')}</tr>`).join('');
  const cur = R.idx > 0 ? R.events[R.idx - 1] : null;
  if (cur) {
    const c = CLASSES[cur.cls];
    let note = `<b>Board ${cur.b === 0 ? 'A' : 'B'} · ${cur.num}${cur.color === 'black' ? '…' : '.'} ${cur.san}</b> <span class="badge" style="background:${c.color}">${c.sym}</span> ${seatR(cur.b, cur.color)}: <b>${c.label}</b>`;
    if (cur.bestSan && !['best', 'great'].includes(cur.cls)) note += ` · Best was <b>${cur.bestSan}</b> (marked on the board)`;
    $('rv-note').innerHTML = note;
  } else $('rv-note').textContent = 'Start. Use ▶ or tap a move to step through both boards in the order they were played.';
}
function exitReview() {
  if (!R) return;
  R.gen = null; R = null;
  renderBars();
  if (location.search.includes('review=')) history.replaceState(null, '', '/bughouse');
  if (G && G.shown) { if (bringBack()) keeping = true; else newGame(); } // it was only there under the review
  render();
}
let cannot = ''; // why the saved game can't be shown
let reviewGameId = null; // the saved game being reviewed (to tick it as reviewed)
async function openSaved(id) {
  reviewGameId = id;
  try {
    const r = await fetch('/api/games/' + encodeURIComponent(id), { credentials: 'same-origin' });
    const g = r.ok ? (await r.json()).game : null;
    const extra = g && g.extra ? JSON.parse(g.extra) : null;
    if (!extra || !Array.isArray(extra.timeline)) { cannot = 'This Bughouse game was saved before reviews were available, so it can’t be reviewed.'; render(); return; }
    startReview(extra);
  } catch (e) { cannot = 'Could not open that game.'; render(); }
}

// ---------------------------------------------------------------- boot
function boot() {
  $('b-time').innerHTML = Object.entries(TIMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('b-time').value = '3';
  $('b-level').innerHTML = Object.entries(LEVELS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  $('b-level').value = 'e1200';
  $('b-pace').innerHTML = Object.entries(PACES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  $('b-pace').value = 'match';
  $('b-pace').onchange = () => { if (G) G.pace = $('b-pace').value; saveSettings(); };
  loadSettings();
  for (const b of [0, 1]) {
    const el = $(b === 0 ? 'board-a' : 'board-b');
    keys[b] = boardKeys(el, sq => { if (!R) onSquare(b, sq); });
    showConfirm[b] = confirmBar($(b === 0 ? 'a-bot' : 'b-bot').parentElement, keys[b], () => confirmYes(b), () => confirmNo(b));
    el.querySelector('.bk').setAttribute('aria-label', b === 0 ? 'Board A' : 'Board B');
  }
  confirmSwitch($('confirm-moves'), () => { if (!confirmOn() && G) for (const B of G.boards) B.asked = null; render(); });
  $('b-new').onclick = () => { exitReview(); newGame(); if ($('board-a').getBoundingClientRect().bottom > innerHeight) $('a-top').scrollIntoView({ block: 'start' }); };
  $('b-review').onclick = () => { if (G && G.over) startReview({ timeline: G.timeline, you: G.you, partnerHuman: G.partnerHuman, result: G.over }); };
  $('rv-first').onclick = () => { R.idx = 0; render(); };
  $('rv-prev').onclick = () => { R.idx = Math.max(0, R.idx - 1); render(); };
  $('rv-next').onclick = () => { R.idx = Math.min(R.events.length, R.idx + 1); render(); };
  $('rv-last').onclick = () => { R.idx = R.events.length; render(); };
  $('rv-exit').onclick = exitReview;
  document.addEventListener('keydown', e => {
    if (!R || /input|select|textarea/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') $('rv-prev').click();
    if (e.key === 'ArrowRight') $('rv-next').click();
  });
  $('b-resign').onclick = () => { if (G && !G.over && confirm('Resign for your team?')) finish('them', 'You resigned'); };
  sendUnsaved();
  const rid = new URLSearchParams(location.search).get('review');
  if (rid) newGame(false); else if (!bringBack()) newGame();
  addEventListener('pagehide', () => { if (keeping) keepGame(); }); // with the clocks as they are now
  if (rid) { G.over = { winnerTeam: null, reason: '' }; G.saved = true; G.shown = true; }
  engine.readyPromise = engine.start();
  engine.readyPromise.then(() => { render(); schedule(); }).catch(() => { engine.failed = true; render(); });
  if (rid) openSaved(rid);
  setInterval(() => { wokeUp(); if (G && !G.over && !R) { checkEnd(); updateClocks(); schedule(); } }, 150);
  window.__bug = { get R() { return R; }, startReview, get G() { return G; }, play, engine, newGame, onPocket, onSquare, render, myTurn,
    setFen(b, fen) { G.boards[b].pos = setupPosition('crazyhouse', parseFen(fen).unwrap()).unwrap(); G.boards[b].last = null; render(); } };
}
document.addEventListener('DOMContentLoaded', boot);
