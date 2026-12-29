// A PGN may write its pieces as chess symbols (♘f3), but the PGN reader only knows letters: it would read a pawn move, f3.
// Tags ([White "..."]) and comments ({...}) are left as they are.
const LETTER = { '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': '', '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': '' };
// Pieces in other languages: S, L, T, D in German (Sf3), C, F or A, T, D and R for the king in French, Italian and Spanish. And
// written small (nf3), except b, which is also a pawn. The PGN reader would leave such a letter out and play a pawn move.
const GERMAN = { S: 'N', L: 'B', T: 'R', D: 'Q' }, ROMANCE = { C: 'N', F: 'B', A: 'B', T: 'R', D: 'Q', R: 'K' };
const SKIP = String.raw`\{[^}]*\}|;[^\n]*|^[ \t]*\[[^\n]*`, SQUARE = '[a-h]?[1-8]?x?[a-h][1-8](?![0-9])';
const MOVES = new RegExp(`${SKIP}|(?<![A-Za-z0-9=])([SLTDCFARnrqk])(?=${SQUARE})|(?<=[a-h][18]=?)([SLTDCFAnrqb])(?![A-Za-z0-9])`, 'gm');
function otherLetters(text) {
  const used = new Set(); text.replace(MOVES, (all, piece) => { if (piece) used.add(piece); return all; });
  const map = used.has('C') || used.has('F') || used.has('A') || used.has('T') && used.has('R') ? ROMANCE : GERMAN;
  return text.replace(MOVES, (all, piece, into) => (piece || into ? map[piece || into] || (piece || into).toUpperCase() : all));
}
export const pgnLetters = text => otherLetters(text.replace(/\{[^}]*\}|^[ \t]*\[[^\n]*|([♔-♟])[\uFE0E\uFE0F]?/gm, (all, piece) => piece ? LETTER[piece] : all));
