// "Ask your coach": what the player did in their own games. Labels come from finished game reviews (counted by countReview in src/app.js),
// castling, captures and the like from the moves themselves. Everything here only counts; src/ask-coach.js shows the answers.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseUci } from 'chessops/util';
import { score } from './ask-coach-core.js';

export const LABELS = {
  brilliant: ['brilliant move', 'A move that gives up material and is still one of the best.'], great: ['great move', 'The only good move in the position, or nearly.'],
  speculative: ['speculative move', 'A gamble that sets the other side a real problem.'], best: ['best move', 'The move Stockfish would play.'],
  excellent: ['excellent move', 'Almost as good as the best move.'], good: ['good move', 'Fine, but there was something a little better.'],
  book: ['book move', 'A known opening move.'], forced: ['forced move', 'The only legal move.'],
  inaccuracy: ['inaccuracy', 'A move that made the position a little worse.', 'inaccuracies'], mistake: ['mistake', 'A move that made the position clearly worse.'],
  miss: ['miss', 'A chance to win something that you let go.', 'misses'], blunder: ['blunder', 'A move that threw a lot away.'],
};
export const labelWords = (k, n) => (n === 1 ? LABELS[k][0] : LABELS[k][2] || LABELS[k][0] + 's');
const KNOWN_BEFORE = ['brilliant', 'great']; // the only labels kept for games reviewed before all of them were
const knows = (g, k) => !!g.lab && (g.lab.all || KNOWN_BEFORE.includes(k));
// { n, of: games these labels are known for, games: [{ game, n }] newest first }
export function labelled(games, kinds) {
  const known = games.filter(g => kinds.every(k => knows(g, k))), of = g => kinds.reduce((a, k) => a + (g.lab[k] | 0), 0);
  const found = known.map(game => ({ game, n: of(game) })).filter(x => x.n).sort((a, b) => b.game.t - a.game.t);
  return { n: found.reduce((a, x) => a + x.n, 0), of: known.length, each: Object.fromEntries(kinds.map(k => [k, known.reduce((a, g) => a + (g.lab[k] | 0), 0)])), games: found };
}

// ------------------------------------------------------------ castling, captures, checks...
const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, LETTER = Object.fromEntries(Object.entries(NAMES).map(([a, b]) => [b, a]));
export const pieceName = (p, n) => NAMES[p] + (n === 1 ? '' : 's');
const none = () => ({ p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 });
// One game of normal chess: moves as "e2e4 e7e5", from: the first half-move that belongs to it.
export function facts({ moves, color, from = 0 }) {
  const pos = Chess.default(), out = { moves: 0, castle: 0, long: 0, takes: none(), lost: none(), check: 0, promote: 0, passant: 0, moved: none() };
  moves.split(' ').forEach((u, i) => {
    if (out.bad) return;
    const parsed = parseUci(u), m = parsed && normalizeMove(pos, parsed), piece = m && 'from' in m && pos.board.get(m.from);
    if (!piece || piece.color !== pos.turn) { out.bad = true; return; }
    const target = pos.board.get(m.to), castles = piece.role === 'king' && !!target && target.color === piece.color, passant = piece.role === 'pawn' && !target && (m.to - m.from) % 8 !== 0;
    const taken = passant ? 'p' : target && !castles ? LETTER[target.role] : null, own = piece.color === color;
    pos.play(m);
    if (i < from) return;
    if (!own) { if (taken) out.lost[taken]++; return; }
    out.moves++; out.moved[LETTER[piece.role]]++;
    if (castles) { out.castle++; if (m.to < m.from) out.long++; }
    if (taken) out.takes[taken]++;
    if (passant) out.passant++;
    if (m.promotion) out.promote++;
    if (pos.isCheck()) out.check++;
  });
  return out;
}
export function addFacts(list) {
  const sum = { games: 0, moves: 0, castle: 0, long: 0, takes: none(), lost: none(), check: 0, promote: 0, passant: 0, moved: none() };
  for (const f of list) {
    if (f.bad) continue; // moves that can't be read: not counted at all
    sum.games++;
    for (const k of ['moves', 'castle', 'long', 'check', 'promote', 'passant']) sum[k] += f[k];
    for (const k of ['takes', 'lost', 'moved']) for (const p in f[k]) sum[k][p] += f[k][p];
  }
  return sum;
}
export const all = by => Object.values(by).reduce((a, b) => a + b, 0);

// ------------------------------------------------------------ games in a row, endings, opponents
const oldFirst = games => [...games].sort((a, b) => a.t - b.t || a.id - b.id);
export function streaks(games) {
  const run = ok => { let n = 0, best = 0, end = null; for (const g of oldFirst(games)) { n = ok(g) ? n + 1 : 0; if (n > best) { best = n; end = g; } } return { best, now: n, end }; };
  return { win: run(g => g.result === 'win'), safe: run(g => g.result !== 'loss'), loss: run(g => g.result === 'loss') };
}
const ending = g => (/^time( out)?$/i.test(g.end || '') ? 'Time ran out' : g.end || 'Not saved');
export function endings(games) {
  const by = new Map();
  for (const g of games) { const k = ending(g); if (!by.has(k)) by.set(k, []); by.get(k).push(g); }
  return [...by].map(([name, list]) => ({ name, ...score(list) })).sort((a, b) => b.n - a.n);
}
export function groups(games, key) {
  const by = new Map();
  for (const g of games) { const k = key(g); if (!k) continue; if (!by.has(k)) by.set(k, []); by.get(k).push(g); }
  return [...by].map(([name, list]) => ({ name, games: list, ...score(list) })).sort((a, b) => b.n - a.n);
}
// "3+2" is blitz: the time for a game of 40 moves.
export function speed(tc) {
  const m = /^(\d+(?:\.\d+)?)\+(\d+)$/.exec(tc || ''); if (!m) return null;
  const t = +m[1] + m[2] * 40 / 60; return t < 3 ? 'bullet' : t < 8 ? 'blitz' : t < 25 ? 'rapid' : 'classical';
}
// The first moves, with White and against the first moves of White. sans(game): its moves as players write them.
export function firstMoves(games, sans) {
  const list = games.filter(g => g.opens).map(g => ({ g, s: sans(g) }));
  const tell = (rows, of) => { const by = new Map(); for (const { g, s } of rows) by.set(s[of], (by.get(s[of]) || 0) + 1); return { n: rows.length, moves: [...by].map(([san, n]) => ({ san, n })).sort((a, b) => b.n - a.n).slice(0, 3) }; };
  const black = list.filter(x => x.g.color === 'black' && x.s.length > 1), after = [...new Set(black.map(x => x.s[0]))];
  return { white: tell(list.filter(x => x.g.color === 'white' && x.s.length), 0), black: after.map(san => ({ after: san, ...tell(black.filter(x => x.s[0] === san), 1) })).sort((a, b) => b.n - a.n).slice(0, 3) };
}

// ------------------------------------------------------------ only some of the games ("as White", "in my last 10 games", "against Stockfish 800")
const flat = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const hasWords = (name, words) => { const have = flat(name).split(' '); return words.every(w => have.includes(w)); };
export function only(games, o, nameOf) {
  if (!o) return games;
  let list = games.filter(g => (!o.color || g.color === o.color) && (!o.vs || g.friend === (o.vs === 'friends')) && (!o.speed || speed(g.tc) === o.speed) && (!o.variant || g.variant === o.variant || g.variant === o.variant + '960')
    && (!o.against || hasWords(g.against, o.against)) && (!o.open || (g.opens && hasWords((nameOf(g) || '').replace(/defence/gi, 'defense'), o.open))));
  if (o.last) list = [...list].sort((a, b) => b.t - a.t || b.id - a.id).slice(0, o.last);
  return list;
}
