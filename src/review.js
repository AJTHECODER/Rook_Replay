// Game review maths: win chances, move classification and accuracy (Lichess/Chess.com-style).

// Win chance (0–100) for the side to move, from an engine score {type: 'cp'|'mate', value}.
export function winPct(score) {
  if (!score) return 50;
  if (score.type === 'mate') return score.value > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.value)) - 1);
}

export const CLASSES = {
  brilliant:  { label: 'Brilliant',  sym: '!!', color: '#b79cff' },
  great:      { label: 'Great',      sym: '!',  color: '#5fc9e8' },
  speculative: { label: 'Speculative', sym: '🎲', color: '#f29fc8' },
  best:       { label: 'Best',       sym: '★',  color: '#45c49a' },
  excellent:  { label: 'Excellent',  sym: '✓',  color: '#8ddcb4' },
  good:       { label: 'Good',       sym: '👍', color: '#c3e6c9' },
  book:       { label: 'Book',       sym: '📖', color: '#dcb98a' },
  forced:     { label: 'Forced',     sym: '→',  color: '#bccad3' },
  inaccuracy: { label: 'Inaccuracy', sym: '?!', color: '#ffdd70' },
  mistake:    { label: 'Mistake',    sym: '?',  color: '#ffad5c' },
  miss:       { label: 'Miss',       sym: '✕',  color: '#ff9a94' },
  blunder:    { label: 'Blunder',    sym: '??', color: '#ff6b55' },
};
export const CLASS_ORDER = ['brilliant', 'great', 'speculative', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder'];
// Good and bad move labels (book, forced and speculative moves are neither).
export const GOOD_CLASSES = ['brilliant', 'great', 'best', 'excellent', 'good'];
export const BAD_CLASSES = ['inaccuracy', 'mistake', 'miss', 'blunder'];

export function moveAccuracy(loss) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}

// m: { forced, book, isBest, wBest, wAfter, wSecond (or null), sacrifice, forcesMate, allowBrilliant, chance }
// sets: { wIfMissed, obvious } what the move asks of the opponent (null when unknown), see speculative() below.
// forced: it was the only legal move. chance: the opponent had just made a mistake or blunder (or a forced mate
// was there), so a bad move here means failing to punish it rather than spoiling your own position.
export function classify(m) {
  if (m.forced) return { cls: 'forced', loss: 0 };
  if (m.book) return { cls: 'book', loss: 0 };
  const loss = Math.max(0, m.wBest - m.wAfter);
  let cls;
  if (m.isBest) cls = 'best';
  else if (loss <= 2) cls = 'excellent';
  else if (loss <= 5) cls = 'good';
  else if (loss <= 10) cls = 'inaccuracy';
  else if (loss <= 20) cls = 'mistake';
  else cls = 'blunder';
  // Already totally winning (or lost) and still so: don't punish small slips. Walking into a forced mate isn't one (allowsMate).
  if (!m.allowsMate && (cls === 'inaccuracy' || cls === 'mistake') && ((m.wBest >= 97 && m.wAfter >= 90) || (m.wBest <= 10 && m.wAfter <= 3))) cls = 'good';
  // Brilliant: a real sacrifice (material left en prise or given up) on a best or near-best move,
  // leaving you no worse, when you weren't already totally winning anyway.
  if ((cls === 'best' || (cls === 'excellent' && loss <= 1.5)) && m.allowBrilliant && m.sacrifice && m.wAfter >= 45 && (m.wBest <= 97 || m.forcesMate)) cls = 'brilliant';
  else if (cls === 'best' && m.wSecond != null && m.wBest - m.wSecond >= 15 && m.wAfter >= 30) cls = 'great';
  if (speculative(m, cls, loss)) cls = 'speculative';
  // Miss: a big chance was there and you let it go, without ending up worse than before it came.
  if ((cls === 'mistake' || cls === 'blunder') && m.chance) cls = 'miss';
  return { cls, loss };
}

// Speculative: a gamble that sets a real problem. It isn't the engine's choice and it does cost something (some
// winning chances, or material given up), but it keeps you in the game and the opponent has exactly one good
// answer, which isn't an obvious one. If they miss it, you are clearly better off than after the best move.
function speculative(m, cls, loss) {
  if (!m.sets || m.sets.wIfMissed == null || m.sets.obvious) return false;
  if (!['excellent', 'good', 'inaccuracy'].includes(cls) || !(loss >= 2 || m.sacrifice)) return false;
  // Limits set on 48 games (3,800 moves): about one game in eight has such a move.
  return m.wAfter >= 30 && m.wBest <= 92 && m.sets.wIfMissed - m.wAfter >= 10 && m.sets.wIfMissed - m.wBest >= 5;
}
