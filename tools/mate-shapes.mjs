// What each checkmate pattern looks like on the board. Used by check-mates.mjs, so that every exercise on /mates really
// ends in the pattern it is listed under.
import { attacks, kingAttacks } from 'chessops/attacks';
import { squareRank as rank, squareFile as file, opposite } from 'chessops/util';

// Everything about a mated king: who checks it, the squares around it, and who takes them away.
export function anatomy(pos) {
  const us = pos.turn, them = opposite(us), k = pos.board.kingOf(us), b = pos.board, free = b.occupied.without(k);
  const by = (s, occ = b.occupied) => [...b[them]].filter(x => x !== s && attacks(b.get(x), x, occ).has(s));
  const role = s => b.getRole(s);
  const around = [...kingAttacks(k)].map(s => ({ s, own: b[us].has(s), by: by(s, free) }));
  return { us, them, k, b, by, role, around, checks: by(k), corner: [0, 7].includes(file(k)) && [0, 7].includes(rank(k)) };
}
const heavy = r => r === 'rook' || r === 'queen';
const edges = k => [[rank, 7], [rank, 0], [file, 7], [file, 0]].filter(([f, n]) => f(k) === n);
const beside = (a, b) => Math.abs(rank(a) - rank(b)) + Math.abs(file(a) - file(b)) === 1;
const diagonal = (a, b) => Math.abs(rank(a) - rank(b)) === 1 && Math.abs(file(a) - file(b)) === 1;

// Each one gets the position after the mate and answers yes or no.
export const SHAPES = {
  // Two heavy pieces: one checks along the edge, the other holds the whole line next to it.
  ladder(A) {
    if (A.checks.length !== 1) return false; const c = A.checks[0];
    return edges(A.k).some(([line, n]) => {
      const next = n ? n - 1 : 1, inner = A.around.filter(a => line(a.s) === next);
      return heavy(A.role(c)) && line(c) === n && !beside(c, A.k) && inner.every(a => !a.own) &&
        [...A.b[A.them]].some(g => g !== c && heavy(A.role(g)) && line(g) === next && inner.every(a => a.by.includes(g)));
    });
  },
  // A heavy piece on the king's own last row; the king's pieces fill every square in front of it.
  'back-rank'(A) {
    if (A.checks.length !== 1) return false; const c = A.checks[0], home = A.us === 'white' ? 0 : 7, front = A.around.filter(a => rank(a.s) !== home);
    return rank(A.k) === home && rank(c) === home && heavy(A.role(c)) && !beside(c, A.k) && front.every(a => a.own) && front.filter(a => A.role(a.s) === 'pawn').length >= 2;
  },
  // A rook next to the king on its last row, protected by a bishop.
  opera(A) {
    if (A.checks.length !== 1) return false; const c = A.checks[0], home = A.us === 'white' ? 0 : 7;
    return rank(A.k) === home && rank(c) === home && A.role(c) === 'rook' && beside(c, A.k) && A.by(c).some(s => A.role(s) === 'bishop') && A.around.some(a => a.own);
  },
  // King in the corner, a rook next to it, and one knight that protects the rook and holds the last square.
  arabian(A) {
    if (A.checks.length !== 1 || !A.corner) return false; const c = A.checks[0];
    return A.role(c) === 'rook' && beside(c, A.k) && A.by(c).some(n => A.role(n) === 'knight' && A.around.some(a => a.s !== c && beside(a.s, A.k) && a.by.includes(n)));
  },
  // King on the side of the board, a heavy piece checks along it, a knight holds two squares and a king's own piece fills the third.
  anastasia(A) {
    if (A.checks.length !== 1) return false; const c = A.checks[0];
    return edges(A.k).some(([line, n]) => {
      const inner = A.around.filter(a => line(a.s) !== n);
      return line === file && line(c) === n && heavy(A.role(c)) && !beside(c, A.k) && inner.length === 3 && inner.some(a => a.own) &&
        [...A.b[A.them]].some(g => A.role(g) === 'knight' && inner.filter(a => a.by.includes(g)).length === 2);
    });
  },
  // Two rooks side by side on the king's second row.
  'blind-swine'(A) {
    if (A.checks.length !== 1) return false; const c = A.checks[0], seventh = A.us === 'white' ? 1 : 6;
    return Math.abs(rank(A.k) - seventh) === 1 && rank(A.k) !== (A.us === 'white' ? 2 : 5) && A.role(c) === 'rook' && rank(c) === seventh && beside(c, A.k) &&
      A.by(c).some(s => A.role(s) === 'rook' && rank(s) === seventh);
  },
  // A protected queen right in front of a king on the edge. The queen does all of it: nothing else is needed.
  kiss(A) {
    if (A.checks.length !== 1) return false; const c = A.checks[0];
    return A.role(c) === 'queen' && beside(c, A.k) && edges(A.k).some(([line, n]) => line(c) !== n) && !A.corner && A.by(c).length > 0 && A.around.every(a => a.s === c || a.by.includes(c));
  },
  // A queen two squares in front of the king, whose own pieces stand on both sides of it.
  epaulette(A) {
    if (A.checks.length !== 1) return false; const c = A.checks[0];
    return A.role(c) === 'queen' && edges(A.k).some(([line, n]) => {
      const other = line === rank ? file : rank, sides = A.around.filter(a => line(a.s) === n);
      return other(c) === other(A.k) && Math.abs(line(c) - n) === 2 && sides.length === 2 && sides.every(a => a.own);
    });
  },
  // A protected queen on the corner of the king; the two squares she can't reach are full of the king's own pieces.
  dovetail(A) {
    if (A.checks.length !== 1 || edges(A.k).length) return false; const c = A.checks[0], open = A.around.filter(a => a.s !== c && !attacks(A.b.get(c), c, A.b.occupied.without(A.k)).has(a.s));
    return A.role(c) === 'queen' && diagonal(c, A.k) && A.by(c).length > 0 && open.length === 2 && open.every(a => a.own);
  },
  // A knight, and a king with its own pieces on every square around it.
  smothered: A => A.checks.length === 1 && A.role(A.checks[0]) === 'knight' && A.around.every(a => a.own),
  // A bishop and a knight do it together: one gives check, the other holds a square that nothing else holds, and rooks and queens aren't needed. The king is on the edge.
  'bishop-knight'(A) {
    if (A.checks.length !== 1 || !edges(A.k).length) return false; const c = A.checks[0], open = A.around.filter(a => !a.own), minor = r => r === 'bishop' || r === 'knight';
    const other = A.role(c) === 'bishop' ? 'knight' : 'bishop', only = open.map(a => a.by.map(A.role));
    return minor(A.role(c)) && open.length >= 2 && only.every(l => l.some(r => minor(r) || r === 'king' || r === 'pawn')) &&
      only.some(l => l.every(r => r === other));
  },
  // Two bishops on crossing diagonals.
  boden(A) {
    if (A.checks.length !== 1) return false; const c = A.checks[0];
    return A.role(c) === 'bishop' && [...A.b[A.them]].some(s => {
      if (s === c || A.role(s) !== 'bishop' || !A.around.some(a => a.by.includes(s) && !a.own)) return false;
      const dir = x => Math.sign((file(x) - file(A.k)) * (rank(x) - rank(A.k)) || 1), slope = (x, y) => Math.sign((file(x) - file(y)) * (rank(x) - rank(y)));
      const hit = A.around.find(a => a.by.includes(s) && !a.own); return dir(c) !== slope(s, hit.s);
    });
  },
};
