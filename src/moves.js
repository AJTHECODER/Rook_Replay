// What a board can do with a position: where a piece can go, for the boards you tap or drag on.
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
    if (landing !== from && !map.has(landing)) map.set(landing, to); // in Chess960 the king can already be there: then only the rook
  }
  return map;
}

// Stockfish stops for good when a side has more pieces than its pawns could have become (three knights and all eight
// pawns, two queens and eight pawns), so such a position must never be sent to it.
export const tooManyPieces = board => ['white', 'black'].some(c => {
  const n = role => board.pieces(c, role).size();
  return n('pawn') + Math.max(0, n('queen') - 1) + ['rook', 'bishop', 'knight'].reduce((t, r) => t + Math.max(0, n(r) - 2), 0) > 8;
});
