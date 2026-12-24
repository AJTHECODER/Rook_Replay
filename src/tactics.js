// Spotting the tactic in a move, for the "why" explanations in game review (a Pro feature):
// checkmate, forks, pins, skewers, discovered attacks and winning undefended pieces.
import { attacks, ray, between } from 'chessops/attacks';
import { opposite, makeSquare } from 'chessops/util';
import { pieceValue } from './sacrifice.js';

const NAME = { pawn: 'pawn', knight: 'knight', bishop: 'bishop', rook: 'rook', queen: 'queen', king: 'king' };
const val = role => role === 'king' ? 100 : pieceValue(role);
const listNames = arr => arr.length === 1 ? arr[0] : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];

function defended(board, sq, color) {
  for (const from of board[color]) {
    if (from === sq) continue;
    if (attacks(board.get(from), from, board.occupied).has(sq)) return true;
  }
  return false;
}

// What does `move` (in `before`) do? Returns { kind, text } or null. `text` reads after the move's name, e.g.
// "Nf7+ — a fork: it attacks the king and the rook on h8."
export function describeTactic(before, move) {
  if (!move) return null;
  const drop = move.from === undefined; // Crazyhouse: a piece from the hand put on an empty square
  if (drop && !move.role) return null;
  const me = before.turn, them = opposite(me);
  const captured = drop ? null : before.board.get(move.to);
  const after = before.clone(); after.play(move);
  if (after.isCheckmate()) return { kind: 'mate', text: 'checkmate' };
  const p = after.board.get(move.to); if (!p) return null;
  const board = after.board, occ = board.occupied;
  const hits = [...attacks(p, move.to, occ).intersect(board[them])].map(sq => ({ sq, pc: board.get(sq) }));
  const check = after.isCheck();
  const pName = (x, sq) => x.role === 'king' ? 'the king' : `the ${NAME[x.role]} on ${makeSquare(sq)}`;

  // Fork: two or more targets that are worth more than the attacker, undefended, or the king.
  const targets = hits.filter(h => h.pc.role === 'king' || (h.pc.role !== 'pawn' && (val(h.pc.role) > val(p.role) || !defended(board, h.sq, them))));
  if (targets.length >= 2 && targets.some(h => h.pc.role !== 'king')) {
    targets.sort((a, b) => val(b.pc.role) - val(a.pc.role));
    return { kind: 'fork', text: `a ${p.role === 'knight' ? 'knight ' : ''}fork: it attacks ${listNames(targets.slice(0, 3).map(h => pName(h.pc, h.sq)))} at once` };
  }

  // Pins and skewers (long-range pieces only).
  if (['bishop', 'rook', 'queen'].includes(p.role)) {
    for (const h of hits) {
      const xr = attacks(p, move.to, occ.without(h.sq)).diff(attacks(p, move.to, occ)).intersect(board[them]).intersect(ray(move.to, h.sq));
      for (const b of xr) {
        if (!between(move.to, b).has(h.sq)) continue;
        const back = board.get(b);
        if (back.role === 'king' && h.pc.role !== 'pawn') return { kind: 'pin', text: `a pin: ${pName(h.pc, h.sq)} can’t ${after.dests(h.sq).isEmpty() ? 'move' : 'leave the line'}, because the king is behind it` }; // it may still go along the line, or take the attacker
        if (h.pc.role !== 'king' && val(back.role) > val(h.pc.role) && h.pc.role !== 'pawn') return { kind: 'pin', text: `a pin: ${pName(h.pc, h.sq)} is stuck in front of ${pName(back, b)}` };
        if ((h.pc.role === 'king' || val(h.pc.role) > val(back.role)) && back.role !== 'pawn') return { kind: 'skewer', text: `a skewer: ${pName(h.pc, h.sq)} has to move, and then ${pName(back, b)} behind it is lost` };
      }
    }
  }

  // Discovered attack: moving this piece opens a line for another one (a drop never opens a line).
  if (!drop) for (const from of board[me]) {
    if (from === move.to) continue;
    const s = board.get(from); if (!['bishop', 'rook', 'queen'].includes(s.role)) continue;
    const was = attacks(s, from, before.board.occupied), now = attacks(s, from, occ);
    for (const sq of now.diff(was).intersect(board[them])) {
      const t = board.get(sq);
      if (t.role === 'king') return { kind: 'discovered', text: `a discovered check from the ${NAME[s.role]} on ${makeSquare(from)}` };
      if (val(t.role) >= 5 || (val(t.role) >= 3 && !defended(board, sq, them))) return { kind: 'discovered', text: `a discovered attack: the ${NAME[s.role]} on ${makeSquare(from)} now hits ${pName(t, sq)}` };
    }
  }

  // Taking something for free.
  if (captured && captured.color === them && captured.role !== 'pawn' && !defended(after.board, move.to, them)) {
    return { kind: 'free', text: `it wins the ${NAME[captured.role]} on ${makeSquare(move.to)} for free (nothing can take back)` };
  }
  if (captured && captured.color === them && val(captured.role) > val(p.role) + 1) {
    return { kind: 'trade', text: `it wins material: the ${NAME[p.role]} takes the ${NAME[captured.role]}` };
  }
  // A drop with check (Crazyhouse): say so, even when it attacks nothing else.
  if (drop && check) return { kind: 'check', text: `dropping a ${NAME[p.role]} with check, so the king has to move` };
  // Attacking an undefended piece with check.
  if (check) {
    const free = hits.find(h => h.pc.role !== 'king' && h.pc.role !== 'pawn' && !defended(board, h.sq, them));
    if (free) return { kind: 'fork', text: `a check that also attacks ${pName(free.pc, free.sq)}, which has no defender` };
  }
  return null;
}
