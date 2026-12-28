// Bot personalities: named opponents at a fixed rating, each choosing among Stockfish's good moves in its own style.
import { hangingMap } from './sacrifice.js';

export const BOTS = {
  rio:  { name: 'Rookie Rio',     icon: '🐣', elo: 400,  style: 'none',    desc: 'Just learned the rules and often leaves pieces hanging. Punish every mistake!' },
  sam:  { name: 'Speedy Sam',     icon: '⚡', elo: 1000, style: 'none',    think: 'instant', desc: 'Moves instantly, every time. Can you keep your nerve?' },
  gabi: { name: 'Gambit Gabi',    icon: '🎲', elo: 1300, style: 'gambit',  desc: 'Loves gambits, checks and sacrifices. Expect wild games!' },
  fio:  { name: 'Fortress Fio',   icon: '🏰', elo: 1500, style: 'solid',   desc: 'Castles early, trades pieces and waits patiently for your mistakes.' },
  ash:  { name: 'Attacker Ash',   icon: '🔥', elo: 1700, style: 'attack',  desc: 'Throws everything at your king — defend carefully.' },
  edie: { name: 'Endgame Edie',   icon: '♔', elo: 1800, style: 'endgame', desc: 'Trades down early and grinds you in the endgame.' },
  pax:  { name: 'Professor Pax',  icon: '🎓', elo: 2400, style: 'none',    desc: 'Very strong, calm and principled. A real test.' },
};
// Gambit Gabi's favourite openings (SAN), used while the game follows them.
const GAMBITS = {
  white: [['e4', 'e5', 'f4'], ['e4', 'e5', 'd4', 'exd4', 'c3'], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'], ['e4', 'c5', 'd4', 'cxd4', 'c3'], ['d4', 'd5', 'c4'], ['d4', 'Nf6', 'c4', 'e6', 'Nc3']],
  black: [['e4', 'e5'], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5'], ['d4', 'd5', 'c4', 'e5'], ['c4', 'e5'], ['Nf3', 'd5']],
};
// The next move from a favourite opening, if the game is following one.
export function bookMove(style, color, sans) {
  if (style !== 'gambit') return null;
  const lines = GAMBITS[color].filter(l => l.length > sans.length && sans.every((s, i) => s.replace(/[+#]/g, '') === l[i]));
  if (!lines.length) return null;
  return lines[Math.floor(Math.random() * lines.length)][sans.length];
}
const VAL = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
const cpOf = sc => sc.type === 'mate' ? (sc.value > 0 ? 10000 - sc.value * 10 : -10000 - sc.value * 10) : sc.value;
const dist = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
// How much this bot likes a move, in centipawns (added to the engine's evaluation when choosing).
export function styleBonus(style, pos, move, toMove) {
  if (move.from === undefined) return 0;
  const p = pos.board.get(move.from), target = pos.board.get(move.to);
  if (!p) return 0;
  const after = pos.clone(); after.play(move);
  const check = after.isCheck();
  const enemyKing = pos.board.kingOf(toMove === 'white' ? 'black' : 'white');
  const capture = target && target.color !== toMove && !(p.role === 'king' && target.role === 'rook');
  const castle = p.role === 'king' && (Math.abs((move.to & 7) - (move.from & 7)) > 1 || (target && target.role === 'rook' && target.color === toMove));
  const trade = capture && VAL[target.role] >= VAL[p.role] && VAL[target.role] > 0 && VAL[target.role] - VAL[p.role] <= 1;
  let b = 0;
  if (style === 'gambit') {
    if (check) b += 30;
    if (capture) b += 8;
    const hang = hangingMap(after, toMove);
    if (hang.has(move.to) && hang.get(move.to).gain >= 1) b += 25; // offering material
    if (p.role === 'pawn' && pos.fullmoves <= 10) b += 6;
  } else if (style === 'attack') {
    if (check) b += 35;
    if (enemyKing !== undefined) {
      const d0 = dist(move.from, enemyKing), d1 = dist(move.to, enemyKing);
      if (p.role !== 'king') b += Math.max(-20, Math.min(30, (d0 - d1) * 10));
      if (p.role === 'pawn' && Math.abs((move.to & 7) - (enemyKing & 7)) <= 1) b += 15;
      if (capture && dist(move.to, enemyKing) <= 2) b += 10;
    }
  } else if (style === 'solid') {
    if (castle) b += 60;
    if (trade) b += 25;
    if (check) b -= 10;
    const ownKing = pos.board.kingOf(toMove);
    if (p.role === 'pawn' && ownKing !== undefined && Math.abs((move.from & 7) - (ownKing & 7)) <= 1 && pos.fullmoves > 6) b -= 15;
    if (p.role === 'king' && !castle && pos.fullmoves < 30) b -= 20;
  } else if (style === 'endgame') {
    if (trade) b += 35;
    if (capture && target.role === 'queen' && p.role === 'queen') b += 40;
    if (castle) b += 15;
  }
  return b;
}
// From 2000 up the engine is held back to the bot's level by the move it answers with; its lines still show the best moves. These are the
// lines about as good as that move, for a style to choose from without making the bot stronger than its label.
export function asGoodAs(lines, uci) {
  const seen = lines.filter(l => l && l.pv && l.pv.length && l.score), mine = seen.find(l => l.pv[0] === uci);
  return mine ? seen.filter(l => Math.abs(cpOf(l.score) - cpOf(mine.score)) <= 30) : [];
}
// Choose among the engine's lines: anything close to the best counts, then the bot's taste decides.
export function pickStyled(lines, pos, style, toMove, parseMove) {
  const scored = lines.filter(l => l && l.pv && l.pv.length && l.score).map(l => ({ uci: l.pv[0], cp: cpOf(l.score) }));
  if (!scored.length) return null;
  const best = Math.max(...scored.map(s => s.cp));
  if (best >= 9000) return scored.find(s => s.cp === best).uci; // never miss a forced mate
  const tol = style === 'gambit' || style === 'attack' ? 60 : 40;
  let pick = null, top = -Infinity;
  for (const s of scored) {
    if (best - s.cp > tol) continue;
    const m = parseMove(s.uci);
    const v = s.cp + (m ? styleBonus(style, pos, m, toMove) : 0) + Math.random() * 6;
    if (v > top) { top = v; pick = s.uci; }
  }
  return pick || scored[0].uci;
}
