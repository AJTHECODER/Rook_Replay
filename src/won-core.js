// "Win the won game" (/won-game): which position belongs to which day, and whether a game really won it. Shared by the page
// (won-game.js) and the server (worker.js). The positions are in won-games.json, written and checked by tools/won-games.mjs:
// one a day, 26 weeks and then again from the start, easier on Mondays and hardest on Sundays.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci, opposite } from 'chessops/util';
import GAMES from './won-games.json';

const MONDAY = Date.UTC(2026, 11, 21) / 86400000;
export const weekday = day => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 is Monday
// day: "2026-12-25". length: how many moves Stockfish needs against itself.
export function wonGameOf(day) {
  const n = Date.parse(day + 'T00:00:00Z') / 86400000 - MONDAY, [fen, length] = GAMES[((n % GAMES.length) + GAMES.length) % GAMES.length];
  return { fen, length };
}
export const setup = fen => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
export const keyOf = pos => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');

// How a position ends the game for the player `me`, or null. seen: how often each position came up (keyOf).
export function ending(pos, me, seen) {
  if (pos.isCheckmate()) return { won: pos.turn !== me, why: 'checkmate' };
  if (pos.isStalemate()) return { won: false, why: 'stalemate' };
  if (pos.isInsufficientMaterial()) return { won: false, why: 'material' };
  if (seen.get(keyOf(pos)) >= 3) return { won: false, why: 'repetition' };
  if (pos.halfmoves >= 100) return { won: false, why: 'fifty' };
  return null;
}
// Do these moves (like "e2e4") win that day's position? Answers the number of moves the player needed, or 0.
export function wonIn(day, moves) {
  try {
    const pos = setup(wonGameOf(day).fen), me = pos.turn, seen = new Map([[keyOf(pos), 1]]);
    for (const [i, u] of moves.entries()) {
      const m = normalizeMove(pos, parseUci(u)); if (!pos.isLegal(m)) return 0;
      pos.play(m); seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
      const end = ending(pos, me, seen);
      if (end) return end.won && i === moves.length - 1 ? (moves.length + 1) / 2 : 0;
    }
  } catch (e) {}
  return 0;
}

const WORTH = [['queen', 9], ['rook', 5], ['bishop', 3], ['knight', 3], ['pawn', 1]], COUNT = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
// What the player has more of, in words: "a rook and two pawns up", "a queen for a rook up".
export function aheadText(pos, me) {
  const more = WORTH.map(([role]) => [role, pos.board.pieces(me, role).size() - pos.board.pieces(opposite(me), role).size()]);
  const words = list => list.map(([role, n]) => `${COUNT[Math.abs(n)]} ${role}${Math.abs(n) > 1 ? 's' : ''}`).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const up = more.filter(x => x[1] > 0), down = more.filter(x => x[1] < 0);
  return down.length ? `You have ${words(up)} for ${words(down)}` : `You are ${words(up)} up`;
}
