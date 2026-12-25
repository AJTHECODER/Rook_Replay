// The endgame ladder (/endgames/ladder): ten endgames from easy to hard. Shared by the page (endgame-ladder.js) and the
// server (worker.js). Every one is a win for White that is proven by the endgame tablebase: after changing a step, run
// `node check-endgame-ladder.mjs` in tools/. None of them is on the Endgames page or on the training map.
import { normalizeMove } from 'chessops/chess';
import { parseUci, opposite } from 'chessops/util';
import { ending, keyOf, setup } from './won-core.js';

// goal, what it takes to climb: 'mate' checkmate, 'queen' a queen that can't be taken against at most pawns,
// 'bare' Black has only the king left and White a queen or a rook. Checkmate always counts.
// hints: the first after one failed try, the second from the next one on. learn: the study on the Endgames page with the same idea.
export const STEPS = [
  { id: 'race', name: 'The pawn race', fen: '8/8/8/5k2/P7/8/8/7K w - - 0 1', goal: 'mate', task: 'Black’s king is running after your pawn. Make a queen and give checkmate.',
    hints: ['Your king is too far away to help. Can the pawn make it alone?', 'Push the pawn on every move. Later your king has to walk over and help the queen.'], learn: 'q-mate' },
  { id: 'two-pawns', name: 'Two pawns together', fen: '8/8/8/3k4/3P4/2P5/8/7K w - - 0 1', goal: 'queen', task: 'Your two pawns look after each other. Turn one into a queen.',
    hints: ['Leave the pawns alone for now. If Black takes the back one, the front one runs away.', 'Walk your king all the way up to the pawns. Push only when it stands next to them.'] },
  { id: 'right-bishop', name: 'The right bishop', fen: '8/8/8/k7/P7/7B/5K2/8 w - - 0 1', goal: 'queen', task: 'Black’s king wants your last pawn. Save it, and turn it into a queen.',
    hints: ['Protect the pawn with your bishop, right now.', 'The bishop guards the pawn from d7. Don’t hurry the pawn: bring your king over first.'], learn: 'wrong-bishop' },
  { id: 'king-first', name: 'King first', fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', goal: 'queen', task: 'One pawn, and Black’s king stands in its way. Make a queen.',
    hints: ['Don’t push the pawn yet. Your king has to walk in front of it.', 'Face the black king with one square between you, when it is Black’s move. Then it has to step aside.'], learn: 'kp-win' },
  { id: 'stuck-pawns', name: 'The stuck pawns', fen: '8/8/7k/2p5/2P5/8/6K1/8 w - - 0 1', goal: 'queen', task: 'The pawns block each other, so the kings decide. Win Black’s pawn and make a queen.',
    hints: ['It’s a race to the pawn on c5. Not one step may be wasted.', 'Walk over f3, e4 and d5. When the pawn is gone, put your king in front of your own pawn.'], learn: 'kp-win' },
  { id: 'edge-pawn', name: 'Queen against the edge pawn', fen: '8/8/8/3K4/8/8/pk6/6Q1 w - - 0 1', goal: 'mate', task: 'Black is one step from a queen. Win anyway, with checkmate.',
    hints: ['Bring your king close, even if Black gets a queen.', 'King to c4 first. Then check Black’s king onto b1 and step to b3. The new queen can’t stop the checkmate.'], learn: 'q-pawn' },
  { id: 'lose-a-move', name: 'Lose a move', fen: '2k5/8/p1P5/P2K4/8/8/8/8 w - - 0 1', goal: 'queen', task: 'If it were Black’s move, you would win right away. But it is yours. Make a queen.',
    hints: ['Reach this same position again, but with Black to move.', 'Walk in a triangle: d5, c4, d4 and back to d5. Black can’t copy that.'] },
  { id: 'rook-knight', name: 'Rook against knight', fen: '5k2/8/8/1n2K3/8/8/3R4/8 w - - 0 1', goal: 'bare', task: 'The knight has lost touch with its king. Catch it.',
    hints: ['Keep the knight and its king apart.', 'Start with the rook on d7 or c2: it takes squares away from the knight. A knight on the edge has almost none left.'] },
  { id: 'cut-off', name: 'Cut the king off', fen: '4r3/8/1k6/8/4P3/4K3/8/3R4 w - - 0 1', goal: 'bare', task: 'You are one pawn up in a rook endgame. Bring it home, until Black has only the king left.',
    hints: ['Black’s king must not get in front of your pawn. Your rook holds it back on the other side of a file.', 'Walk your king up on the free side of the pawn, over f4 and g5. There it helps the pawn and gets away from the checks.'], learn: 'lucena' },
  { id: 'queen-rook', name: 'Queen against rook', fen: '3k4/2r5/8/4K3/8/8/8/Q7 w - - 0 1', goal: 'bare', task: 'The hardest one. Win the rook, or give checkmate.',
    hints: ['Look for a check that also attacks the rook. Far from its king, the rook is soon lost.', 'Bring your king close, until any move makes things worse for Black. Then the rook has to leave its king, and a check wins it.'] },
];
export const stepById = id => STEPS.find(s => s.id === id);

// Has the player `me` done what the step asks for? To be asked when Black has answered, so a queen that is taken at once doesn't count.
export function reached(pos, me, goal) {
  if (goal === 'mate' || pos.turn !== me) return false;
  const b = pos.board, other = opposite(me), left = b[other].size(), pawns = b.pieces(other, 'pawn').size();
  const queen = b.pieces(me, 'queen').nonEmpty();
  return goal === 'queen' ? queen && left === 1 + pawns : left === 1 && (queen || b.pieces(me, 'rook').nonEmpty());
}
// Do these moves (like "e2e4") climb this step? Answers the number of moves the player needed, or 0.
export function climbed(id, moves) {
  try {
    const step = stepById(id), pos = setup(step.fen), me = pos.turn, seen = new Map([[keyOf(pos), 1]]);
    for (const [i, u] of moves.entries()) {
      const m = normalizeMove(pos, parseUci(u)); if (!pos.isLegal(m)) return 0;
      pos.play(m); seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
      const end = ending(pos, me, seen);
      if (end || reached(pos, me, step.goal)) return (!end || end.won) && i === moves.length - 1 ? Math.ceil(moves.length / 2) : 0;
    }
  } catch (e) {}
  return 0;
}

// ---------------------------------------------------------------- the tablebase (/api/tablebase)
// t: its answer. For the side to move: is this position lost for sure? Too slow for the 50-move rule (blessed) is a draw.
const LOST = /^(syzygy-|maybe-)?loss$/, WON = /^(syzygy-|maybe-)?win$/;
export const isLost = t => LOST.test(t.category);
// The answer that holds out longest against perfect play, or null if the table doesn't say how long.
export function toughest(t) {
  if (!t.moves.length || t.moves.some(m => m.dtm == null && !m.checkmate)) return null;
  return t.moves.reduce((a, b) => (Math.abs(b.dtm) > Math.abs(a.dtm) || Math.abs(b.dtm) === Math.abs(a.dtm) && Math.abs(b.dtz) > Math.abs(a.dtz) ? b : a)).uci;
}
// The moves that keep the win, the quickest first.
export const winners = t => t.moves.filter(m => m.checkmate || LOST.test(m.category));
export const isWon = t => WON.test(t.category);
