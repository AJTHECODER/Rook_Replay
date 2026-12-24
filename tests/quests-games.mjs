// One short game for every daily quest that is about moves or winning: [player's colour, moves]. The player wins the games
// of the second list; the first ones count whatever the result is.
export const MOVE_GAMES = {
  'castle-long': ['white', 'd2d4 d7d5 b1c3 g8f6 c1f4 e7e6 d1d2 f8e7 e1c1'],
  promote: ['white', 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8q'],
  'knight-check': ['white', 'e2e4 e7e5 b1c3 a7a6 c3d5 a6a5 d5c7'],
  'king-takes': ['black', 'e2e4 e7e5 f1c4 b8c6 c4f7 e8f7'],
  'three-checks': ['white', 'e2e4 f7f6 d1h5 g7g6 h5g6 h7g6 a2a3 d7d5 f1b5'],
  'take-queen': ['white', 'e2e4 e7e5 g1f3 d8g5 f3g5'],
  'rook-seventh': ['white', 'a2a4 b7b5 a4b5 a7a6 a1a6 h7h6 a6a7'],
  'pawn-check': ['white', 'e2e4 e7e5 f2f4 e5f4 e4e5 h7h6 e5e6 h6h5 e6f7'],
  'king-middle': ['white', 'e2e4 e7e5 e1e2 a7a6 e2d3 a6a5 d3c4 a5a4 c4d5'],
};
export const WIN_GAMES = {
  'mate-queen': ['black', 'f2f3 e7e5 g2g4 d8h4'],
  'win-black': ['black', 'f2f3 e7e5 g2g4 d8h4'],
  'win-short': ['white', 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'],
  'win-queen': ['white', 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'],
  'win-knight': ['white', 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'],
  'win-rooks': ['white', 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'],
  // Morphy, the Opera game, 1858: castles on the queen's side and mates with a rook.
  'mate-rook': ['white', 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'],
  'win-castled': ['white', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6'],
};
const STANDARD = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const PLACE_GAMES = { legend: { legend: 'tal' }, story: { story: 0 }, ladder: { ladder: 2 }, 'find-elo': { find: { game: 1 } }, chess960: {}, variant: {} };
// A game as the board saves it, that does this quest; the daily puzzle is not a game.
export function gameFor(id) {
  const [player_color, moves] = MOVE_GAMES[id] || WIN_GAMES[id] || ['white', 'e2e4 e7e5'];
  return { variant: id === 'chess960' ? 'chess960' : id === 'variant' ? 'atomic' : 'standard', start_fen: STANDARD, moves: moves.split(' '), player_color, result: WIN_GAMES[id] ? 'win' : 'loss', preset: 'e400', termination: 'Test', extra: JSON.stringify(PLACE_GAMES[id] || {}) };
}
