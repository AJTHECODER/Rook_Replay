// The words of the puzzle to post (/admin/puzzle). Short sentences, the stakes first, and nothing that the engine
// has not confirmed: the facts come from tools/check-daily.mjs. A puzzle without facts gets words without a claim.
import { Chess, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';

export const SITE = 'https://checkblitz.com';
export const dayLink = key => `${SITE}/puzzles?day=${key}`;

// The puzzle as the solver sees it, after the other side's move, and its solution.
export function readPuzzle(pz, facts) {
  const pos = Chess.fromSetup(parseFen(pz.fen).unwrap()).unwrap(), last = normalizeMove(pos, parseUci(pz.moves[0]));
  pos.play(last);
  const start = pos.clone(), side = pos.turn, moves = [], sans = [];
  for (const u of pz.moves.slice(1)) { const m = normalizeMove(pos, parseUci(u)); sans.push(makeSan(pos, m)); moves.push(m); pos.play(m); }
  // From the solver's first move: "1.Qh7+ Kxh7 2.Rh3#", or "1...Qh2+ 2.Kxh2 Rh4#" for Black.
  const first = side === 'white' ? 0 : 1;
  const numbered = sans.map((s, i) => { const ply = i + first, n = (ply >> 1) + 1; return ply % 2 ? (i ? s : `${n}...${s}`) : `${n}.${s}`; });
  return { start, last, side, moves, line: numbered.join(' '), firstMove: sans[0], facts: facts && facts.id === pz.id ? facts : null };
}

const NAME = { white: 'White', black: 'Black' };
// Two short lines, for the picture and the text. Most puzzles have one winning move after a blunder, so that one has
// a few wordings, which take turns: the same words every day would look like the same post.
export function hook(p, key) {
  const f = p.facts || {}, me = NAME[p.side], other = NAME[p.side === 'white' ? 'black' : 'white'];
  if (f.mate) return f.blunder ? [`${other} just blundered.`, `Can you find the mate in ${f.mate}?`] : [`${me} has a mate in ${f.mate}.`, 'Can you find it?'];
  if (f.blunder && f.only) return [
    [`${other} just blundered.`, 'Only one move wins. Can you find it?'],
    [`${me} has one winning move.`, `Anything else lets ${other} escape.`],
    [`${other} just made a big mistake.`, `Can you punish it with ${me}?`],
    [`One move wins for ${me}.`, 'Every other move throws it away.'],
  ][Math.floor(Date.parse(key) / 86400000) % 4];
  if (f.blunder) return [`${other} just blundered.`, 'Can you find the best move?'];
  if (f.only) return [`Only one move wins for ${me}.`, 'Can you find it?'];
  if (f.hold) return [`${me} is in big trouble.`, 'Only one move saves the game.'];
  return [`${me} to move.`, 'Can you find the best move?'];
}
export function puzzleText(p, key) {
  const lines = hook(p, key), turn = `${NAME[p.side]} to move.`;
  return `${lines.join(' ')}\n\n${lines[0] === turn ? '' : turn + ' '}Write your answer in the comments.\nTry it on the board: ${dayLink(key)}\n\nThe answer comes tomorrow.`;
}
export function result(p) {
  const end = (p.facts || {}).end, me = NAME[p.side];
  if (end === 'checkmate') return 'That is checkmate.';
  if (end === 'winning') return `${me} is winning now.`;
  if (end === 'level') return 'Now the game is level.';
  if (end === 'draw') return 'The game ends in a draw.';
  return end ? `${me} ends up ${end}.` : '';
}
// p: yesterday's puzzle. key: the day this is posted, for the link to the new puzzle.
export const answerText = (p, key) => `Yesterday's answer: ${p.line}\n\n${[result(p), 'Did you find it?'].filter(Boolean).join(' ')}\n\nTry today's puzzle: ${dayLink(key)}`;
