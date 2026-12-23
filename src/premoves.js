// Pre-moves: moves lined up while the opponent is thinking. They are played one by one, one after each of the
// opponent's moves. The first one that is no longer legal is dropped, together with everything after it.
// A queue is a list of { from, to, role, promotion }, in the order the moves will be played.
import { attacks } from 'chessops/attacks';
import { SquareSet } from 'chessops/squareSet';
import { squareFile, squareRank } from 'chessops/util';

const lastRank = sq => squareRank(sq) === 0 || squareRank(sq) === 7;

// The rook a king would castle with by going from one square to the other, if it may still castle that way.
function castlingRook(pos, board, color, from, to) {
  if (pos.board.kingOf(color) !== from) return undefined;
  for (const side of ['a', 'h']) {
    const rook = pos.castles.rook[color][side], landing = (side === 'h' ? 6 : 2) + squareRank(from) * 8;
    const there = rook !== undefined && board.get(rook);
    if (!there || there.role !== 'rook' || there.color !== color) continue;
    if (to === rook || (to === landing && Math.abs(squareFile(from) - squareFile(to)) > 1)) return rook;
  }
  return undefined;
}

// The board as it will look once the queued moves are played.
export function boardAfter(pos, color, queue) {
  const board = pos.board.clone();
  const moved = new Set();
  for (const m of queue) {
    const piece = board.get(m.from);
    if (!piece || piece.color !== color || piece.role !== m.role) break;
    const rook = piece.role === 'king' && !moved.has(m.from) ? castlingRook(pos, board, color, m.from, m.to) : undefined;
    board.take(m.from);
    if (rook !== undefined && !moved.has(rook)) {
      const kingSide = squareFile(rook) > squareFile(m.from), rank = squareRank(m.from) * 8, r = board.take(rook);
      board.set(rank + (kingSide ? 6 : 2), piece); board.set(rank + (kingSide ? 5 : 3), r);
      moved.add(rook);
    } else board.set(m.to, m.promotion ? { role: m.promotion, color, promoted: true } : piece);
    moved.add(m.from);
  }
  return board;
}

// Squares a piece might be able to go to by then. Lines count as open, because the pieces in the way may have moved.
export function premoveTargets(pos, color, queue, from) {
  const board = boardAfter(pos, color, queue), piece = board.get(from), out = new Set();
  if (!piece || piece.color !== color) return out;
  let set;
  if (piece.role === 'pawn') {
    const dir = color === 'white' ? 8 : -8, file = squareFile(from), ahead = from + dir;
    set = SquareSet.empty();
    if (ahead >= 0 && ahead < 64) {
      set = set.with(ahead);
      if (squareRank(from) === (color === 'white' ? 1 : 6)) set = set.with(ahead + dir);
      if (file > 0) set = set.with(ahead - 1);
      if (file < 7) set = set.with(ahead + 1);
    }
  } else set = attacks(piece, from, SquareSet.empty());
  for (const to of set) if (!board[color].has(to)) out.add(to);
  if (piece.role === 'king' && !queue.some(m => m.role === 'king')) {
    for (const side of ['a', 'h']) {
      const rook = pos.castles.rook[color][side], landing = (side === 'h' ? 6 : 2) + squareRank(from) * 8;
      if (rook === undefined || queue.some(m => m.from === rook)) continue;
      if (castlingRook(pos, board, color, from, rook) === undefined) continue;
      out.add(rook);
      if (!board[color].has(landing)) out.add(landing);
    }
  }
  return out;
}

// Does this move bring a pawn to the end? Then the player chooses the new piece before the move is queued.
export const promotes = (pos, color, queue, from, to) => lastRank(to) && boardAfter(pos, color, queue).get(from)?.role === 'pawn';
export const makePremove = (pos, color, queue, from, to, promotion) => ({ from, to, role: boardAfter(pos, color, queue).get(from).role, promotion });

// The queued move as a real move in this position, or null if it can't be played. `dests` maps the squares
// the piece can go to now.
export function playable(pos, color, premove, dests) {
  const piece = pos.board.get(premove.from);
  if (!piece || piece.color !== color || piece.role !== premove.role || !dests.has(premove.to)) return null;
  return { move: dests.get(premove.to), promotion: premove.promotion };
}

// Colours the squares of the queued moves, and numbers them when there are several.
export function markPremoves(el, sq, queue) {
  if (queue.some(m => m.from === sq || m.to === sq)) el.classList.add('pre');
  if (queue.length < 2) return;
  const n = queue.findLastIndex(m => m.to === sq) + 1;
  if (n) { const s = document.createElement('span'); s.className = 'pnum'; s.textContent = n; el.appendChild(s); }
}
export const premoveNote = queue => queue.length ? ` · ${queue.length} pre-move${queue.length === 1 ? '' : 's'}` : '';
