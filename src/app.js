// Rook_Replay — chess, Chess960 and variants vs Stockfish (browser port of chess_service.py)
import { normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { defaultPosition, setupPosition } from 'chessops/variant';
import { makeSquare, parseUci, makeUci, opposite, squareFile, squareRank } from 'chessops/util';
import PIECES from './pieces.json';

// ---------------------------------------------------------------- presets
// Same presets as DIFFICULTY_PRESETS in chess_service.py.
const DIFFICULTY = {
  beginner:     { label: 'Beginner (~900)',      elo: 900,  limit: false, skill: 0,  depth: 2,    ms: 80 },
  casual:       { label: 'Casual (~1320)',       elo: 1320, limit: true,  skill: 5,  depth: null, ms: 250 },
  intermediate: { label: 'Intermediate (~1600)', elo: 1600, limit: true,  skill: 10, depth: null, ms: 400 },
  club:         { label: 'Club (~1900)',         elo: 1900, limit: true,  skill: 14, depth: null, ms: 550 },
  master:       { label: 'Master (~2300)',       elo: 2300, limit: true,  skill: 17, depth: null, ms: 700 },
  grandmaster:  { label: 'Grandmaster (~2700)',  elo: 2700, limit: true,  skill: 19, depth: null, ms: 900 },
  max:          { label: 'Stockfish Max',        elo: 3190, limit: false, skill: 20, depth: null, ms: 1100 },
};
const VARIETY = {
  strict:   { label: 'Best Only (Strict)',   multipv: 1, maxCpDrop: 0,   temperature: 1 },
  balanced: { label: 'Balanced Variety',     multipv: 3, maxCpDrop: 40,  temperature: 25 },
  creative: { label: 'Creative Lines',       multipv: 4, maxCpDrop: 95,  temperature: 55 },
  wild:     { label: 'Wild / Unpredictable', multipv: 5, maxCpDrop: 180, temperature: 100 },
};

// Normal chess and Chess960 use Stockfish 19; the other variants use Fairy-Stockfish.
const VARIANTS = {
  standard:      { label: 'Normal chess',     rules: 'chess',         engine: 'sf' },
  chess960:      { label: 'Chess960',         rules: 'chess',         engine: 'sf' },
  crazyhouse:    { label: 'Crazyhouse',       rules: 'crazyhouse',    engine: 'fairy', uci: 'crazyhouse',    pgn: 'Crazyhouse',
    goal: 'Pieces you capture go into your pocket. Tap one, then tap an empty square to drop it as your own.' },
  kingofthehill: { label: 'King of the Hill', rules: 'kingofthehill', engine: 'fairy', uci: 'kingofthehill', pgn: 'King of the Hill',
    goal: 'Win by checkmate or by getting your king onto one of the four centre squares (d4, e4, d5, e5).' },
  threecheck:    { label: 'Three-check',      rules: '3check',        engine: 'fairy', uci: '3check',        pgn: 'Three-check',
    goal: 'Win by checkmate or by giving check three times.' },
  atomic:        { label: 'Atomic',           rules: 'atomic',        engine: 'fairy', uci: 'atomic',        pgn: 'Atomic',
    goal: 'Every capture explodes: the capturing piece and all non-pawn pieces around it are removed. Blow up the enemy king to win.' },
  antichess:     { label: 'Antichess',        rules: 'antichess',     engine: 'fairy', uci: 'antichess',     pgn: 'Antichess',
    goal: 'Captures are compulsory and the king is an ordinary piece. Lose all your pieces, or have no moves, to win.' },
  horde:         { label: 'Horde',            rules: 'horde',         engine: 'fairy', uci: 'horde',         pgn: 'Horde',
    goal: 'White has 36 pawns and no king. Black wins by capturing every white piece; White wins by checkmate.' },
  racingkings:   { label: 'Racing Kings',     rules: 'racingkings',   engine: 'fairy', uci: 'racingkings',   pgn: 'Racing Kings',
    goal: 'Race your king to the 8th rank. Checks are not allowed. If Black reaches it right after White, it is a draw.' },
};
const ENGINES = {
  sf:    { kind: 'worker', url: '/engine/stockfish-19-lite-single.js', chess960: true },
  fairy: { kind: 'emscripten', script: '/engine/fairy/stockfish.js', dir: '/engine/fairy/', chess960: false },
};
const VARIANT_END = {
  kingofthehill: 'King reached the centre', '3check': 'Third check', atomic: 'King exploded',
  antichess: 'No pieces or moves left', horde: 'All of White’s pieces captured', racingkings: 'King reached the 8th rank',
};
const VALUES = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
const ROLE_ORDER = ['queen', 'rook', 'bishop', 'knight', 'pawn', 'king'];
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
const variantStartFen = v => makeFen(defaultPosition(VARIANTS[v].rules).toSetup());

// ---------------------------------------------------------------- game model
const rulesOf = () => VARIANTS[state.variant].rules;
function positionFromFen(fen, rules) {
  return setupPosition(rules, parseFen(fen).unwrap()).unwrap();
}
function repetitionKey(pos) {
  return makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
}
function isCastle(pos, move) {
  if (move.from === undefined) return false;
  const p = pos.board.get(move.from);
  const t = pos.board.get(move.to);
  return !!(p && p.role === 'king' && t && t.role === 'rook' && t.color === p.color);
}
// Castling written as "king to g/c file" (what engines expect when UCI_Chess960 is off).
function standardUci(pos, move) {
  if (!isCastle(pos, move)) return makeUci(move);
  const rank = squareRank(move.from);
  const kingTo = (squareFile(move.to) > squareFile(move.from) ? 6 : 2) + rank * 8;
  return makeSquare(move.from) + makeSquare(kingTo);
}
// Engine move (either castling style) -> legal chessops move, or null.
function engineMove(pos, uci) {
  const m = uci && parseUci(uci);
  if (!m) return null;
  const n = normalizeMove(pos, m);
  return pos.isLegal(n) ? n : null;
}

// Replays the game and returns everything the UI needs.
function replay(startFen, ucis, rules) {
  let pos = positionFromFen(startFen, rules);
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
    let san = makeSan(pos, move);
    if (san.startsWith('@')) san = 'P' + san; // pawn drops read better as P@e4
    const std = standardUci(pos, move);
    pos = pos.clone();
    pos.play(move);
    lastRep = bump(pos);
    history.push({ uci, std, san, color, moveNumber, from: move.from, to: move.to });
  }
  return { pos, history, lastRep };
}

function outcomeOf(pos, lastRep, rules) {
  const o = pos.outcome();
  if (o) {
    let termination;
    if (pos.isVariantEnd()) termination = VARIANT_END[rules] || 'Variant win';
    else if (pos.isCheckmate()) termination = 'Checkmate';
    else if (pos.isStalemate()) termination = rules === 'antichess' ? 'No moves left' : 'Stalemate';
    else if (pos.isInsufficientMaterial()) termination = 'Insufficient material';
    else termination = rules === 'antichess' ? 'No moves left' : 'Game over';
    return { winner: o.winner || null, termination };
  }
  if (pos.halfmoves >= 100) return { winner: null, termination: 'Fifty-move rule' };
  if (lastRep >= 3) return { winner: null, termination: 'Threefold repetition' };
  return null;
}
const resultString = o => (!o ? '*' : o.winner === 'white' ? '1-0' : o.winner === 'black' ? '0-1' : '1/2-1/2');

function countPieces(pos) {
  const count = { white: {}, black: {} };
  for (const sq of pos.board.occupied) {
    const p = pos.board.get(sq);
    count[p.color][p.role] = (count[p.color][p.role] || 0) + 1;
  }
  return count;
}
function materialInfo(pos, startCount) {
  const count = countPieces(pos);
  let diff = 0;
  for (const c of ['white', 'black']) for (const r in count[c]) diff += (c === 'white' ? 1 : -1) * VALUES[r] * count[c][r];
  const missing = color => {
    const out = [];
    for (const role of ROLE_ORDER) {
      const n = Math.max(0, (startCount[color][role] || 0) - (count[color][role] || 0));
      for (let i = 0; i < n; i++) out.push(role);
    }
    return out;
  };
  return { byWhite: missing('black'), byBlack: missing('white'), diff };
}

function describeEval(ev) {
  if (!ev) return 'Balanced';
  if (ev.type === 'mate') {
    if (ev.value > 0) return `White wins in ${ev.value}`;
    if (ev.value < 0) return `Black wins in ${Math.abs(ev.value)}`;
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
  const p = pos.clone();
  const out = [];
  for (const u of ucis.slice(0, max)) {
    const m = engineMove(p, u);
    if (!m) break;
    out.push(makeSan(p, m));
    p.play(m);
  }
  return out;
}

// ---------------------------------------------------------------- engines (UCI over postMessage)
class Engine {
  constructor(cfg) {
    this.cfg = cfg;
    this.name = 'Stockfish';
    this.listener = null;
    this.chain = Promise.resolve();
    this.gen = 0;
    this.busy = false;
    this.variant = null;
    this.ready = false;
    this.failed = false;
  }
  onLine(line) { if (this.listener) this.listener(String(line)); }
  async start() {
    if (this.cfg.kind === 'worker') {
      this.worker = new Worker(this.cfg.url);
      this.worker.onmessage = e => this.onLine(e.data);
      this.worker.onerror = () => { this.failed = true; render(); };
      this.post = cmd => this.worker.postMessage(cmd);
    } else {
      if (typeof crossOriginIsolated !== 'undefined' && !crossOriginIsolated) throw new Error('not isolated');
      await new Promise((res, rej) => {
        if (window.Stockfish) return res();
        const s = document.createElement('script');
        s.src = this.cfg.script; s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
      });
      const dir = this.cfg.dir;
      this.mod = await window.Stockfish({ locateFile: f => dir + f });
      this.mod.addMessageListener(line => this.onLine(line));
      this.post = cmd => this.mod.postMessage(cmd);
    }
    const ok = new Promise(res => {
      this.listener = line => {
        if (line.startsWith('id name ')) this.name = line.slice(8).trim();
        if (line.startsWith('uciok')) { this.listener = null; res(); }
      };
    });
    this.post('uci'); await ok;
    this.post('setoption name UCI_Chess960 value ' + (this.cfg.chess960 ? 'true' : 'false'));
    await this.isReady();
    this.ready = true;
  }
  isReady() {
    const p = new Promise(res => { this.listener = line => { if (line.startsWith('readyok')) { this.listener = null; res(); } }; });
    this.post('isready');
    return p;
  }
  // Cancel whatever is running or queued; running search stops and its result is discarded.
  cancelAll() { this.gen++; if (this.busy) this.post('stop'); }
  // job: { variant, position, skill, limit, elo, multipv, ms, depth }
  // -> { bestmove, lines: [{ multipv, depth, score: {type, value} (side to move), pv: [uci] }] } or null if cancelled
  search(job) {
    const myGen = this.gen;
    const run = async () => {
      if (myGen !== this.gen) return null;
      if (job.variant && job.variant !== this.variant) {
        this.post('setoption name UCI_Variant value ' + job.variant);
        this.post('ucinewgame');
        await this.isReady();
        this.variant = job.variant;
      }
      if (myGen !== this.gen) return null;
      return new Promise(resolve => {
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
        this.post('setoption name Skill Level value ' + job.skill);
        if (job.limit) {
          this.post('setoption name UCI_LimitStrength value true');
          this.post('setoption name UCI_Elo value ' + job.elo);
        } else {
          this.post('setoption name UCI_LimitStrength value false');
        }
        this.post('setoption name MultiPV value ' + job.multipv);
        this.post('position ' + job.position);
        this.post('go movetime ' + job.ms + (job.depth ? ' depth ' + job.depth : ''));
      });
    };
    const p = this.chain.then(run);
    this.chain = p.catch(() => null);
    return p;
  }
}

const engines = {};
function currentEngineKey() { return VARIANTS[state.variant].engine; }
function currentEngine() { return engines[currentEngineKey()]; }
function engineIsReady() { const e = currentEngine(); return !!(e && e.ready); }
function ensureEngine() {
  const key = currentEngineKey();
  if (engines[key]) return;
  const e = new Engine(ENGINES[key]);
  engines[key] = e;
  render();
  e.start().then(() => {
    render();
    if (currentEngineKey() === key) kick();
  }).catch(() => { e.failed = true; render(); });
}
// What the engine needs to know about the current game.
function enginePosition() {
  const key = currentEngineKey();
  if (ENGINES[key].chess960) {
    return 'fen ' + state.startFen + (state.moves.length ? ' moves ' + state.moves.join(' ') : '');
  }
  const std = derived.history.map(h => h.std);
  const fromStart = state.startFen === variantStartFen(state.variant);
  return (fromStart ? 'startpos' : 'fen ' + state.startFen) + (std.length ? ' moves ' + std.join(' ') : '');
}
function stopEngines() { for (const k in engines) engines[k].cancelAll(); }

// ---------------------------------------------------------------- app state
const $ = id => document.getElementById(id);
const state = {
  variant: 'standard', posId: 518, startFen: chess960Fen(518), moves: [], player: 'white',
  preset: 'intermediate', variety: 'balanced', showEval: true, flipped: false,
};
let derived = null;      // { pos, history, lastRep, outcome, startCount }
let selected = null;     // square number
let selectedDrop = null; // crazyhouse pocket role
let targets = new Map(); // target square -> move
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
    const variant = VARIANTS[s.variant] ? s.variant : (s.posId === 518 ? 'standard' : 'chess960');
    positionFromFen(s.startFen, VARIANTS[variant].rules);
    Object.assign(state, {
      variant, posId: s.posId, startFen: s.startFen, moves: Array.isArray(s.moves) ? s.moves : [],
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
  const rules = rulesOf();
  const r = replay(state.startFen, state.moves, rules);
  state.moves = r.history.map(h => h.uci); // drop anything illegal
  derived = { ...r, outcome: outcomeOf(r.pos, r.lastRep, rules), startCount: countPieces(positionFromFen(state.startFen, rules)) };
}

function clearSelection() { selected = null; selectedDrop = null; targets = new Map(); }
// After any change of position: let the engine move if it's its turn, otherwise analyse.
function kick() {
  if (!derived.outcome && derived.pos.turn !== state.player) maybeEngineMove().then(() => runAnalysis());
  else runAnalysis();
}

// ---------------------------------------------------------------- engine turns
async function maybeEngineMove() {
  const { pos, outcome } = derived;
  const engine = currentEngine();
  if (outcome || !engineIsReady() || pos.turn === state.player || thinking) return;
  stopEngines(); // stop any analysis
  thinking = true; render();
  const preset = DIFFICULTY[state.preset];
  const variety = VARIETY[state.variety];
  const plyAtStart = state.moves.length;
  const variantAtStart = state.variant;
  const res = await engine.search({
    variant: VARIANTS[state.variant].uci, position: enginePosition(),
    skill: preset.skill, limit: preset.limit, elo: preset.elo,
    multipv: Math.max(1, variety.multipv), ms: preset.ms, depth: preset.depth,
  });
  thinking = false;
  if (!res || state.moves.length !== plyAtStart || state.variant !== variantAtStart) { render(); return; }
  let choice = res.bestmove;
  if (variety.multipv > 1) {
    const scored = res.lines.slice(0, variety.multipv).filter(l => l.pv.length && l.score).map(l => {
      const v = l.score.value;
      const cp = l.score.type === 'mate' ? (v > 0 ? 10000 - v * 10 : -10000 - v * 10) : v;
      return { uci: l.pv[0], cp };
    });
    if (scored.length) {
      const bestCp = Math.max(...scored.map(s => s.cp));
      const eligible = scored.filter(s => bestCp - s.cp <= variety.maxCpDrop);
      if (eligible.length === 1) choice = eligible[0].uci;
      else {
        const temp = Math.max(1, variety.temperature);
        const w = eligible.map(s => Math.exp((s.cp - bestCp) / temp));
        let r = Math.random() * w.reduce((a, b) => a + b, 0);
        choice = eligible[eligible.length - 1].uci;
        for (let i = 0; i < eligible.length; i++) { r -= w[i]; if (r <= 0) { choice = eligible[i].uci; break; } }
      }
    }
  }
  let m = engineMove(derived.pos, choice);
  if (!m && choice !== res.bestmove) m = engineMove(derived.pos, res.bestmove);
  if (m) applyMove(makeUci(m));
  else render();
}

async function runAnalysis() {
  const ply = state.moves.length;
  const engine = currentEngine();
  if (!engineIsReady() || thinking) return;
  if (derived.outcome) { analysis = { forPly: ply, eval: gameOverEval(), lines: [], best: null }; render(); return; }
  if (!state.showEval && !hintMove) return;
  const pos = derived.pos;
  const variantAtStart = state.variant;
  const res = await engine.search({
    variant: VARIANTS[state.variant].uci, position: enginePosition(),
    skill: 20, limit: false, multipv: 3, ms: 700, depth: null,
  });
  if (!res || state.moves.length !== ply || state.variant !== variantAtStart) return;
  const sign = pos.turn === 'white' ? 1 : -1;
  const lines = res.lines.filter(l => l.score && l.pv.length).map((l, i) => {
    const ev = { type: l.score.type, value: l.score.value * sign };
    const first = engineMove(pos, l.pv[0]);
    return { rank: i + 1, eval: ev, assessment: describeEval(ev), pv: sanLine(pos, l.pv), first: first ? makeUci(first) : null, depth: l.depth };
  }).filter(l => l.pv.length);
  const bm = engineMove(pos, res.bestmove);
  analysis = { forPly: ply, eval: lines[0] ? lines[0].eval : null, lines, best: lines[0] ? lines[0].first : (bm ? makeUci(bm) : null) };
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
  clearSelection(); hintMove = null;
  recompute(); save(); render();
  kick();
}

function computeTargets(sq) {
  const pos = derived.pos;
  const map = new Map();
  for (const to of pos.dests(sq)) map.set(to, { from: sq, to });
  // Castling is stored as king -> own rook. Also allow tapping the king's landing square.
  const piece = pos.board.get(sq);
  if (piece && piece.role === 'king') {
    for (const [to, move] of [...map]) {
      if (isCastle(pos, move)) {
        const landing = (squareFile(to) > squareFile(sq) ? 6 : 2) + squareRank(sq) * 8;
        if (!map.has(landing)) map.set(landing, move);
      }
    }
  }
  return map;
}
function computeDropTargets(role) {
  const pos = derived.pos;
  const map = new Map();
  for (let sq = 0; sq < 64; sq++) {
    const move = { role, to: sq };
    if (pos.isLegal(move)) map.set(sq, move);
  }
  return map;
}

function myTurn() { return !derived.outcome && !thinking && derived.pos.turn === state.player; }

function onSquare(sq) {
  if (!myTurn()) { clearSelection(); render(); return; }
  const pos = derived.pos;
  const piece = pos.board.get(sq);
  if ((selected !== null || selectedDrop) && targets.has(sq)) {
    const move = targets.get(sq);
    if (move.role) { applyMove(makeUci(move)); return; }
    const mover = pos.board.get(move.from);
    if (mover.role === 'pawn' && (squareRank(move.to) === 7 || squareRank(move.to) === 0)) {
      askPromotion(mover.color, rulesOf() === 'antichess').then(role => {
        if (!role) return;
        applyMove(makeUci({ ...move, promotion: role }));
      });
      return;
    }
    applyMove(makeUci(move));
    return;
  }
  if (piece && piece.color === pos.turn && selected !== sq) {
    clearSelection(); selected = sq; targets = computeTargets(sq);
  } else clearSelection();
  render();
}

function onPocket(role) {
  if (!myTurn()) return;
  if (selectedDrop === role) clearSelection();
  else { clearSelection(); selectedDrop = role; targets = computeDropTargets(role); }
  render();
}

function askPromotion(color, allowKing) {
  return new Promise(resolve => {
    const box = $('promo');
    const row = $('promo-row');
    row.innerHTML = '';
    const roles = ['queen', 'rook', 'bishop', 'knight'].concat(allowKing ? ['king'] : []);
    for (const role of roles) {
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
function startGame(variant, id, color) {
  stopEngines();
  thinking = false;
  const startFen = variant === 'standard' || variant === 'chess960' ? chess960Fen(id) : variantStartFen(variant);
  Object.assign(state, { variant, posId: id, startFen, moves: [], player: color, flipped: color === 'black' });
  analysis = null; hintMove = null; clearSelection();
  recompute(); save(); render();
  ensureEngine();
  kick();
}

function newGame() {
  const variant = VARIANTS[$('variant').value] ? $('variant').value : 'standard';
  const raw = $('pos-id').value.trim();
  let id = 518;
  if (variant === 'chess960') {
    if (raw === '') id = Math.floor(Math.random() * 960);
    else {
      id = parseInt(raw, 10);
      if (!(id >= 0 && id <= 959)) { flash('Position number must be between 0 and 959.'); return; }
    }
  }
  let color = $('color').value;
  if (color === 'random') color = Math.random() < 0.5 ? 'white' : 'black';
  $('pos-id').value = '';
  startGame(variant, id, color);
}

function undo() {
  if (!state.moves.length) return;
  stopEngines();
  thinking = false;
  do { state.moves.pop(); recompute(); } while (state.moves.length && derived.pos.turn !== state.player);
  analysis = null; hintMove = null; clearSelection();
  save(); render();
  kick();
}

async function hint() {
  if (!myTurn()) return;
  if (analysis && analysis.forPly === state.moves.length && analysis.best) { hintMove = analysis.best; render(); return; }
  hintMove = 'pending'; render();
  stopEngines();
  await runAnalysis();
  hintMove = analysis && analysis.forPly === state.moves.length ? analysis.best : null;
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
  else if (VARIANTS[state.variant].pgn) headers.push(['Variant', VARIANTS[state.variant].pgn]);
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
const pieceImg = (color, role) => PIECES[(color === 'white' ? 'w' : 'b') + role];

function render() {
  const { pos, history, outcome } = derived;
  const v = VARIANTS[state.variant];
  const engine = currentEngine();
  const board = $('board');
  board.classList.toggle('flipped', state.flipped);
  const last = history.length ? history[history.length - 1] : null;
  const kingSq = pos.board.kingOf(pos.turn);
  const checkSq = v.rules !== 'antichess' && pos.isCheck() ? kingSq : undefined;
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
      if (v.rules === 'kingofthehill' && (sq === 27 || sq === 28 || sq === 35 || sq === 36)) el.classList.add('hill');
      const p = pos.board.get(sq);
      if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; el.appendChild(pc); }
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
  if (outcome) {
    const who = outcome.winner ? (outcome.winner === state.player ? 'You win' : 'Stockfish wins') : 'Draw';
    status = `${who} — ${outcome.termination} (${resultString(outcome)})`;
  } else if (engine && engine.failed) status = 'Could not load the engine for ' + v.label + '. Please refresh the page.';
  else if (!engineIsReady()) status = v.engine === 'fairy' ? 'Loading the ' + v.label + ' engine…' : 'Loading Stockfish…';
  else if (thinking) status = 'Stockfish is thinking…';
  else status = (pos.turn === state.player ? 'Your move' : "Stockfish's move") + (checkSq !== undefined ? ' — check!' : '');
  $('status').textContent = status;
  $('status').classList.toggle('over', !!outcome);
  let label = state.variant === 'chess960' ? `Chess960 #${state.posId} · ${chess960BackRank(state.posId).toUpperCase()}` : v.label;
  if (v.rules === '3check' && pos.remainingChecks) {
    const rc = pos.remainingChecks;
    label += ` · Checks left: You ${rc[state.player]}, Stockfish ${rc[opposite(state.player)]}`;
  }
  $('pos-label').textContent = label + ` · You play ${state.player}`;
  const goal = $('goal');
  goal.hidden = !v.goal;
  goal.textContent = v.goal || '';

  // captured pieces / crazyhouse pockets
  const topColor = state.flipped ? 'white' : 'black';
  const botColor = opposite(topColor);
  const name = c => (c === state.player ? 'You' : 'Stockfish');
  if (pos.pockets) {
    const pocketHtml = c => {
      const side = pos.pockets[c];
      let h = '';
      for (const role of ['queen', 'rook', 'bishop', 'knight', 'pawn']) {
        const n = side[role];
        if (!n) continue;
        const mine = c === state.player && c === pos.turn;
        h += `<button class="pk${selectedDrop === role && mine ? ' on' : ''}" data-role="${role}" ${mine ? '' : 'disabled'} style="background-image:url('${pieceImg(c, role)}')" aria-label="${role}">${n > 1 ? `<i>${n}</i>` : ''}</button>`;
      }
      return `<span class="who">${name(c)}</span>` + (h || '<span class="muted">pocket empty</span>');
    };
    $('cap-top').innerHTML = pocketHtml(topColor);
    $('cap-bot').innerHTML = pocketHtml(botColor);
    for (const b of document.querySelectorAll('.pk:not([disabled])')) b.onclick = () => onPocket(b.dataset.role);
  } else {
    const mat = materialInfo(pos, derived.startCount);
    const capRow = (roles, color) => roles.map(r => `<span class="cp" style="background-image:url('${pieceImg(color, r)}')"></span>`).join('');
    const capBy = c => (c === 'white' ? capRow(mat.byWhite, 'black') : capRow(mat.byBlack, 'white'));
    const adv = c => { const d = c === 'white' ? mat.diff : -mat.diff; return d > 0 && v.rules !== 'antichess' ? `<b>+${d}</b>` : ''; };
    $('cap-top').innerHTML = `<span class="who">${name(topColor)}</span>${capBy(topColor)}${adv(topColor)}`;
    $('cap-bot').innerHTML = `<span class="who">${name(botColor)}</span>${capBy(botColor)}${adv(botColor)}`;
  }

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

  $('hint').disabled = !myTurn() || !engineIsReady();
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
  fillSelect($('variant'), VARIANTS, state.variant);
  $('show-eval').checked = state.showEval;
  $('color').value = state.player;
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
  ensureEngine();
  if (engineIsReady()) kick();

  // Test/automation hooks.
  const setPosition = (fen, player, variant) => {
    stopEngines(); thinking = false;
    const v = variant || (fen === chess960Fen(518) ? 'standard' : 'chess960');
    Object.assign(state, { variant: v, startFen: fen, moves: [], player, flipped: player === 'black' });
    analysis = null; hintMove = null; clearSelection();
    recompute(); render();
    ensureEngine();
    kick();
  };
  window.__chessApp = { state, get derived() { return derived; }, applyMove, setPosition, startGame, chess960BackRank, chess960Fen, pgnText,
    variantStartFen, get thinking() { return thinking; }, get engineReady() { return engineIsReady(); },
    get engineName() { const e = currentEngine(); return e && e.name; }, get analysis() { return analysis; } };
}

document.addEventListener('DOMContentLoaded', boot);
