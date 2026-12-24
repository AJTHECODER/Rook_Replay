// A PGN may write its pieces as chess symbols (♘f3), but the PGN reader only knows letters: it would read a pawn move, f3.
// Tags ([White "..."]) and comments ({...}) are left as they are.
const LETTER = { '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': '', '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': '' };
export const pgnLetters = text => text.replace(/\{[^}]*\}|^[ \t]*\[[^\n]*|([♔-♟])[\uFE0E\uFE0F]?/gm, (all, piece) => piece ? LETTER[piece] : all);
