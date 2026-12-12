// Chess960 vs Stockfish — browser port of chess_service.py
import { Chess } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseSquare, makeSquare, parseUci, makeUci, opposite, squareFile, squareRank } from 'chessops/util';
import PIECES from './pieces.json';

// ---------------------------------------------------------------- presets
// Same presets as DIFFICULTY_PRESETS in chess_service.py (Stockfish 19 supports UCI_Elo).
const DIFFICULTY = {
  beginner:     { label: 'Beginner (~900)',      elo: 900,  limit: false, skill: 0,  depth: 2,    ms: 80 },
  casual:       { label: 'Casual (~1320)',       elo: 1320, limit: true,  skill: 5,  depth: null, ms: 250 },
  intermediate: { label: 'Intermediate (~1600)', elo: 1600, limit: true,  skill: 10, depth: null, ms: 400 },
  club:         { label: 'Club (~1900)',         elo: 1900, limit: true,  skill: 14, depth: null, ms: 550 },
  master:       { label: 'Master (~2300)',       elo: 2300, limit: true,  skill: 17, depth: null, ms: 700 },
  grandmaster:  { label: 'Grandmaster (~2700)',  elo: 2700, limit: true,  skill: 19, depth: null, ms: 900 },
  max:          { label: 'Stockfish Max',        elo: 3190, limit: false, skill: 20, depth: null, ms: 1100 },
};
const ENGINE_URL = '/engine/stockfish-19-lite-single.js';
const VARIETY = {
  strict:   { label: 'Best Only (Strict)',   multipv: 1, maxCpDrop: 0,   temperature: 1 },
  balanced: { label: 'Balanced Variety',     multipv: 3, maxCpDrop: 40,  temperature: 25 },
  creative: { label: 'Creative Lines',       multipv: 4, maxCpDrop: 95,  temperature: 55 },
  wild:     { label: 'Wild / Unpredictable', multipv: 5, maxCpDrop: 180, temperature: 100 },
};
const VALUES = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
const LETTER = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };
const STORE_KEY = 'chess960-vs-stockfish-v1';

// ---------------------------------------------------------------- Chess960 start positions
// Scharnagl numbering (same as python-chess Board.from_chess960_pos; 518 = standard chess).
const KNIGHTS = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];
export function chess960BackRank(id) {
  const rank = Array(8).fill(null);
  let n = id;
  rank[(n % 4) * 2 + 1] = 'b'; n = Math.floor(n / 4);
  rank[(n % 4) * 2] = 'b'; n = Math.floor(n / 4);
  const free = () => rank.map((p, i) => (p ? -1 : i)).filter(i => i >= 0);
  rank[free()[n % 6]] = 'q'; n = Math.floor(n / 6);
  const [a, b] = KNIGHTS[n];
  const f = free();
  rank[f[a]] = 'n'; rank[f[b]] = 'n';
  const rest = free();
  rank[rest[0]] = 'r'; rank[rest[1]] = 'k'; rank[rest[2]] = 'r';
  return rank.join('');
}
export function chess960Fen(id) {
  const r = chess960BackRank(id);
  return `${r}/pppppppp/8/8/8/8/PPPPPPPP/${r.toUpperCase()} w KQkq - 0 1`;
}

// ---------------------------------------------------------------- game model
function positionFromFen(fen) {
  return Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
}
function repetitionKey(pos) {
  return makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
}
function isCastle(pos, move) {
  const p = pos.board.get(move.from);
  const t = pos.board.get(move.to);
  return p && p.role === 'king' && t && t.role === 'rook' && t.color === p.color;
}

// Replays the game and returns everything the UI needs.
function replay(startFen, ucis) {
  let pos = positionFromFen(startFen);
  const history = [];
  const reps = new Map();
  const bump = p => { const k = repetitionKey(p); reps.set(k, (reps.get(k) || 0) + 1); return reps.get(k); };
  bump(pos);
  let lastRep = 1;
  for (const uci of ucis) {
    const move = parseUci(uci);
    if (!move || !pos.isLegal(move)) break;
    const color = pos.turn;
    const moveNumber = pos.fullmoves;
    const san = makeSan(pos, move);
    pos = pos.clone();
    pos.play(move);
    lastRep = bump(pos);
    history.push({ uci, san, color, moveNumber, from: move.from, to: move.to });
  }
  return { pos, history, lastRep };
}

function outcomeOf(pos, lastRep) {
  if (pos.isCheckmate()) return { winner: opposite(pos.turn), termination: 'Checkmate' };
  if (pos.isStalemate()) return { winner: null, termination: 'Stalemate' };
  if (pos.isInsufficientMaterial()) return { winner: null, termination: 'Insufficient material' };
  if (pos.halfmoves >= 100) return { winner: null, termination: 'Fifty-move rule' };
  if (lastRep >= 3) return { winner: null, termination: 'Threefold repetition' };
  return null;
}
const resultString = o => (!o ? '*' : o.winner === 'white' ? '1-0' : o.winner === 'black' ? '0-1' : '1/2-1/2');

function materialInfo(pos) {
  const start = { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 };
  const count = { white: {}, black: {} };
  let diff = 0;
  for (const sq of pos.board.occupied) {
    const p = pos.board.get(sq);
    count[p.color][p.role] = (count[p.color][p.role] || 0) + 1;
    diff += (p.color === 'white' ? 1 : -1) * VALUES[p.role];
  }
  // pieces captured BY white = black pieces missing, and vice versa
  const missing = color => {
    const out = [];
    for (const role of ['queen', 'rook', 'bishop', 'knight', 'pawn']) {
      const n = Math.max(0, start[role] - (count[color][role] || 0));
      for (let i = 0; i < n; i++) out.push(role);
    }
    return out;
  };
  return { byWhite: missing('black'), byBlack: missing('white'), diff };
}

function describeEval(ev) {
  if (!ev) return 'Balanced';
  if (ev.type === 'mate') {
    if (ev.value > 0) return `White mates in ${ev.value}`;
    if (ev.value < 0) return `Black mates in ${Math.abs(ev.value)}`;
    return 'Game over';
  }
  const cp = ev.value, a = Math.abs(cp), side = cp > 0 ? 'White' : 'Black';
  if (a < 25) return 'Equal';
  if (a < 75) return `Slight ${side} edge`;
  if (a < 175) return `${side} is better`;
  if (a < 350) return `Clear ${side} advantage`;
  return `Winning for ${side}`;
}
function formatEval(ev) {
  if (!ev) return '0.00';
  if (ev.type === 'mate') return ev.value === 0 ? '#' : (ev.value > 0 ? '#' : '#-') + Math.abs(ev.value);
  const v = ev.value / 100;
  return (v > 0 ? '+' : '') + v.toFixed(2);
}

function sanLine(pos, ucis, max = 6) {
  let p = pos.clone();
  const out = [];
  for (const u of ucis.slice(0, max)) {
    const m = parseUci(u);
    if (!m || !p.isLegal(m)) break;
    out.push(makeSan(p, m));
    p.play(m);
  }
  return out;
}

// ---------------------------------------------------------------- engine (Stockfish in a Web Worker)
class Engine {
  constructor(url) {
    this.worker = new Worker(url);
    this.name = 'Stockfish';
    this.listener = null;
    this.worker.onmessage = e => { const line = String(e.data); if (this.listener) this.listener(line); };
    this.chain = Promise.resolve();
    this.gen = 0;
    this.busy = false;
  }
  send(cmd) { this.worker.postMessage(cmd); }
  waitFor(token) {
    return new Promise(res => { this.listener = line => { if (line.startsWith(token)) { this.listener = null; res(); } }; });
  }
  async init() {
    const prev = line => { if (line.startsWith('id name ')) this.name = line.slice(8).trim(); };
    const ok = new Promise(res => { this.listener = line => { prev(line); if (line.startsWith('uciok')) { this.listener = null; res(); } }; });
    this.send('uci'); await ok;
    this.send('setoption name UCI_Chess960 value true');
    const ready = this.waitFor('readyok'); this.send('isready'); await ready;
  }
  // Cancel whatever is running or queued; running search stops and its result is discarded.
  cancelAll() { this.gen++; if (this.busy) this.send('stop'); }
  // job: { fen, moves, skill, multipv, ms, depth }  -> { bestmove, lines: [{multipv, depth, score:{type,value} (side to move), pv:[uci]}] } or null if cancelled
  search(job) {
    const myGen = this.gen;
    const run = () => new Promise(resolve => {
      if (myGen !== this.gen) return resolve(null);
      this.busy = true;
      const lines = new Map();
      this.listener = line => {
        if (line.startsWith('info') && line.includes(' pv ') && !line.includes('bound')) {
          const t = line.split(' ');
          const get = k => { const i = t.indexOf(k); return i >= 0 ? t[i + 1] : undefined; };
          const mpv = parseInt(get('multipv') || '1', 10);
          const depth = parseInt(get('depth') || '0', 10);
          const si = t.indexOf('score');
          const score = si >= 0 ? { type: t[si + 1], value: parseInt(t[si + 2], 10) } : null;
          const pv = t.slice(t.indexOf('pv') + 1);
          lines.set(mpv, { multipv: mpv, depth, score, pv });
        } else if (line.startsWith('bestmove')) {
          this.listener = null;
          this.busy = false;
          const best = line.split(' ')[1];
          const sorted = [...lines.values()].sort((a, b) => a.multipv - b.multipv);
          resolve(myGen === this.gen ? { bestmove: best && best !== '(none)' ? best : null, lines: sorted } : null);
        }
      };
      if (job.limit) {
        this.send('setoption name UCI_LimitStrength value true');
        this.send('setoption name UCI_Elo value ' + job.elo);
      } else {
        this.send('setoption name UCI_LimitStrength value false');
        this.send('setoption name Skill Level value ' + job.skill);
      }
      this.send('setoption name MultiPV value ' + job.multipv);
      this.send('position fen ' + job.fen + (job.moves.length ? ' moves ' + job.moves.join(' ') : ''));
      this.send('go movetime ' + job.ms + (job.depth ? ' depth ' + job.depth : ''));
    });
    const p = this.chain.then(run);
    this.chain = p.catch(() => null);
    return p;
  }
}

// ---------------------------------------------------------------- app state
const $ = id => document.getElementById(id);
const state = {
  variant: 'standard', posId: 518, startFen: chess960Fen(518), moves: [], player: 'white',
  preset: 'intermediate', variety: 'balanced', showEval: true, flipped: false,
};
let derived = null;      // { pos, history, lastRep, outcome }
let selected = null;     // square number
let targets = new Map(); // target square -> move
let engine = null;
let engineReady = false;
let thinking = false;
let analysis = null;     // { forPly, eval, lines, best }
let hintMove = null;

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      variant: state.variant, posId: state.posId, startFen: state.startFen, moves: state.moves, player: state.player,
      preset: state.preset, variety: state.variety, showEval: state.showEval,
    }));
  } catch (e) { /* storage unavailable */ }
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (!s || typeof s.startFen !== 'string') return false;
    positionFromFen(s.startFen);
    Object.assign(state, {
      variant: s.variant === 'standard' ? 'standard' : (s.variant === 'chess960' ? 'chess960' : (s.posId === 518 ? 'standard' : 'chess960')),
      posId: s.posId, startFen: s.startFen, moves: Array.isArray(s.moves) ? s.moves : [],
      player: s.player === 'black' ? 'black' : 'white',
      preset: DIFFICULTY[s.preset] ? s.preset : 'intermediate',
      variety: VARIETY[s.variety] ? s.variety : 'balanced',
      showEval: s.showEval !== false,
    });
    state.flipped = state.player === 'black';
    return true;
  } catch (e) { return false; }
}

function recompute() {
  const r = replay(state.startFen, state.moves);
  state.moves = r.history.map(h => h.uci); // drop anything illegal
  derived = { ...r, outcome: outcomeOf(r.pos, r.lastRep) };
}

// ---------------------------------------------------------------- engine turns
async function maybeEngineMove() {
  const { pos, outcome } = derived;
  if (outcome || !engineReady || pos.turn === state.player || thinking) return;
  engine.cancelAll(); // stop any analysis
  thinking = true; render();
  const preset = DIFFICULTY[state.preset];
  const variety = VARIETY[state.variety];
  const plyAtStart = state.moves.length;
  const res = await engine.search({
    fen: state.startFen, moves: state.moves.slice(), skill: preset.skill, limit: preset.limit, elo: preset.elo,
    multipv: Math.max(1, variety.multipv), ms: preset.ms, depth: preset.depth,
  });
  thinking = false;
  if (!res || state.moves.length !== plyAtStart) { render(); return; }
  let uci = res.bestmove;
  if (variety.multipv > 1) {
    const scored = res.lines.slice(0, variety.multipv).filter(l => l.pv.length && l.score).map(l => {
      const v = l.score.value;
      const cp = l.score.type === 'mate' ? (v > 0 ? 10000 - v * 10 : -10000 - v * 10) : v;
      return { uci: l.pv[0], cp };
    });
    if (scored.length) {
      const bestCp = Math.max(...scored.map(s => s.cp));
      const eligible = scored.filter(s => bestCp - s.cp <= variety.maxCpDrop);
      if (eligible.length === 1) uci = eligible[0].uci;
      else {
        const temp = Math.max(1, variety.temperature);
        const w = eligible.map(s => Math.exp((s.cp - bestCp) / temp));
        let r = Math.random() * w.reduce((a, b) => a + b, 0);
        uci = eligible[eligible.length - 1].uci;
        for (let i = 0; i < eligible.length; i++) { r -= w[i]; if (r <= 0) { uci = eligible[i].uci; break; } }
      }
    }
  }
  const m = uci && parseUci(uci);
  if (m && derived.pos.isLegal(m)) applyMove(uci);
  else render();
}

async function runAnalysis() {
  const ply = state.moves.length;
  if (!engineReady || thinking) return;
  if (derived.outcome) { analysis = { forPly: ply, eval: gameOverEval(), lines: [], best: null }; render(); return; }
  if (!state.showEval && !hintMove) return;
  const pos = derived.pos;
  const res = await engine.search({ fen: state.startFen, moves: state.moves.slice(), skill: 20, limit: false, multipv: 3, ms: 700, depth: null });
  if (!res || state.moves.length !== ply) return;
  const sign = pos.turn === 'white' ? 1 : -1;
  const lines = res.lines.filter(l => l.score && l.pv.length).map((l, i) => {
    const ev = { type: l.score.type, value: l.score.value * sign };
    return { rank: i + 1, eval: ev, assessment: describeEval(ev), pv: sanLine(pos, l.pv), first: l.pv[0], depth: l.depth };
  });
  analysis = { forPly: ply, eval: lines[0] ? lines[0].eval : null, lines, best: lines[0] ? lines[0].first : res.bestmove };
  render();
}
function gameOverEval() {
  const o = derived.outcome;
  if (o && o.winner) return { type: 'mate', value: 0, winner: o.winner };
  return { type: 'cp', value: 0 };
}

// ---------------------------------------------------------------- moves
function applyMove(uci) {
  state.moves.push(uci);
  selected = null; targets = new Map(); hintMove = null;
  recompute(); save(); render();
  if (derived.outcome) { runAnalysis(); return; }
  if (derived.pos.turn !== state.player) maybeEngineMove().then(() => runAnalysis());
  else runAnalysis();
}

function computeTargets(sq) {
  const pos = derived.pos;
  const map = new Map();
  for (const to of pos.dests(sq)) {
    const move = { from: sq, to };
    map.set(to, move);
  }
  // Chess960 castling: chessops encodes it as king -> own rook. Also allow tapping the king's landing square.
  const piece = pos.board.get(sq);
  if (piece && piece.role === 'king') {
    for (const [to, move] of [...map]) {
      if (isCastle(pos, move)) {
        const rank = squareRank(sq);
        const landing = (squareFile(to) > squareFile(sq) ? 6 : 2) + rank * 8;
        if (!map.has(landing)) map.set(landing, move);
      }
    }
  }
  return map;
}

function onSquare(sq) {
  if (derived.outcome || thinking || derived.pos.turn !== state.player) { selected = null; targets = new Map(); render(); return; }
  const pos = derived.pos;
  const piece = pos.board.get(sq);
  if (selected !== null && targets.has(sq)) {
    const move = targets.get(sq);
    const mover = pos.board.get(move.from);
    if (mover.role === 'pawn' && (squareRank(move.to) === 7 || squareRank(move.to) === 0)) {
      askPromotion(mover.color).then(role => {
        if (!role) return;
        applyMove(makeUci({ ...move, promotion: role }));
      });
      return;
    }
    applyMove(makeUci(move));
    return;
  }
  if (piece && piece.color === pos.turn && selected !== sq) {
    selected = sq; targets = computeTargets(sq);
  } else { selected = null; targets = new Map(); }
  render();
}

function askPromotion(color) {
  return new Promise(resolve => {
    const box = $('promo');
    const row = $('promo-row');
    row.innerHTML = '';
    for (const role of ['queen', 'rook', 'bishop', 'knight']) {
      const b = document.createElement('button');
      b.className = 'promo-btn';
      b.style.backgroundImage = `url("${PIECES[(color === 'white' ? 'w' : 'b') + role]}")`;
      b.setAttribute('aria-label', role);
      b.onclick = () => { box.hidden = true; resolve(role); };
      row.appendChild(b);
    }
    $('promo-cancel').onclick = () => { box.hidden = true; resolve(null); };
    box.hidden = false;
  });
}

// ---------------------------------------------------------------- controls
function newGame() {
  const variant = $('variant').value === 'chess960' ? 'chess960' : 'standard';
  const raw = $('pos-id').value.trim();
  let id;
  if (variant === 'standard') id = 518;
  else if (raw === '') id = Math.floor(Math.random() * 960);
  else {
    id = parseInt(raw, 10);
    if (!(id >= 0 && id <= 959)) { flash('Position number must be between 0 and 959.'); return; }
  }
  let color = $('color').value;
  if (color === 'random') color = Math.random() < 0.5 ? 'white' : 'black';
  engine && engine.cancelAll();
  thinking = false;
  Object.assign(state, { variant, posId: id, startFen: chess960Fen(id), moves: [], player: color, flipped: color === 'black' });
  analysis = null; hintMove = null; selected = null; targets = new Map();
  $('pos-id').value = '';
  recompute(); save(); render();
  if (derived.pos.turn !== state.player) maybeEngineMove().then(() => runAnalysis());
  else runAnalysis();
}

function undo() {
  if (!state.moves.length) return;
  engine && engine.cancelAll();
  thinking = false;
  do { state.moves.pop(); recompute(); } while (state.moves.length && derived.pos.turn !== state.player);
  analysis = null; hintMove = null; selected = null; targets = new Map();
  save(); render();
  if (derived.pos.turn !== state.player) maybeEngineMove().then(() => runAnalysis());
  else runAnalysis();
}

async function hint() {
  if (derived.outcome || thinking || derived.pos.turn !== state.player) return;
  if (analysis && analysis.forPly === state.moves.length && analysis.best) { hintMove = analysis.best; render(); return; }
  hintMove = 'pending'; render();
  engine.cancelAll();
  await runAnalysis();
  if (analysis && analysis.forPly === state.moves.length) hintMove = analysis.best;
  render();
}

function pgnText() {
  const d = new Date();
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const sf = `Stockfish (${DIFFICULTY[state.preset].label})`;
  const res = resultString(derived.outcome);
  const headers = [
    ['Event', 'Casual Game vs Stockfish'], ['Site', '?'], ['Date', date], ['Round', '?'],
    ['White', state.player === 'white' ? 'You' : sf], ['Black', state.player === 'black' ? 'You' : sf],
    ['Result', res],
  ];
  if (state.variant === 'chess960') headers.push(['Variant', 'Chess960'], ['SetUp', '1'], ['FEN', state.startFen]);
  let body = '';
  derived.history.forEach((h, i) => {
    if (h.color === 'white') body += `${h.moveNumber}. `;
    else if (i === 0) body += `${h.moveNumber}... `;
    body += h.san + ' ';
  });
  return headers.map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + (body + res).trim() + '\n';
}

async function copyPgn() {
  const text = pgnText();
  try { await navigator.clipboard.writeText(text); flash('PGN copied.'); }
  catch (e) {
    const ta = $('pgn-box'); ta.hidden = false; ta.value = text; ta.select();
    flash('Select and copy the PGN below.');
  }
}

let flashTimer = null;
function flash(msg) {
  const el = $('flash'); el.textContent = msg; el.hidden = false;
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { el.hidden = true; }, 2500);
}

// ---------------------------------------------------------------- rendering
function pieceUrl(p) { return PIECES[(p.color === 'white' ? 'w' : 'b') + p.role]; }

function render() {
  const { pos, history, outcome } = derived;
  const board = $('board');
  board.classList.toggle('flipped', state.flipped);
  const last = history.length ? history[history.length - 1] : null;
  const checkSq = pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined;
  const hm = hintMove && hintMove !== 'pending' ? parseUci(hintMove) : null;
  const frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) {
    for (let vf = 0; vf < 8; vf++) {
      const rank = state.flipped ? vr : 7 - vr;
      const file = state.flipped ? 7 - vf : vf;
      const sq = rank * 8 + file;
      const el = document.createElement('div');
      el.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
      el.dataset.sq = makeSquare(sq);
      if (last && (sq === last.from || sq === last.to)) el.classList.add('last');
      if (sq === selected) el.classList.add('sel');
      if (sq === checkSq) el.classList.add('check');
      if (hm && (sq === hm.from || sq === hm.to)) el.classList.add('hint');
      const p = pos.board.get(sq);
      if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceUrl(p)}")`; el.appendChild(pc); }
      if (targets.has(sq)) el.classList.add(p && p.color !== pos.turn ? 'cap' : 'dot');
      if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; el.appendChild(s); }
      if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; el.appendChild(s); }
      el.addEventListener('click', () => onSquare(sq));
      frag.appendChild(el);
    }
  }
  board.replaceChildren(frag);

  // status line
  let status;
  if (!engineReady) status = 'Loading Stockfish…';
  else if (outcome) {
    const who = outcome.winner ? (outcome.winner === state.player ? 'You win' : 'Stockfish wins') : 'Draw';
    status = `${who} — ${outcome.termination} (${resultString(outcome)})`;
  } else if (thinking) status = 'Stockfish is thinking…';
  else status = (pos.turn === state.player ? 'Your move' : "Stockfish's move") + (pos.isCheck() ? ' — check!' : '');
  $('status').textContent = status;
  $('status').classList.toggle('over', !!outcome);
  $('pos-label').textContent = (state.variant === 'standard'
    ? 'Normal chess'
    : `Chess960 #${state.posId} · ${chess960BackRank(state.posId).toUpperCase()}`) + ` · You play ${state.player}`;

  // captured + material
  const mat = materialInfo(pos);
  const capRow = (roles, color) => roles.map(r => `<span class="cp" style="background-image:url('${PIECES[(color === 'white' ? 'w' : 'b') + r]}')"></span>`).join('');
  const topColor = state.flipped ? 'white' : 'black';
  const botColor = opposite(topColor);
  const capBy = c => (c === 'white' ? capRow(mat.byWhite, 'black') : capRow(mat.byBlack, 'white'));
  const adv = c => { const d = c === 'white' ? mat.diff : -mat.diff; return d > 0 ? `<b>+${d}</b>` : ''; };
  const name = c => (c === state.player ? 'You' : 'Stockfish');
  $('cap-top').innerHTML = `<span class="who">${name(topColor)}</span>${capBy(topColor)}${adv(topColor)}`;
  $('cap-bot').innerHTML = `<span class="who">${name(botColor)}</span>${capBy(botColor)}${adv(botColor)}`;

  // move list
  const ml = $('moves');
  let html = '';
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    if (h.color === 'white' || i === 0) html += `<span class="num">${h.moveNumber}.${h.color === 'black' ? '..' : ''}</span>`;
    html += `<span class="mv${i === history.length - 1 ? ' cur' : ''}">${h.san}</span>`;
  }
  ml.innerHTML = html || '<span class="muted">No moves yet.</span>';
  ml.scrollTop = ml.scrollHeight;

  // evaluation
  const evWrap = $('eval-wrap');
  evWrap.hidden = !state.showEval;
  if (state.showEval) {
    const a = analysis && analysis.forPly === state.moves.length ? analysis : null;
    let whiteShare = 50, txt = '…', desc = thinking ? 'Waiting for Stockfish…' : 'Analysing…';
    if (a && a.eval) {
      const ev = a.eval;
      if (ev.type === 'mate') {
        const winner = ev.winner || (ev.value > 0 ? 'white' : ev.value < 0 ? 'black' : null);
        whiteShare = winner === 'white' ? 100 : winner === 'black' ? 0 : 50;
        txt = ev.value === 0 ? (winner ? (winner === 'white' ? '1-0' : '0-1') : '½-½') : formatEval(ev);
        desc = ev.value === 0 ? (outcome ? outcome.termination : 'Game over') : describeEval(ev);
      } else {
        whiteShare = 50 + 50 * (2 / (1 + Math.exp(-0.004 * ev.value)) - 1);
        txt = formatEval(ev); desc = outcome ? outcome.termination : describeEval(ev);
      }
    }
    $('eval-fill').style.width = whiteShare.toFixed(1) + '%';
    $('eval-num').textContent = txt;
    $('eval-desc').textContent = desc;
    $('lines').innerHTML = a && a.lines.length
      ? a.lines.map(l => `<div class="line"><span class="ev">${formatEval(l.eval)}</span><span class="pv">${l.pv.join(' ')}</span></div>`).join('')
      : '';
  }

  $('hint').disabled = !!outcome || thinking || pos.turn !== state.player || !engineReady;
  $('hint').textContent = hintMove === 'pending' ? 'Thinking…' : 'Hint';
  $('undo').disabled = !state.moves.length;
}

// ---------------------------------------------------------------- account bar (only when served by the Rook_Replay server)
async function setupUserBar() {
  let me;
  try {
    const r = await fetch('/api/me', { credentials: 'same-origin' });
    if (!r.ok) return;
    me = (await r.json()).user;
  } catch (e) { return; }
  if (!me) return;
  $('ub-name').textContent = me.username;
  $('ub-admin').hidden = me.role !== 'admin';
  $('userbar').hidden = false;
  $('ub-logout').onclick = async () => {
    try { await fetch('/api/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', credentials: 'same-origin' }); } catch (e) {}
    location.href = '/login';
  };
  $('ub-pw').onclick = async () => {
    const current = prompt('Current password:'); if (!current) return;
    const next = prompt('New password (at least 8 characters):'); if (!next) return;
    const r = await fetch('/api/password', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ current, next }) });
    const d = await r.json().catch(() => ({}));
    flash(r.ok ? 'Password changed.' : (d.error || 'Could not change password.'));
  };
}

// ---------------------------------------------------------------- boot
function fillSelect(sel, obj, value) {
  sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  sel.value = value;
}

function boot() {
  load();
  recompute();
  fillSelect($('difficulty'), DIFFICULTY, state.preset);
  fillSelect($('variety'), VARIETY, state.variety);
  $('show-eval').checked = state.showEval;
  $('color').value = state.player;
  $('variant').value = state.variant;
  const syncVariant = () => { $('pos-row').hidden = $('variant').value !== 'chess960'; };
  $('variant').onchange = syncVariant; syncVariant();
  $('difficulty').onchange = e => { state.preset = e.target.value; save(); };
  $('variety').onchange = e => { state.variety = e.target.value; save(); };
  $('show-eval').onchange = e => { state.showEval = e.target.checked; save(); render(); if (state.showEval) runAnalysis(); };
  $('new-game').onclick = newGame;
  $('random-id').onclick = () => { $('pos-id').value = Math.floor(Math.random() * 960); };
  $('undo').onclick = undo;
  $('flip').onclick = () => { state.flipped = !state.flipped; render(); };
  $('hint').onclick = hint;
  $('pgn').onclick = copyPgn;
  render();
  setupUserBar();

  try {
    engine = new Engine(ENGINE_URL);
    engine.worker.onerror = () => { $('status').textContent = 'Could not load Stockfish. Please refresh the page.'; };
    engine.init().then(() => {
      engineReady = true; render();
      if (derived.pos.turn !== state.player) maybeEngineMove().then(() => runAnalysis());
      else runAnalysis();
    });
  } catch (e) {
    $('status').textContent = 'Could not start Stockfish in this browser.';
  }
  const setPosition = (fen, player) => {
    engine && engine.cancelAll(); thinking = false;
    Object.assign(state, { posId: state.posId, startFen: fen, moves: [], player, flipped: player === 'black' });
    state.variant = fen === chess960Fen(518) ? 'standard' : 'chess960';
    analysis = null; hintMove = null; selected = null; targets = new Map();
    recompute(); render();
    if (derived.pos.turn !== state.player) maybeEngineMove().then(() => runAnalysis()); else runAnalysis();
  };
  window.__chessApp = { state, get derived() { return derived; }, applyMove, setPosition, chess960BackRank, chess960Fen, pgnText,
    get thinking() { return thinking; }, get engineReady() { return engineReady; }, get engineName() { return engine && engine.name; }, get analysis() { return analysis; } };
}

document.addEventListener('DOMContentLoaded', boot);
