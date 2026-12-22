// Where a piece can go, for the boards you tap or drag on.
import { squareFile, squareRank } from 'chessops/util';

// chessops writes castling as "king takes own rook", but people move the king two squares. This gives every
// square to offer (the rook's and the king's landing square) with the square to hand to chessops for it.
export function destsFor(pos, from) {
  const map = new Map([...pos.dests(from)].map(to => [to, to]));
  const king = pos.board.get(from);
  if (king && king.role === 'king') for (const to of [...map.keys()]) {
    const rook = pos.board.get(to);
    if (!rook || rook.role !== 'rook' || rook.color !== king.color) continue;
    const landing = (squareFile(to) > squareFile(from) ? 6 : 2) + squareRank(from) * 8;
    if (!map.has(landing)) map.set(landing, to);
  }
  return map;
}
