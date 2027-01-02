// A PGN may write its pieces as chess symbols (♘f3), but the PGN reader only knows letters: it would read a pawn move, f3.
// Tags ([White "..."]) and comments ({...}) are left as they are.
const LETTER = { '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': '', '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': '' };
// Pieces in other languages: S, L, T, D in German (Sf3), C, F or A, T, D and R for the king in French, Italian and Spanish, P, L, T, D in Dutch (Pf3). And
// written small (nf3), except b, which is also a pawn. The PGN reader would leave such a letter out and play a pawn move.
const GERMAN = { S: 'N', L: 'B', T: 'R', D: 'Q' }, DUTCH = { P: 'N', L: 'B', T: 'R', D: 'Q' }, ROMANCE = { C: 'N', F: 'B', A: 'B', T: 'R', D: 'Q', R: 'K' };
const SKIP = String.raw`\{[^}]*\}|;[^\n]*|^[ \t]*\[[^\n]*`, SQUARE = '[a-h]?[1-8]?x?[a-h][1-8](?![0-9])';
const MOVES = new RegExp(`${SKIP}|(?<![A-Za-z0-9=])([SLTDCFAPRnrqk])(?=${SQUARE})|(?<=[a-h][18]=?)([SLTDCFAPnrqb])(?![A-Za-z0-9])`, 'gm');
const ENGLISH = new RegExp(`(?<![A-Za-z0-9=])[NBQ](?=${SQUARE})`), NOT_MOVES = new RegExp(SKIP, 'gm');
function otherLetters(text) {
  const used = new Set(); text.replace(MOVES, (all, piece) => { if (piece) used.add(piece); return all; });
  // P is a knight in Dutch, and a pawn where somebody writes those out: Dutch only together with its other letters and without English ones.
  const dutch = used.has('P') && ['L', 'T', 'D'].some(x => used.has(x)) && !['S', 'C', 'F', 'A', 'R'].some(x => used.has(x)) && !ENGLISH.test(text.replace(NOT_MOVES, ''));
  const map = dutch ? DUTCH : used.has('C') || used.has('F') || used.has('A') || used.has('T') && used.has('R') ? ROMANCE : GERMAN;
  return text.replace(MOVES, (all, piece, into) => (piece || into ? map[piece || into] || (piece === 'P' ? 'P' : (piece || into).toUpperCase()) : all));
}
export const pgnLetters = text => otherLetters(text.replace(/\{[^}]*\}|^[ \t]*\[[^\n]*|([♔-♟])[\uFE0E\uFE0F]?/gm, (all, piece) => piece ? LETTER[piece] : all));
