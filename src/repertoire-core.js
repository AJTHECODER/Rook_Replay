// The opening repertoire's positions and practice cards, shared by the repertoire page and today's practice.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';

export const DAY = 86400000, BOXES = [0, 1, 3, 7, 14, 30, 60]; // days until the next practice, by box

export function replay(moves) {
  const pos = Chess.default(), out = [pos.clone()], sans = [];
  for (const u of moves) { const m = parseUci(u); if (!m) break; const n = normalizeMove(pos, m); if (!pos.isLegal(n)) break; sans.push(makeSan(pos, n)); pos.play(n); out.push(pos.clone()); }
  return { positions: out, sans };
}
export const keyOf = (color, pos) => color + ':' + makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
// Every position in the lines of repertoire R where it's my move, with my answer.
export function answersIn(R, color) {
  const map = new Map();
  for (const line of R[color] || []) {
    const { positions } = replay(line.moves);
    for (let i = 0; i < line.moves.length && positions[i]; i++) {
      if (positions[i].turn !== color) continue;
      const k = keyOf(color, positions[i]);
      if (!map.has(k)) map.set(k, { answer: line.moves[i], prefix: line.moves.slice(0, i), name: line.name });
    }
  }
  return map;
}
// The card after an answer: right first time moves it up a box, anything else starts it again. Practised before its day and
// right: it stays as it is, because remembering it after a minute doesn't show that it is learned.
export function nextCardState(card, right) {
  if (right && card && card.due > Date.now()) return card;
  const box = right ? Math.min(BOXES.length - 1, ((card && card.box) || 0) + 1) : 0;
  return { box, due: Date.now() + BOXES[box] * DAY };
}
