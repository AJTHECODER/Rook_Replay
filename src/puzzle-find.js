// "Make one for me" on the puzzle maker: looks through a game for a moment that makes a good puzzle. A quick look at every
// position finds the candidates; checkPuzzle then checks them as strictly as a puzzle made by hand.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { MAX_MATE, checkPuzzle, hopeless, legalMoves, winning } from './puzzle-check.js';

const SKIP = 6; // the first moves of a game are opening theory
// Every position of a game: [{ pos, took: the square of a capture that led to it }]. Moves are UCI or as people write them.
export function positionsOf(startFen, moves) {
  const pos = startFen ? Chess.fromSetup(parseFen(startFen).unwrap()).unwrap() : Chess.default(), out = [{ pos: pos.clone(), took: null }];
  for (const text of moves) {
    const m = parseUci(text) || parseSan(pos, text), n = m && normalizeMove(pos, m);
    if (!n || !pos.isLegal(n)) break;
    const took = pos.board.get(n.to) ? n.to : null; pos.play(n); out.push({ pos: pos.clone(), took });
  }
  return out;
}
export const keyOf = fen => fen.split(' ').slice(0, 2).join(' ');
const promising = ([a, b], took) => {
  if (!a || !b) return false;
  if (a.mate > 0 && a.mate <= MAX_MATE) return !(b.mate > 0 && b.mate <= a.mate);
  return winning(a) && hopeless(b) && (took === null || parseUci(a.uci).to !== took); // taking back is too easy to be a puzzle
};
// The first good puzzle in the game that isn't in `seen` (a set of keyOf), or null. It takes at least two moves to
// solve; a mate in 1 is only used if there is nothing better. Getting out of check is left out: there is too little to find.
export async function findPuzzle(positions, ask, seen) {
  let easy = null;
  for (const { pos, took } of positions.slice(SKIP)) {
    const fen = makeFen(pos.toSetup());
    if (seen.has(keyOf(fen)) || pos.isEnd() || pos.isCheck() || legalMoves(pos).length < 3) continue;
    if (!promising(await ask(fen, { lines: 2, ms: 120 }), took)) continue;
    if (!promising(await ask(fen, { lines: 2, ms: 600 }), took)) continue;
    // There are many positions to look at, so each check is half as long as for a puzzle made by hand.
    const r = await checkPuzzle(fen, (f, o) => ask(f, { ...o, ms: o.ms / 2 }));
    if (!r.ok) continue;
    if (r.n > 1) return r;
    if (r.goal === 'mate') easy = easy || r;
  }
  return easy;
}
