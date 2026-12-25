// Rivals (/rivals?u=<friend>): what two friends' finished games add up to, seen by one of them.
// Nothing is saved for this: it is worked out from online_games each time, so games from before the page count too.
// games: oldest first, each { id, white, result, termination, plies, t }; white: whether this player had White.
export const outcome = g => (g.result === '1/2-1/2' ? 'draw' : (g.result === '1-0') === g.white ? 'win' : 'loss');

export function rivalry(games) {
  const n = { win: 0, draw: 0, loss: 0 };
  let run = 0, longest = 0, last = null;
  for (const g of games) {
    last = outcome(g); n[last]++;
    run = last === 'win' ? run + 1 : 0; // a draw ends a run too
    longest = Math.max(longest, run);
  }
  return { won: n.win, drawn: n.draw, lost: n.loss, last, run: { longest, now: run }, best: bestGame(games) };
}

// The best game, without an engine: the quickest checkmate. With no checkmate yet, the longest win (a short one may only be
// someone who had to go); with no win yet, the longest game, so there is something to be proud of for everybody.
// Games that stopped after a few moves are never picked, unless it was checkmate.
const REAL = 10; // half-moves
export function bestGame(games) {
  const wins = games.filter(g => outcome(g) === 'win'), mates = wins.filter(g => g.termination === 'Checkmate'), real = g => g.plies >= REAL;
  const top = (list, better) => list.reduce((a, b) => (a && !better(b, a) ? a : b), null);
  if (mates.length) return { ...top(mates, (a, b) => a.plies <= b.plies), why: 'mate' };
  if (wins.some(real)) return { ...top(wins, (a, b) => a.plies >= b.plies), why: 'win' };
  return games.some(real) ? { ...top(games, (a, b) => a.plies >= b.plies), why: 'long' } : null;
}
