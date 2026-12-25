// Mistake cards: the rules for turning a player's own mistakes into cards that come back (My mistakes, Today's practice).
// Used by the game review (which mistakes are fair to ask about), by the pages and by the server (when they come back).
export const CARDS_A_DAY = 3;     // on all pages together, so a break never ends in a pile
export const CARD_DAYS = [1, 7, 30]; // a new or missed card comes back the next day; right: after a week; right again: after a month
export const LEARNED = 5;         // the box of a card that was right all three times

// What an answer does to a card: its next box, and in how many days it comes back (0: never, it is learned).
// Boxes 3 and 4 are from before there were three steps.
export function answered(box, ok) {
  if (!ok) return { box: 0, days: CARD_DAYS[0] };
  return box + 1 < CARD_DAYS.length ? { box: box + 1, days: CARD_DAYS[box + 1] } : { box: LEARNED, days: 0 };
}

// Which moves are right in a position, or null if there is no clear answer to ask for.
// lines: Stockfish's best three moves, best first: { uci, w: winning chances in percent, mate: moves to mate, if any }.
// played: the move from the game. A move a little worse than the best would be marked wrong for no good reason, so
// a position with such a move, or with more than two good ones, isn't used.
export const AS_GOOD = 4, WORSE = 10;
export function clearAnswer(lines, played) {
  const best = lines[0];
  if (!best || best.uci === played) return null;
  if (best.mate === 1) return { best: best.uci, alts: [] }; // the card asks for checkmate, and every checkmate counts
  const drop = l => best.w - l.w, good = lines.filter(l => drop(l) <= AS_GOOD);
  if (good.length > 2 || good.some(l => l.uci === played) || lines.some(l => drop(l) > AS_GOOD && drop(l) < WORSE)) return null;
  return { best: best.uci, alts: good.slice(1).map(l => l.uci) };
}

// ---------------------------------------------------------------- words
export const cardQuestion = (m, color) => /#$/.test(m.bestSan || '') ? `You missed a checkmate in one move here. Find it for ${color}.` : `You went wrong here in your game. Find a better move for ${color}.`;
export const inDays = n => n <= 1 ? 'tomorrow' : n === 7 ? 'in a week' : n === 30 ? 'in a month' : `in ${n} days`;
export const comesBack = r => r.learned ? 'Right all three times: this one is learned. 🎓' : `This one comes back ${inDays(r.days)}.`;
