// Checks one finished game for "Ask your coach": which kinds of mistakes the player made (Stockfish), and whether they missed a win or
// a draw at the end (the tablebase). Everything runs in the player's browser. The kinds are in src/ask-coach-core.js.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';
import { answer, causeOf } from './explain-core.js';
import { classify, winPct } from './review.js';

const BAD = ['mistake', 'miss', 'blunder'];
const FEW = 20;     // both sides' pieces without the pawns, by value: from here on it is an endgame
const MS = 350, AGAIN_MS = 1400, AGAIN = 8; // a quick look at every position, and a longer one at the worst moves
const TB_PIECES = 7, TB_PAUSE = 400;

// ------------------------------------------------------------ mistakes
const LOOSE = ['walked-in', 'left-guard', 'opened-line', 'ignored', 'loses'], NAMED = ['fork', 'pin', 'skewer', 'discovered'];
const VALUE = { knight: 3, bishop: 3, rook: 5, queen: 9 };
function placeKind(pos, ply) {
  const roles = [...pos.board.occupied].map(sq => pos.board.get(sq).role).filter(r => VALUE[r]);
  if (!roles.length) return 'pawn-endgame';
  if (roles.reduce((n, r) => n + VALUE[r], 0) <= FEW) return roles.every(r => r === 'rook') ? 'rook-endgame' : 'endgame';
  return ply < 24 ? 'opening' : 'position';
}
// c: what src/explain-core.js reads: { i, positions, history, results, moves, you }. Null for a move that says nothing about the player.
function kindOf(c) {
  const { cause, tactic } = causeOf(c);
  if (LOOSE.includes(cause)) return 'loose';
  if (cause === 'tactic') return NAMED.includes(tactic) ? 'into-' + tactic : 'answer';
  if (cause === 'missed-win') return NAMED.includes(tactic) ? 'missed-' + tactic : tactic === 'free' || tactic === 'trade' ? 'missed-piece' : 'missed-win';
  if (cause === 'draw') return c.positions[c.i + 1].isStalemate() ? 'stalemate' : null;
  if (cause === 'position') return placeKind(c.positions[c.i], c.i);
  return { 'allowed-mate': 'let-mate', 'missed-mate': 'missed-mate', 'no-recapture': 'take-back' }[cause] || null; // was-lost: the trouble came earlier
}
// R: a reviewed game: { positions, history, results, moves, player, from }. from: the half-moves that belong to another saved game.
// Gives [[half-move, kind]], in the order of the game.
export function mistakesIn(R) {
  const out = [];
  R.history.forEach((h, i) => {
    if (i < (R.from || 0) || h.color !== R.player || !R.moves[i] || !BAD.includes(R.moves[i].cls) || !R.results[i] || !R.results[i + 1]) return;
    let kind = null; try { kind = kindOf({ i, positions: R.positions, history: R.history, results: R.results, moves: R.moves, you: R.player }); } catch (e) { /* no reason found */ }
    if (kind) out.push([i, kind]);
  });
  return out.slice(0, 40);
}

// ------------------------------------------------------------ the tablebase
const WORTH = { win: 2, draw: 1, loss: 0 }, WORD = ['loss', 'draw', 'win'];
const outcome = cat => /win$/.test(cat || '') && cat !== 'cursed-win' ? 'win' : /loss$/.test(cat || '') && cat !== 'blessed-loss' ? 'loss' : 'draw';
export const tableFen = pos => { const f = makeFen(pos.toSetup()).split(' '); f[4] = '0'; f[5] = '1'; return f.join(' '); };
const small = pos => pos.board.occupied.size() <= TB_PIECES && pos.castles.castlingRights.isEmpty();
// ask(fen) gives the tablebase's answer: { category, moves: [{ uci, category }] }, each category for the side to move then.
// Starts where the player stood best and looks for a move that gave it away, halving the moves in between: a handful of questions.
// Gives null (never 7 pieces), 'later' (no answer now), { ok: 1 } or { at, had, got, fen }.
export async function endgameMiss(R, ask) {
  const own = R.history.map((h, i) => i).filter(i => i >= (R.from || 0) && R.history[i].color === R.player && small(R.positions[i]) && !R.positions[i].isEnd());
  if (!own.length) return null;
  try {
    const known = new Map();
    const at = async i => {
      if (known.has(i)) return known.get(i);
      const pos = R.positions[i], j = await ask(tableFen(pos)), key = u => { const m = parseUci(u); return m && makeUci(normalizeMove(pos, m)); };
      const m = (j.moves || []).find(x => key(x.uci) === key(R.history[i].uci));
      if (!m) throw new Error('no such move');
      const v = { before: WORTH[outcome(j.category)], after: 2 - WORTH[outcome(m.category)] };
      known.set(i, v); return v;
    };
    let lo = 0, hi = own.length - 1;
    own.forEach((i, k) => { if (R.results[i] && R.results[i].w > (R.results[own[lo]] ? R.results[own[lo]].w : -1)) lo = k; });
    const had = (await at(own[lo])).before;
    if ((await at(own[hi])).after >= had) return { ok: 1 };
    while (lo < hi) { // before `lo` it was worth `had` or more, after `hi` it is worth less
      const mid = Math.ceil((lo + hi) / 2);
      if ((await at(own[mid])).before >= had) lo = mid; else hi = mid - 1;
    }
    const v = await at(own[lo]);
    return v.after < v.before ? { at: own[lo], had: WORD[v.before], got: WORD[v.after], fen: tableFen(R.positions[own[lo]]) } : { ok: 1 };
  } catch (e) { return 'later'; }
}
// The site's own way to the tablebase. It is a free service of Lichess, so never more than one question at a time.
export async function askTable(fen) {
  for (let i = 0; ; i++) {
    await new Promise(r => setTimeout(r, TB_PAUSE * (i ? 5 : 1)));
    const r = await fetch('/api/tablebase?fen=' + encodeURIComponent(fen), { credentials: 'same-origin' });
    if (r.ok) return r.json();
    if (r.status !== 503 || i) throw new Error('no tablebase');
  }
}

// ------------------------------------------------------------ a whole game
export function replay(startFen, ucis) {
  const pos = Chess.fromSetup(parseFen(startFen).unwrap()).unwrap(), positions = [pos.clone()], history = [];
  for (const u of ucis) {
    const m = normalizeMove(pos, parseUci(u)); if (!pos.isLegal(m)) throw new Error('bad move');
    history.push({ uci: makeUci(m), san: makeSan(pos, m), color: pos.turn, moveNumber: pos.fullmoves });
    pos.play(m); positions.push(pos.clone());
  }
  return { positions, history };
}
const read = (pos, list) => {
  const l = list[0], m = parseUci(l.uci), sc = l.mate !== undefined ? { type: 'mate', value: l.mate } : { type: 'cp', value: l.cp };
  return { w: winPct(sc), w2: null, best: m ? makeUci(normalizeMove(pos, m)) : null, pv: l.pv, sc };
};
const ended = pos => { const o = pos.outcome(); return { w: !o || !o.winner ? 50 : o.winner === pos.turn ? 100 : 0, w2: null, best: null, pv: [], end: o && o.winner || 'draw' }; };
const matesIn = (r, sign) => !!(r.sc && r.sc.type === 'mate' && r.sc.value * sign > 0);
function judge(R, i) {
  const a = R.results[i], b = R.results[i + 1], pos = R.positions[i], isBest = a.best === R.history[i].uci || R.positions[i + 1].isCheckmate();
  let n = 0; for (const [, to] of pos.allDests()) n += to.size();
  return { ...classify({ forced: n === 1, isBest, wBest: a.w, wAfter: 100 - b.w, wSecond: null, allowsMate: matesIn(b, 1) && !matesIn(a, -1) }), best: a.best };
}
// g: { start_fen, moves: [uci], player_color, from }. engine: src/puzzle-engine.js. go(part): false to stop (then the answer is null).
export async function checkGame(g, engine, { go = () => true, ask = askTable, ms = MS } = {}) {
  const R = { ...replay(g.start_fen, g.moves), results: [], moves: [], player: g.player_color, from: g.from || 0 };
  const look = async (i, t) => { const pos = R.positions[i]; R.results[i] = pos.isEnd() ? ended(pos) : read(pos, await engine.ask(makeFen(pos.toSetup()), { ms: t })); };
  const n = R.positions.length;
  for (let i = 0; i < n; i++) { if (!go(i / n * 0.85)) return null; await look(i, ms); }
  const judgeAll = () => R.history.forEach((h, i) => { if (h.color === R.player) R.moves[i] = judge(R, i); });
  judgeAll();
  const bad = R.history.map((h, i) => i).filter(i => i >= R.from && R.moves[i] && BAD.includes(R.moves[i].cls)).sort((a, b) => R.moves[b].loss - R.moves[a].loss).slice(0, AGAIN);
  const again = [...new Set(bad.flatMap(i => [i, i + 1]))].filter(i => !R.positions[i].isEnd());
  for (const [k, i] of again.entries()) { if (!go(0.85 + 0.1 * k / again.length)) return null; await look(i, ms * AGAIN_MS / MS); }
  judgeAll();
  if (!go(0.95)) return null;
  return { m: mistakesIn(R), tb: await endgameMiss(R, ask) };
}

// ------------------------------------------------------------ "Why did I lose?"
// The move that decided a lost game: the last one before which the player was still holding on and after which they weren't, or else the one that
// cost the most. Gives { at, san, better, before, after, text: [sentences], habit: { text, link } }, or null when it was stopped, or { none: true }.
export async function turningPoint(g, engine, { go = () => true, ms = 220 } = {}) {
  const R = { ...replay(g.start_fen, g.moves), results: [], moves: [], player: g.player_color, from: g.from || 0 }, n = R.positions.length;
  const look = async (i, t) => { const pos = R.positions[i]; R.results[i] = pos.isEnd() ? ended(pos) : read(pos, await engine.ask(makeFen(pos.toSetup()), { ms: t })); };
  for (let i = 0; i < n; i++) { if (!go(i / n * 0.85)) return null; await look(i, ms); }
  const own = R.history.map((h, i) => i).filter(i => i >= R.from && R.history[i].color === R.player), fall = i => R.results[i].w - (100 - R.results[i + 1].w);
  const pick = () => own.filter(i => R.results[i].w >= 35 && 100 - R.results[i + 1].w < 30 && fall(i) >= 12).pop() ?? [...own].sort((a, b) => fall(b) - fall(a))[0];
  // A longer look at the moves it could be, until the same one is picked again.
  let at = pick();
  for (let k = 0; k < 4 && at !== undefined; k++) {
    for (const i of [at, at + 1]) { if (!go(0.87 + 0.03 * k)) return null; await look(i, 1200); }
    const again = pick(); if (again === at) break; at = again;
  }
  if (at === undefined || fall(at) < 8) return { none: true };
  R.moves[at] = judge(R, at); if (!BAD.includes(R.moves[at].cls)) R.moves[at].cls = 'mistake';
  const c = { i: at, positions: R.positions, history: R.history, results: R.results, moves: R.moves, you: R.player, pro: true };
  let text = [], habit = null; try { text = answer('why', c).text; } catch (e) { /* no reason found: say only which move */ } try { habit = answer('next', c); } catch (e) {}
  const best = R.results[at].best, m = best && parseUci(best), better = m && best !== R.history[at].uci ? makeSan(R.positions[at], normalizeMove(R.positions[at], m)) : null;
  return { at, san: R.history[at].san, number: R.history[at].moveNumber, better, before: Math.round(R.results[at].w), after: Math.round(100 - R.results[at + 1].w), text, habit: habit && { text: habit.text[0], link: habit.link } };
}
