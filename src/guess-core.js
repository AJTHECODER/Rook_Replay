// Guess the move (/games/guess): the games and the points. Used by the page and by the server.
// The games themselves are in guess-data.json (from tools/guess-games.mjs); the server only needs their names and lengths.
export const GUESS = { opera: 7, kinghunt: 7, rubinstein: 7, marshall: 6, carlsen: 7, capablanca: 7, fischer: 7, anand: 7, short: 7, kasparov: 7 };
// Points for one moment: the real move or one that is just as good, a good move, and the right move after help.
export const FULL = 3, GOOD = 2, HELPED = 1;
export const maxPoints = id => GUESS[id] * FULL;
// { game: points } with everything taken out that can't be right.
export const cleanBest = b => Object.fromEntries(Object.entries(b && typeof b === 'object' ? b : {}).filter(([id, n]) => Object.hasOwn(GUESS, id) && Number.isInteger(n) && n >= 0 && n <= maxPoints(id)));
