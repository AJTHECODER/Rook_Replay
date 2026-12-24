// Bots in the style of three great players (/legends): Mikhail Tal, José Raúl Capablanca and Paul Morphy.
// A legend is about as strong as the normal bot of the same level: it goes wrong about as often and as badly
// (pickHumanMove in src/weak-play.js). What changes is which move it picks among the equally good, or equally bad, ones: its "taste".
// In the opening it plays what the real player played, from their own games (src/legend-openings.json).
import { attacks, kingAttacks } from 'chessops/attacks';
import { makeFen } from 'chessops/fen';
import { hangingMap } from './sacrifice.js';
import { pickHumanMove } from './weak-play.js';

// Facts: en.wikipedia.org/wiki/Mikhail_Tal, /José_Raúl_Capablanca and /Paul_Morphy (read December 2026).
export const LEGENDS = {
  tal: { name: 'Mikhail Tal', bot: 'Tal bot', style: 'Attacks and sacrifices', text: 'Gives up pieces to get at your king. Stay calm and count.',
    fact: 'Born in Riga, Latvia. World champion in 1960, at 23.' },
  capablanca: { name: 'José Raúl Capablanca', bot: 'Capablanca bot', style: 'Trades into endgames', text: 'Swaps the pieces off and wins the simple position.',
    fact: 'Born in Havana, Cuba. World champion from 1921 to 1927.' },
  morphy: { name: 'Paul Morphy', bot: 'Morphy bot', style: 'Fast and open', text: 'Brings every piece out quickly and opens lines.',
    fact: 'Born in New Orleans, USA. The best player of the late 1850s.' },
};
export const LEVELS = [200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000];
// The legend and level picked last, in this browser. A new player starts low, at a level most people can beat.
const KEY = 'cb-legend';
export function savedLegend() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && LEGENDS[v.id] && LEVELS.includes(v.level)) return { id: v.id, level: v.level }; } catch (e) {}
  return { id: 'tal', level: 600 };
}
export function saveLegend(id, level) { try { localStorage.setItem(KEY, JSON.stringify({ id, level })); } catch (e) {} }

// ---------------------------------------------------------------- openings
export const BOOK_PLIES = 16;
export const bookKey = pos => makeFen(pos.toSetup()).split(' ').slice(0, 3).join(' ');
// A move the real player made in this position (SAN), as often as they made it. null when they never had it.
export function legendBookMove(book, id, pos, ply, rnd = Math.random) {
  const entry = ply < BOOK_PLIES && book && book[id] && book[id].pos[bookKey(pos)];
  if (!entry) return null;
  const moves = entry.split(' ').map(x => x.split(':'));
  let r = rnd() * moves.reduce((a, m) => a + +m[1], 0);
  for (const [san, n] of moves) { r -= +n; if (r <= 0) return san; }
  return moves[0][0];
}

// ---------------------------------------------------------------- taste
const V = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
const other = c => (c === 'white' ? 'black' : 'white');
const file = s => s & 7, rank = s => s >> 3;
const away = (a, b) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)));
// How many pieces look at the squares around a king.
function pressure(board, color, king) {
  const zone = kingAttacks(king).with(king);
  let n = 0;
  for (const s of board[color]) { const p = board.get(s); if (p.role !== 'pawn' && p.role !== 'king' && attacks(p, s, board.occupied).intersects(zone)) n++; }
  return n;
}
const pawnsOn = (board, color, f) => [...board.pieces(color, 'pawn')].filter(s => file(s) === f).length;
// Pawns with no friendly pawn beside them, or one in front of the other.
function weakPawns(board, color) {
  let n = 0;
  for (let f = 0; f < 8; f++) {
    const k = pawnsOn(board, color, f);
    if (k) n += k - 1 + (!(f && pawnsOn(board, color, f - 1)) && !(f < 7 && pawnsOn(board, color, f + 1)) ? 1 : 0);
  }
  return n;
}
const undeveloped = (board, color) => [...board[color]].filter(s => { const p = board.get(s); return (p.role === 'knight' || p.role === 'bishop') && rank(s) === (color === 'white' ? 0 : 7); }).length;

// Offered trades: pieces of the same kind that can take each other. Queens count double.
function standoffs(board) {
  let n = 0;
  for (const role of ['queen', 'rook', 'bishop', 'knight']) for (const s of board.pieces('white', role)) if (attacks({ role, color: 'white' }, s, board.occupied).intersects(board.pieces('black', role))) n += role === 'queen' ? 2 : 1;
  return n;
}
// What a move is about. gives: how much material it offers (pawns), after counting what it takes.
export function describe(pos, move) {
  const me = pos.turn, opp = other(me), p = pos.board.get(move.from), t = pos.board.get(move.to);
  const castle = p.role === 'king' && (Math.abs(file(move.to) - file(move.from)) > 1 || !!t && t.color === me);
  const takes = t && t.color === opp ? t.role : p.role === 'pawn' && file(move.from) !== file(move.to) ? 'pawn' : null;
  const after = pos.clone(); after.play(move);
  const before = Math.max(0, ...[...hangingMap(pos, me).values()].map(h => h.gain));
  const now = Math.max(0, ...[...hangingMap(after, me).values()].map(h => h.gain));
  const gives = now - (takes ? V[takes] : 0);
  // A trade: takes something worth about as much as the piece it uses, and the piece can be taken back (or takes back).
  const swap = !!takes && takes !== 'pawn' && Math.abs(V[takes] - V[p.role]) <= 1;
  return { me, opp, role: p.role, castle, takes, after, before, now, gives, swap, check: after.isCheck() };
}
export function taste(id, pos, move, score = 0) {
  const d = describe(pos, move), { me, opp, after } = d, board = after.board, early = pos.fullmoves <= 14;
  const king = board.kingOf(opp), won = after.isCheckmate();
  if (won) return 500;
  const meet = standoffs(board) - standoffs(pos.board);
  const press = king === undefined ? 0 : pressure(board, me, king) - pressure(pos.board, me, king);
  let b = 0;
  if (id === 'tal') {
    if (d.gives >= 1 && (d.now > d.before || d.takes)) b += d.gives >= 2 ? 110 : 45;
    if (d.gives >= 1 && king !== undefined && away(move.to, king) <= 2) b += 40;
    b += Math.max(-30, Math.min(60, press * 22));
    if (d.check) b += 30;
    if (d.role === 'pawn' && king !== undefined && Math.abs(file(move.to) - file(king)) <= 1 && !early) b += 18;
    if (d.swap) b -= d.takes === 'queen' ? 110 : 35;
    else b -= 30 * meet; // keeps the pieces on
    if (d.castle) b += 30;
  } else if (id === 'capablanca') {
    // Swapping is for equal or better positions: when worse, only a little.
    const k = score > -120 ? 1 : 0.4;
    if (d.swap) b += (d.takes === 'queen' ? 160 : 110) * k;
    else if (d.now <= d.before) b += 60 * meet * k; // offers a trade
    if (d.gives >= 1) b -= 70;
    if (d.check) b -= 10;
    b -= 22 * (weakPawns(board, me) - weakPawns(pos.board, me));
    if (d.role === 'king' && !d.castle && pos.board.occupied.diff(pos.board.pawn).size() <= 8) b += 6 * (Math.abs(rank(move.from) - 3.5) + Math.abs(file(move.from) - 3.5) - Math.abs(rank(move.to) - 3.5) - Math.abs(file(move.to) - 3.5));
    if (d.castle) b += 60;
  } else if (id === 'morphy') {
    const home = undeveloped(pos.board, me);
    if (early) {
      b += 55 * (home - undeveloped(board, me));
      if (d.castle) b += 80;
      if (home && !d.takes && !d.check && d.role !== 'pawn' && !d.castle && home === undeveloped(board, me)) b -= 35; // moving a piece twice
      if (d.role === 'pawn') b += file(move.to) === 3 || file(move.to) === 4 ? 25 : -20;
    }
    // Opening lines: fewer pawns in the middle, rooks and queen on open files.
    if (d.takes && d.role === 'pawn' || d.takes === 'pawn' && file(move.to) >= 2 && file(move.to) <= 5) b += 30;
    if (d.role === 'rook' && !pawnsOn(board, me, file(move.to)) && pawnsOn(pos.board, me, file(move.from))) b += 35;
    if (d.gives >= 1 && (d.now > d.before || d.takes)) b += home <= 2 ? 45 : 20;
    b += Math.max(-15, Math.min(36, press * 14));
    if (d.check) b += 15;
    if (d.swap && d.takes === 'queen') b -= 40;
  }
  return b;
}
// A taste costs points: with nothing extra these bots score well under half against the normal bot of their level. They go
// wrong a little less often to make up for it (measured at level 1000 with tools/elo/bots.mjs).
const EXTRA = { tal: 300, capablanca: 60, morphy: 130 };
// The bot's move among Stockfish's lines (see pickHumanMove). parse: uci -> move.
export function pickLegendMove(id, lines, legal, elo, pos, parse, obvious, hangs, rnd = Math.random) {
  const top = lines[0] && lines[0].score ? (lines[0].score.type === 'mate' ? (lines[0].score.value > 0 ? 2000 : -2000) : lines[0].score.value) : 0;
  const cache = new Map();
  const like = uci => { if (!cache.has(uci)) { const m = parse(uci); cache.set(uci, m ? taste(id, pos, m, top) : 0); } return cache.get(uci); };
  return pickHumanMove(lines, legal, elo + (EXTRA[id] || 0), obvious, hangs, like, rnd);
}
