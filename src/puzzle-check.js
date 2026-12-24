// Is this position a good puzzle? Used by the puzzle maker (/puzzle-maker). readPosition and checkLine also run in
// src/worker.js, which can't run Stockfish, so it only makes sure that a puzzle sent to it can be played.
//
// A puzzle has one clear answer when exactly one first move does the job:
//   mate in N (up to 5): only one move mates that fast. Slower wins don't count as answers, as in any "mate in 2".
//   win: only one move leaves the player clearly winning.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';

export const MAX_MATE = 5;
const MAX_WIN_MOVES = 4; // the player's moves in a puzzle that wins without mate
export const MAX_PLIES = 2 * Math.max(MAX_MATE, MAX_WIN_MOVES) - 1;
// In hundredths of a pawn, for the side to move. Stockfish gives 100 when a win and no win are equally likely.
const WINNING = 200, NOT_WINNING = 100;
const NAME = { white: 'White', black: 'Black' };
const other = c => c === 'white' ? 'black' : 'white';

// ---------------------------------------------------------------- the position
// { pos, fen } or { problem: what is wrong, in plain words }.
export function readPosition(text) {
  const setup = parseFen(String(text || '').trim());
  if (setup.isErr) return { problem: 'That isn’t a chess position.' };
  const { board, turn } = setup.value, me = NAME[turn], them = NAME[other(turn)];
  for (const c of ['white', 'black']) {
    const n = role => board.pieces(c, role).size(), who = NAME[c];
    if (n('king') !== 1) return { problem: n('king') ? `${who} has more than one king. Each side needs exactly one.` : `${who} has no king yet. Each side needs one.` };
    if (n('pawn') > 8) return { problem: `${who} has more than 8 pawns.` };
    if (board[c].size() > 16) return { problem: `${who} has more than 16 pieces.` };
    const extra = Math.max(0, n('queen') - 1) + ['rook', 'bishop', 'knight'].reduce((sum, r) => sum + Math.max(0, n(r) - 2), 0);
    if (extra > 8 - n('pawn')) return { problem: `${who} has too many big pieces. An extra queen, rook, bishop or knight can only come from a pawn that reached the end, so take away a pawn for each one.` };
  }
  const r = Chess.fromSetup(setup.value);
  if (r.isErr) {
    const why = r.error.message;
    if (why === 'ERR_PAWNS_ON_BACKRANK') return { problem: 'Pawns can’t stand on the first or the last row.' };
    if (why === 'ERR_OPPOSITE_CHECK') return { problem: `${them}’s king is in check, but it’s ${me}’s turn. That can’t happen in a game. Move a piece, or let ${them} play first.` };
    return { problem: 'This position can’t happen in a game of chess.' };
  }
  const pos = r.value;
  if (pos.ctx().checkers.size() > 2) return { problem: `${me}’s king is in check from three pieces at once. That can’t happen in a game.` };
  if (pos.isCheckmate()) return { problem: `This is already checkmate, so ${me} has no move to find.` };
  if (pos.isStalemate()) return { problem: `${me} has no legal move here. It’s stalemate.` };
  if (pos.isInsufficientMaterial()) return { problem: 'Nobody has enough pieces to give checkmate. Add some more.' };
  return { pos, fen: makeFen(pos.toSetup()) };
}

// A puzzle's moves: legal, the player first and last, and a mate if it says so. { moves, n } or { problem }.
export function checkLine(fen, moves, goal) {
  const r = readPosition(fen);
  if (r.problem) return r;
  const bad = { problem: 'The answer doesn’t fit this position. Please check the puzzle again.' };
  if (!Array.isArray(moves) || moves.length % 2 === 0 || moves.length > MAX_PLIES || !['mate', 'win'].includes(goal)) return bad;
  const pos = r.pos.clone(), out = [];
  for (const u of moves) {
    const m = typeof u === 'string' && u.length <= 5 && parseUci(u);
    if (!m || !pos.isLegal(normalizeMove(pos, m))) return bad;
    const n = normalizeMove(pos, m); out.push(makeUci(n)); pos.play(n);
  }
  if (goal === 'mate' && !pos.isCheckmate()) return bad;
  return { fen: r.fen, moves: out, n: (out.length + 1) / 2 };
}
export const taskText = (turn, goal, n) => `${NAME[turn]} to play and ${goal === 'mate' ? (n === 1 ? 'mate in 1' : `mate in ${n}`) : 'win'}`;

// ---------------------------------------------------------------- moves
export const play = (pos, m) => { const p = pos.clone(); p.play(m); return p; };
export function legalMoves(pos) {
  const out = [];
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const pawn = pos.board.get(from).role === 'pawn' && (to < 8 || to > 55);
    for (const promotion of pawn ? ['queen', 'knight', 'rook', 'bishop'] : [undefined]) out.push(promotion ? { from, to, promotion } : { from, to });
  }
  return out;
}
// A pawn that mates as a queen and also as a rook is one answer, not two.
const oneEach = moves => moves.filter((m, i) => moves.findIndex(x => x.from === m.from && x.to === m.to) === i);
// Castling as the engine writes it: the king's two steps (chessops writes king takes rook).
export function engineUci(pos, m) {
  const u = makeUci(m), k = pos.board.get(m.from), t = k.role === 'king' && pos.board.get(m.to);
  return t && t.color === k.color ? u.slice(0, 2) + (m.to > m.from ? 'g' : 'c') + u[1] : u;
}
const fromEngine = (pos, u) => normalizeMove(pos, parseUci(u));

// Mates in 1 and 2 are found by trying everything, so those answers are certain.
export const mates1 = pos => oneEach(legalMoves(pos).filter(m => play(pos, m).isCheckmate()));
const mates1Any = pos => legalMoves(pos).some(m => play(pos, m).isCheckmate());
export function mates2(pos) { // first moves after which every reply allows mate in 1
  return oneEach(legalMoves(pos).filter(m => {
    const p = play(pos, m), replies = legalMoves(p);
    return replies.length > 0 && replies.every(r => mates1Any(play(p, r)));
  }));
}

// ---------------------------------------------------------------- the check
const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
const no = (pos, problem, tip, moves = []) => ({ ok: false, problem, tip, arrows: moves.map(m => engineUci(pos, m).slice(0, 4)) });
const sans = (pos, moves) => list(moves.map(m => makeSan(pos, m)));
function several(pos, moves, what) {
  const some = moves.slice(0, 3), n = moves.length;
  return no(pos, `${n === 2 ? 'Two moves' : n === 3 ? 'Three moves' : 'Many moves'} ${what}: ${n > 3 ? 'for example ' : ''}${sans(pos, some)}.`, 'Move or remove a piece so that only one of them works.', some);
}

// ask(fen, { lines, ms, only }) asks the engine for its best moves, best first: [{ uci, cp } or { uci, mate }, with pv].
// `only` limits it to some moves. tell(text) says what is going on.
// The answer: { ok: true, fen, moves, sans, goal, n } or { ok: false, problem, tip, arrows }.
export async function checkPuzzle(fen, ask, tell = () => {}) {
  const r = readPosition(fen);
  if (r.problem) return no(null, r.problem, '');
  const { pos } = r, me = NAME[pos.turn], them = NAME[other(pos.turn)], all = legalMoves(pos);
  if (oneEach(all).length === 1) return no(pos, `${me} has only one move here, so there is nothing to find.`, `Give ${me} more to choose from.`, all.slice(0, 1));
  const done = (moves, goal) => {
    const p = pos.clone(), names = moves.map(m => makeSanThenPlay(p, m)), line = checkLine(r.fen, moves.map(makeUci), goal);
    return { ok: true, fen: r.fen, moves: line.moves, sans: names, goal, n: line.n };
  };

  // Mate in 1 or 2, without the engine.
  tell('Looking for a quick checkmate…');
  const m1 = mates1(pos);
  if (m1.length > 1) return several(pos, m1, 'give checkmate');
  if (m1.length) return done(m1, 'mate');
  const m2 = mates2(pos);
  if (m2.length > 1) return several(pos, m2, 'mate in 2');
  if (m2.length) return done(mateLine(pos, m2[0]), 'mate');

  // The engine's three best moves.
  tell('Finding the best move…');
  const top = await ask(r.fen, { lines: 3, ms: 5000 }), best = top[0], first = fromEngine(pos, best.uci);
  if (best.mate > 0 && best.mate <= MAX_MATE) return longMate(pos, best, top, ask, tell, done);
  if (!winning(best)) {
    if (best.mate < 0 || best.cp <= -WINNING) return no(pos, `${me} is losing here, so there is no winning move to find.`, `Give ${me} more pieces, or let ${them} play first.`);
    return no(pos, `${me} has no winning move here.`, 'Set up a checkmate, or a way to win a piece.');
  }
  const winners = top.filter(winning), second = top[1];
  if (winners.length > 2) return no(pos, `${me} is already winning, so many moves work: for example ${sans(pos, winners.map(l => fromEngine(pos, l.uci)))}.`, `Give ${them} more pieces, or take some of ${me}’s away.`, winners.map(l => fromEngine(pos, l.uci)));
  if (winners.length === 2) return several(pos, winners.map(l => fromEngine(pos, l.uci)), 'win');
  if (!hopeless(second)) return tooClose(pos, first, second);

  // Look again, longer, for a second answer among all the other moves.
  tell('Making sure no other move works…');
  const rest = await others(pos, first, ask, 1, 5000);
  if (winning(rest[0])) return several(pos, [first, fromEngine(pos, rest[0].uci)], 'win');
  if (!hopeless(rest[0])) return tooClose(pos, first, rest[0]);

  // The puzzle goes on for as long as each next move is the only good one too.
  tell('Working out the rest of the answer…');
  const line = [first]; let p = play(pos, first);
  while (line.length < 2 * MAX_WIN_MOVES - 1 && !p.isEnd()) {
    const reply = fromEngine(p, (await ask(makeFen(p.toSetup()), { lines: 1, ms: 1500 }))[0].uci), q = play(p, reply);
    if (q.isEnd()) break;
    const mate = mates1(q);
    if (mate.length) { line.push(reply, mate[0]); break; }
    if (oneEach(legalMoves(q)).length < 2) break;
    const next = await ask(makeFen(q.toSetup()), { lines: 2, ms: 2500 });
    if (!winning(next[0]) || !hopeless(next[1])) break;
    const m = fromEngine(q, next[0].uci); line.push(reply, m); p = play(q, m);
  }
  return done(line, 'win');
}
export const winning = l => l.mate > 0 || l.cp >= WINNING;
export const hopeless = l => l.mate < 0 || l.cp <= NOT_WINNING;
const makeSanThenPlay = (pos, m) => { const s = makeSan(pos, m); pos.play(m); return s; };
const tooClose = (pos, first, l) => { const m = fromEngine(pos, l.uci); return no(pos, `${makeSan(pos, first)} is best, but ${makeSan(pos, m)} is almost as good.`, 'Change the position so that the other move clearly doesn’t work.', [first, m]); };
const others = (pos, first, ask, lines, ms) => ask(makeFen(pos.toSetup()), { lines, ms, only: legalMoves(pos).filter(m => m.from !== first.from || m.to !== first.to).map(m => engineUci(pos, m)) });

// The rest of a mate in 2: the reply that leaves one mate if there is one (at the end, any mate counts as right).
function mateLine(pos, m) {
  const p = play(pos, m), replies = legalMoves(p).map(r => [r, mates1(play(p, r))]).sort((a, b) => a[1].length - b[1].length);
  return [m, replies[0][0], replies[0][1][0]];
}
// Mate in 3 to 5. The engine finds it; at every step only one move may keep the mate on time.
async function longMate(pos, best, top, ask, tell, done) {
  tell(`Found mate in ${best.mate}. Making sure no other move is as fast…`);
  const unsure = no(pos, 'The checker isn’t sure about this one.', 'Try a slightly different position.');
  const line = []; let p = pos, n = best.mate, m = fromEngine(pos, best.uci), pv = best.pv;
  for (;;) {
    const rest = oneEach(legalMoves(p)).length === 1 ? [] : line.length ? await others(p, m, ask, 1, 3000) : [...top.slice(1), ...await others(p, m, ask, 1, 5000)];
    const dual = rest.find(l => l.mate > 0 && l.mate <= n);
    if (dual) {
      const two = [m, fromEngine(p, dual.uci)];
      if (!line.length) return several(p, two, `mate in ${n}`);
      return lateDual(pos, line, p, two);
    }
    const after = play(p, m), replies = legalMoves(after);
    if (n === 3) {
      // Of the replies that last until mate in 2, one that leaves a single answer.
      let late = null;
      for (const r of replies) {
        const q = play(after, r); if (mates1Any(q)) continue;
        const two = mates2(q);
        if (two.length === 1) return done([...line, m, r, ...mateLine(q, two[0])], 'mate');
        if (two.length > 1) late = late || [r, q, two];
      }
      if (late) return lateDual(pos, [...line, m, late[0]], late[1], late[2]);
      return unsure;
    }
    const reply = pv[1] && fromEngine(after, pv[1]);
    if (!reply || !after.isLegal(reply)) return unsure;
    line.push(m, reply); p = play(after, reply); n--;
    const next = (await ask(makeFen(p.toSetup()), { lines: 1, ms: 3000 }))[0];
    if (next.mate !== n) return unsure;
    m = fromEngine(p, next.uci); pv = next.pv;
  }
}
function lateDual(pos, line, p, two) {
  const q = pos.clone(), names = line.map(m => makeSanThenPlay(q, m)).join(' ');
  return no(pos, `The first move is right, but after ${names} there are two good moves: ${sans(p, two.slice(0, 2))}.`, 'Move or remove a piece so that only one of them works.', [line[0]]);
}
