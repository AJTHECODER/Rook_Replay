// Sacrifice detection for game review: how much material a side leaves "hanging" (winnable by the
// opponent through a sequence of captures on one square), using a static exchange evaluation (SEE).
import { attacks } from 'chessops/attacks';
import { opposite } from 'chessops/util';

const V = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 };

// Least valuable piece of `color` attacking `sq` with the given occupancy (or null).
function leastAttacker(board, sq, color, occ) {
  let best = null, bestV = Infinity;
  for (const from of board[color]) {
    if (!occ.has(from)) continue;
    const p = board.get(from);
    if (!attacks(p, from, occ).has(sq)) continue;
    if (V[p.role] < bestV) { best = from; bestV = V[p.role]; }
  }
  return best;
}
function attackedBy(board, sq, color, occ) {
  for (const from of board[color]) {
    if (occ.has(from) && attacks(board.get(from), from, occ).has(sq)) return true;
  }
  return false;
}
// Net material `by` wins by starting a capture sequence on `sq` (0 if capturing doesn't pay).
export function see(board, sq, by, firstFrom = null) {
  const target = board.get(sq);
  if (!target) return 0;
  let occ = board.occupied;
  let from = firstFrom != null ? firstFrom : leastAttacker(board, sq, by, occ);
  if (from == null) return 0;
  const gains = [V[target.role]];
  let side = by, val = V[board.get(from).role];
  if (board.get(from).role === 'king' && attackedBy(board, sq, opposite(by), occ.without(from))) return 0;
  occ = occ.without(from);
  for (let d = 1; d < 32; d++) {
    side = opposite(side);
    const next = leastAttacker(board, sq, side, occ);
    if (next == null) break;
    const nextPiece = board.get(next);
    // A king may only capture if the square is no longer defended.
    if (nextPiece.role === 'king' && attackedBy(board, sq, opposite(side), occ.without(next))) break;
    gains[d] = val - gains[d - 1];
    val = V[nextPiece.role];
    occ = occ.without(next);
  }
  for (let d = gains.length - 1; d > 0; d--) gains[d - 1] = -Math.max(-gains[d - 1], gains[d]);
  return Math.max(0, gains[0]);
}
// Most material of `color` that the opponent can win by a capture right now (static, kings excluded).
// If `pos` has the opponent to move, only legal first captures are counted.
export function hanging(pos, color) {
  let worst = 0;
  for (const h of hangingMap(pos, color).values()) worst = Math.max(worst, h.gain);
  return worst;
}
// Square -> { gain, from }: material the opponent can win by capturing there first, and with which piece.
export function hangingMap(pos, color) {
  const board = pos.board, them = opposite(color);
  const legalCheck = pos.turn === them;
  const out = new Map();
  for (const sq of board[color]) {
    const p = board.get(sq);
    if (p.role === 'king') continue;
    // try each of their attackers as the first capturer (legal ones only when it's their move)
    for (const from of board[them]) {
      const a = board.get(from);
      if (!attacks(a, from, board.occupied).has(sq)) continue;
      if (legalCheck) {
        const promo = a.role === 'pawn' && (sq >> 3 === 0 || sq >> 3 === 7) ? 'queen' : undefined;
        if (!pos.isLegal({ from, to: sq, promotion: promo })) continue;
      }
      const g = see(board, sq, them, from);
      if (g > ((out.get(sq) || {}).gain || 0)) out.set(sq, { gain: g, from });
    }
  }
  return out;
}
export const pieceValue = role => V[role] || 0;
