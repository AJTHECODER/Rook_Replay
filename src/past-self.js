// "Play your past self" (/legends/you): a bot made from a player's own saved games. It opens with the moves they made then, and
// plays at about the strength their results of that time point to. No AI service: counting, and the bots of the site.
// The Worker cuts the games into times (pastRanges) and sends them; the browser turns each time into a bot (pastSelf).
import { parseUci } from 'chessops/util';
import { Chess, normalizeMove } from 'chessops/chess';
import { makeSan } from 'chessops/san';
import { bookKey } from './legends.js';
import { estimate, newRecord, validRecord } from './elo-find.js';

export const PAST_MIN = 5;         // normal games needed before there is a past self
export const PAST_PLIES = 30;      // your own moves are remembered for the first 15 moves
export const PAST_MIN_PLIES = 10;  // shorter games don't count
export const PAST_LEVEL = [100, 2400];
export const PAST = {
  start: { name: 'When you started', bot: 'You, when you started' },
  half: { name: 'Halfway', bot: 'You, halfway to today' },
  now: { name: 'You today', bot: 'You, today' },
};

// Which of a player's n games (oldest first) make which past self: { who, from, n }. They never share a game.
export function pastRanges(n) {
  if (n < PAST_MIN) return [];
  if (n < 2 * PAST_MIN) return [{ who: 'now', from: 0, n }];
  const first = Math.min(20, Math.floor(n / 2)), last = Math.min(30, n - first);
  return [{ who: 'start', from: 0, n: first }, ...(n >= 80 ? [{ who: 'half', from: Math.floor(n / 2) - 10, n: 20 }] : []), { who: 'now', from: n - last, n: last }];
}

// How strong the player was, on the scale of the bots. games: [{ result, level, aided, find }]; level: the bot's, null against a person.
// Games won with hints or take-backs say too much, so they only count when there is hardly anything else.
export function pastLevel(games) {
  const known = games.filter(g => g.level), fair = known.filter(g => !g.aided), use = fair.length >= 3 ? fair : known;
  if (!use.length) return 800; // only games against friends, whose strength isn't known
  // Before the results: about as strong as the bots they picked. Beginners also try the strongest ones, so those say little.
  const mean = use.reduce((a, g) => a + Math.min(1400, g.level), 0) / use.length;
  const list = use.map(g => ({ result: g.result, find: validRecord(g.find) ? g.find : { ...newRecord(g.level), lv: g.level, k: 1 } }));
  const { elo } = estimate(list, { mean, sd: 400 }, list.length);
  return Math.max(PAST_LEVEL[0], Math.min(PAST_LEVEL[1], Math.round(elo / 100) * 100));
}

// The player's own moves: position -> { move (SAN): how often }.
export function pastBook(games) {
  const book = new Map();
  for (const g of games) {
    const pos = Chess.default();
    for (const uci of g.moves.split(' ').slice(0, PAST_PLIES)) {
      const raw = parseUci(uci), m = raw && normalizeMove(pos, raw);
      if (!m || !pos.isLegal(m)) break;
      if (pos.turn === g.color) {
        const key = bookKey(pos), san = makeSan(pos, m), at = book.get(key) || book.set(key, {}).get(key);
        at[san] = (at[san] || 0) + 1;
      }
      pos.play(m);
    }
  }
  return book;
}
// A move they made in this position (SAN), as often as they made it. null when they never had it.
export function pastMove(book, pos, ply, rnd = Math.random) {
  const at = ply < PAST_PLIES && book.get(bookKey(pos));
  if (!at) return null;
  const moves = Object.entries(at);
  let r = rnd() * moves.reduce((a, m) => a + m[1], 0);
  for (const [san, n] of moves) { r -= n; if (r <= 0) return san; }
  return moves[0][0];
}
// Their usual move after these ones, or null.
export function habit(book, moves) {
  const pos = Chess.default();
  for (const uci of moves) pos.play(parseUci(uci));
  const at = book.get(bookKey(pos));
  return at ? Object.entries(at).sort((a, b) => b[1] - a[1])[0][0] : null;
}

// One of the times the Worker sent -> the bot.
export const pastSelf = s => ({ ...s, ...PAST[s.who], level: pastLevel(s.games), book: pastBook(s.games) });

// "3 to 9 December 2026"
export function pastDates(from, to, lang = 'en-GB') {
  const a = new Date(from), b = new Date(to), day = (d, o) => d.toLocaleDateString(lang, o);
  const full = { day: 'numeric', month: 'long', year: 'numeric' }, end = day(b, full);
  if (day(a, full) === end) return end;
  if (a.getFullYear() !== b.getFullYear()) return `${day(a, full)} to ${end}`;
  return `${day(a, a.getMonth() === b.getMonth() ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} to ${end}`;
}

// { member, games, selves, met }. games: how many of the player's games count; met: { start: { win, draw, loss }, ... }.
export async function loadPast() {
  const r = await fetch('/api/past-self', { credentials: 'same-origin' });
  if (r.status === 401) return { member: false, games: 0, selves: [], met: {} };
  if (!r.ok) throw new Error('Something went wrong on the server.');
  const j = await r.json();
  return { member: true, games: j.games, met: j.met, selves: j.selves.map(pastSelf) };
}
