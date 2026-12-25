// Which brilliant moves count towards a player's total. Used by the board (src/app.js) and the server (src/worker.js).
import { parseUci } from 'chessops/util';

const BACK = 'rnbqkbnr', REST = '/pppppppp/8/8/8/8/PPPPPPPP/';
const STANDARD = BACK + REST + BACK.toUpperCase();
const OWN_START = {
  pawnsonly: '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3', noqueens: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR',
  rooksonly: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R', minorsonly: '1nb1kbn1/pppppppp/8/8/8/8/PPPPPPPP/1NB1KBN1',
};
// Odds games: the bot starts without one piece (ODDS in src/app.js). By the player's colour.
const LESS = ['1nbqkbnr', 'r1bqkbnr', 'rn1qkbnr', 'rnb1kbnr'];
const ODDS_START = {
  white: [...LESS.map(r => r + REST + BACK.toUpperCase()), STANDARD.replace('pppppppp', 'ppppp1pp')],
  black: [...LESS.map(r => BACK + REST + r.toUpperCase()), STANDARD.replace('PPPPPPPP', 'PPPPP1PP')],
};
const shuffled = board => {
  const top = board.slice(0, 8);
  return [...top].sort().join('') === 'bbknnqrr' && board === top + REST + top.toUpperCase();
};
// Did the game start as games of its kind do, and not from a position somebody set up?
export function usualStart(variant, fen, player) {
  const [place, turn] = String(fen || '').split(' '), board = place.replace(/\[.*$/, ''); // Crazyhouse adds its (empty) pockets
  if (variant === 'horde' || variant === 'racingkings') return true; // no move is brilliant there
  if (turn !== 'w' || /\[.+\]/.test(place)) return false;
  if (/960$/.test(variant)) return shuffled(board);
  if (OWN_START[variant]) return board === OWN_START[variant];
  return board === STANDARD || (variant === 'standard' && (ODDS_START[player] || []).includes(board));
}

// With only the king and one other piece able to move, that piece can be offered again on every move (taking it is
// often stalemate). That is one idea, so only the first offer is brilliant. positions, history: the game. moves: the labels
// so far. targets: where a piece was left to be taken. Says if move i offers a piece that was already offered like that.
export function offeredBefore(i, positions, history, moves, targets) {
  const pos = positions[i], me = pos.turn;
  if (pos.isCheck() || (pos.pockets && pos.pockets[me].nonEmpty())) return false;
  const free = [...pos.allDests()].filter(([sq, to]) => to.nonEmpty() && pos.board.get(sq).role !== 'king').map(([sq]) => sq);
  if (free.length !== 1) return false;
  let sq = free[0];
  for (let k = i - 2; k >= 0; k -= 2) { // back through this side's moves, following the piece
    const m = parseUci(history[k].std || history[k].uci);
    if (moves[k] && moves[k].cls === 'brilliant' && (targets[k] ? targets[k].sq : m.to) === sq) return true;
    if (m.to === sq) { if (m.from === undefined) return false; sq = m.from; }
  }
  return false;
}
