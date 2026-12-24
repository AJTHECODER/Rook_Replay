// Looks at every move to find each checkmate. No engine: in one or two moves nothing can be missed.
import { makeUci } from 'chessops/util';

// Every legal move; a pawn on the last row becomes each of the four pieces.
export function legal(pos) {
  const out = [];
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const last = pos.board.getRole(from) === 'pawn' && (to < 8 || to > 55);
    for (const promotion of last ? ['queen', 'rook', 'bishop', 'knight'] : [undefined]) out.push({ from, to, promotion });
  }
  return out;
}
const after = (pos, m) => { const p = pos.clone(); p.play(m); return p; };
// The moves that are checkmate at once.
export const mates = pos => legal(pos).filter(m => { const p = after(pos, m); return p.isCheck() && p.isCheckmate(); }).map(makeUci);
// The moves after which it is mate next move, whatever the other side does.
export const forced2 = pos => legal(pos).filter(m => {
  const p = after(pos, m); if (p.isEnd()) return false;
  return legal(p).every(r => mates(after(p, r)).length);
}).map(makeUci);
