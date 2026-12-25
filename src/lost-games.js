// Why games were lost, worked out from the moves, the pieces and the clock alone. There is no engine and no AI in here, so it is
// quick, but it only says what it can see: a game that was lost some other way gets no reason (null).
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { opposite, parseUci, squareFile } from 'chessops/util';
import { hangingMap, pieceValue } from './sacrifice.js';

export const LOOK_AT = 30;       // the latest lost games that are looked at (src/worker.js sends this many)
export const NEED = 5;           // lost games needed before anything is said
const MIN = 3, SHARE = 0.2;      // a reason is worth naming from 3 games and a fifth of the lost games
const BEHIND = 2;                // behind by the value of two pawns or more: a real loss of material
const OPENING = 12;              // the first 12 moves
const ENDGAME = 26;              // both sides' pieces together, without the pawns: two rooks and a bishop each, or less
const SHORT = 10;                // half-moves: a game given up sooner than this was not really played
// When two reasons are equally common, the one that is easiest to work on comes first.
export const REASONS = ['hanging', 'tactic', 'mate', 'opening', 'endgame', 'time'];

const material = (pos, c) => [...pos.board[c]].reduce((n, sq) => { const { role } = pos.board.get(sq); return n + (role === 'king' ? 0 : pieceValue(role)); }, 0);
const officers = pos => material(pos, 'white') + material(pos, 'black') - pos.board.pawn.size();

function replay(g) {
  const setup = parseFen(g.start_fen);
  if (setup.isErr) return null;
  const start = Chess.fromSetup(setup.value);
  if (start.isErr || start.value.board.occupied.size() !== 32) return null; // a game with odds, or from a set-up position
  const positions = [start.value], steps = [];
  for (const u of g.moves) {
    const pos = positions[positions.length - 1], uci = parseUci(u), m = uci && normalizeMove(pos, uci);
    if (!m || !pos.isLegal(m)) return null;
    const p = pos.board.get(m.from), there = pos.board.get(m.to);
    const passant = p.role === 'pawn' && !there && squareFile(m.from) !== squareFile(m.to);
    const next = pos.clone(); next.play(m);
    steps.push({ to: m.to, by: pos.turn, took: there && there.color !== p.color ? there.role : passant ? 'pawn' : null, promotes: !!m.promotion });
    positions.push(next);
  }
  return { positions, steps };
}

// One lost game: { why, ply }. ply: how many half-moves were played when it went wrong, or null if it is about the whole game.
// Null for a game that can't be used at all.
export function whyLost(g) {
  const r = g.moves.length ? replay(g) : null;
  if (!r) return null;
  const { positions, steps } = r, me = g.player_color, them = opposite(me), n = steps.length, end = positions[n];
  const mated = end.isCheckmate();
  if (n < SHORT && !mated) return null;
  const balance = positions.map(p => material(p, me) - material(p, them));
  // Only calm moments count: in the middle of a trade one side is always behind.
  const calm = positions.map((_, i) => i).filter(i => i === n || !steps[i].took && !steps[i].promotes);
  let k = calm.length - 1;
  while (k >= 0 && balance[calm[k]] <= -BEHIND) k--;
  const behind = k < calm.length - 1; // behind at the end, and for good since the calm moment k
  const early = ply => ply <= OPENING * 2, late = ply => officers(positions[ply]) <= ENDGAME;

  // Time only counts when the pieces were not the problem.
  if (!behind && /^time( out)?$/i.test(g.termination || '')) return { why: 'time', ply: null, ahead: balance[n] >= BEHIND };
  if (behind) {
    const from = k < 0 ? 0 : calm[k];
    // Their first capture or promotion after which I never came back.
    let i = steps.findIndex((s, j) => j >= from && s.by === them && (s.took || s.promotes));
    // Pieces given up while the king was already being mated are part of the mate.
    if (mated && n - i <= 6 && !early(n)) return late(i) ? { why: 'endgame', ply: i } : { why: 'mate', ply: i };
    if (late(i)) return { why: 'endgame', ply: i };
    // The capture that won the most in this exchange, as the pieces stood just before it.
    const stop = calm[k + 1];
    for (let j = i; j < stop; j++) {
      const s = steps[j];
      if (s.by !== them || !s.took || s.took === 'pawn') continue;
      const there = hangingMap(positions[j], me).get(s.to);
      if (!there || there.gain < BEHIND) continue;
      // Two things to save at once, or a check to answer first: that is a tactic. Otherwise one look would have saved it.
      const before = j > 0 ? positions[j - 1] : null;
      const threats = before ? [...hangingMap(before, me).values()].filter(h => h.gain >= BEHIND).length : 0;
      return { why: before && (before.isCheck() || threats > 1) ? 'tactic' : 'hanging', ply: j };
    }
    if (early(i)) return { why: 'opening', ply: i };
    return { why: null, ply: null };
  }
  // A mate that ends a big trade is not an endgame: look at the board three moves earlier.
  if (mated) return early(n) ? { why: 'opening', ply: n } : { why: late(Math.max(0, n - 6)) ? 'endgame' : 'mate', ply: n };
  return { why: null, ply: null };
}

const middle = list => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)];

// What to work on: { lost, found: [{ why, n, move, ahead, game, opening }], enough }. games: the player's latest lost games, newest first.
export function whatToWorkOn(games) {
  const seen = [];
  for (const g of games.slice(0, LOOK_AT)) { const w = whyLost(g); if (w) seen.push({ g, ...w }); }
  const lost = seen.length;
  if (lost < NEED) return { lost, enough: false, found: [] };
  const found = REASONS.map(why => {
    const of = seen.filter(x => x.why === why), plies = of.filter(x => x.ply !== null).map(x => x.ply);
    const names = {};
    for (const x of of) if (x.g.opening) { const o = x.g.opening.split(/[:,]/)[0]; names[o] = (names[o] || 0) + 1; }
    const top = Object.entries(names).sort((a, b) => b[1] - a[1])[0];
    return {
      why, n: of.length, move: plies.length ? Math.max(1, Math.ceil(middle(plies) / 2)) : null, ahead: of.filter(x => x.ahead).length,
      opening: top && top[1] > 1 ? { name: top[0], n: top[1] } : null,
      game: of.length ? { id: of[0].g.id, ply: of[0].ply } : null, // the latest one, to look at
    };
  }).filter(x => x.n >= MIN && x.n >= lost * SHARE).sort((a, b) => b.n - a.n).slice(0, 2);
  return { lost, enough: true, found };
}
