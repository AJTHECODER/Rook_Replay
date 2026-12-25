// "Win the won game" (/won-game) and "Save the draw" (/won-game?save): which position belongs to which day, and whether a
// game really won or saved it. Shared by the page (won-game.js) and the server (worker.js). The positions are in
// won-games.json and saved-draws.json, written and checked by tools/won-games.mjs and tools/saved-draws.mjs:
// one a day, 26 weeks and then again from the start, easier on Mondays and hardest on Sundays.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci, opposite } from 'chessops/util';
import GAMES from './won-games.json';
import DRAWS from './saved-draws.json';

const MONDAY = Date.UTC(2026, 11, 21) / 86400000;
export const weekday = day => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 is Monday
const rowOf = (list, day) => { const n = Date.parse(day + 'T00:00:00Z') / 86400000 - MONDAY; return list[((n % list.length) + list.length) % list.length]; };
// day: "2026-12-25". length: how many moves Stockfish needs against itself.
export function wonGameOf(day) { const [fen, length] = rowOf(GAMES, day); return { fen, length }; }
// played: the move of the real game, like "e2e4", which lost.
export function savedDrawOf(day) { const [fen, played] = rowOf(DRAWS, day); return { fen, played }; }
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

// Save the draw: after this many moves of the player Stockfish may offer a draw. It does when it sees nothing better for a
// while (cps: how good each of the player's moves was for the player), so nobody has to shuffle about for 50 moves.
export const HOLD = 12;
const longEnough = (pos, held) => held >= HOLD && pos.halfmoves >= 10;
export function offersDraw(pos, cps) {
  if (!longEnough(pos, cps.length)) return false;
  return cps.slice(-5).every(cp => Math.abs(cp) <= 25) || (pos.halfmoves >= 40 && cps.slice(-5).every(cp => cp > -150));
}
// Do these moves save that day's position? Answers how many moves the player made, or 0. Winning it counts too.
export function savedIn(day, moves) {
  try {
    const pos = setup(savedDrawOf(day).fen), me = pos.turn, seen = new Map([[keyOf(pos), 1]]), n = Math.ceil(moves.length / 2);
    for (const [i, u] of moves.entries()) {
      const m = normalizeMove(pos, parseUci(u)); if (!pos.isLegal(m)) return 0;
      pos.play(m); seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
      const end = ending(pos, me, seen);
      if (end) return (end.won || end.why !== 'checkmate') && i === moves.length - 1 ? n : 0;
    }
    return moves.length % 2 && longEnough(pos, n) ? n : 0; // a draw that Stockfish offered
  } catch (e) {}
  return 0;
}

const WORTH = [['queen', 9], ['rook', 5], ['bishop', 3], ['knight', 3], ['pawn', 1]], COUNT = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
// What the player has more of, in words: "a rook and two pawns up", "a queen for a rook up".
export function aheadText(pos, me) {
  const more = WORTH.map(([role]) => [role, pos.board.pieces(me, role).size() - pos.board.pieces(opposite(me), role).size()]);
  const words = list => list.map(([role, n]) => `${COUNT[Math.abs(n)]} ${role}${Math.abs(n) > 1 ? 's' : ''}`).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const up = more.filter(x => x[1] > 0), down = more.filter(x => x[1] < 0);
  if (!up.length) return `You are ${words(down)} down`;
  return down.length ? `You have ${words(up)} for ${words(down)}` : `You are ${words(up)} up`;
}
