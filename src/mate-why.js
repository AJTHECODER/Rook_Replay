// Says why a position is checkmate, from the board itself: who gives the check and what stops the king on each square.
import { attacks, kingAttacks } from 'chessops/attacks';
import { makeSquare, opposite } from 'chessops/util';

const and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
// { king, check, own, held, text }: square names. own: the king's own pieces are there. held: empty, and guarded.
export function why(pos) {
  const b = pos.board, us = pos.turn, them = opposite(us), k = b.kingOf(us), without = b.occupied.without(k);
  // The pieces that reach a square, looking through the king: it can't hide behind itself.
  const reach = (s, occ) => [...b[them]].filter(x => x !== s && attacks(b.get(x), x, occ).has(s));
  const checks = reach(k, b.occupied), c = checks[0], around = [...kingAttacks(k)], own = around.filter(s => b[us].has(s)), held = around.filter(s => !b[us].has(s));
  const name = s => `${b.getRole(s)} on ${makeSquare(s)}`, near = around.includes(c), helper = near && reach(c, without)[0];
  // Each square goes to one piece: the one that gives check if it can, otherwise the one that holds the most of them.
  const left = held.filter(s => s !== c), groups = [];
  const count = x => left.filter(s => reach(s, without).includes(x)).length;
  for (const x of [c, ...[...b[them]].sort((x, y) => count(y) - count(x))]) {
    const mine = left.filter(s => reach(s, without).includes(x)); if (!mine.length) continue;
    groups.push([x, mine]); mine.forEach(s => left.splice(left.indexOf(s), 1));
  }
  const squares = l => and(l.map(makeSquare).sort());
  // What one piece does: it guards empty squares, and protects its friends that stand next to the king.
  const job = l => { const empty = l.filter(s => !b.occupied.has(s)), friends = l.filter(s => b.occupied.has(s)); return and([empty.length ? 'guards ' + squares(empty) : '', friends.length ? 'protects ' + and(friends.map(s => 'the ' + name(s))) : ''].filter(Boolean)); };
  const text = [
    checks.length > 1 ? `The ${name(checks[0])} and the ${name(checks[1])} both give check.` : `The ${name(c)} gives check${near ? `, and the ${name(helper)} protects it` : ''}.`,
    own.length ? `The king’s own ${own.length > 1 ? 'pieces block' : 'piece blocks'} ${squares(own)}.` : '',
    groups.length ? `The ${groups.map(([x, l]) => `${name(x)} ${job(l)}`).join(groups.length > 2 ? '; the ' : ', and the ')}.` : '',
  ].filter(Boolean).join(' ');
  return { king: makeSquare(k), check: checks.map(makeSquare), own: own.map(makeSquare), held: held.filter(s => !b.occupied.has(s)).map(makeSquare), text };
}
