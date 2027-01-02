// "Explain this move" in game review: plain answers to the questions players ask about a move, worked out from the
// position and Stockfish's lines. Nothing leaves the browser and no AI service is used: every sentence is one of the ones below.
import { attacks, between } from 'chessops/attacks';
import { normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { makeSquare, opposite, parseUci, squareFile, squareRank } from 'chessops/util';
import { hangingMap, pieceValue, see } from './sacrifice.js';
import { describeTactic } from './tactics.js';

export const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];
const LINE = 10; // how far to follow Stockfish's lines, in half-moves

// ------------------------------------------------------------ words
const cap = s => s[0].toUpperCase() + s.slice(1);
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const moves = n => n === 1 ? '1 move' : n + ' moves';
// you: the colour of the player reading this, or null when it is somebody else's game.
function wording(you) {
  const name = c => c === you ? 'you' : you ? 'your opponent' : c === 'white' ? 'White' : 'Black';
  const its = c => c === you ? 'your' : you ? 'your opponent’s' : c === 'white' ? 'White’s' : 'Black’s';
  return { you, name, its, verb: (c, one, many) => c === you ? one : many || one + 's' };
}

// ------------------------------------------------------------ reading positions
export function toMove(pos, uci) {
  const m = uci && parseUci(uci);
  if (!m) return null;
  const n = normalizeMove(pos, m);
  return pos.isLegal(n) ? n : null;
}
// The same position with the other side to move: what they would do with a free move. Null when the side to move is in check.
export function passed(pos) {
  if (pos.isCheck() || pos.isEnd()) return null;
  const p = pos.clone();
  p.turn = opposite(pos.turn);
  p.epSquare = undefined;
  return p;
}
const material = (pos, c) => [...pos.board[c]].reduce((n, sq) => n + (pos.board.get(sq).role === 'king' ? 0 : pieceValue(pos.board.get(sq).role)), 0);
const isCastling = (pos, m) => { const k = pos.board.get(m.from), r = pos.board.get(m.to); return !!(k && r && k.role === 'king' && k.color === r.color); };
const takenBy = (pos, m) => {
  if (isCastling(pos, m)) return null;
  const v = pos.board.get(m.to), p = pos.board.get(m.from);
  if (v) return { role: v.role, sq: m.to };
  return p.role === 'pawn' && squareFile(m.from) !== squareFile(m.to) ? { role: 'pawn', sq: m.to } : null; // en passant
};
const guards = (board, sq, c) => [...board[c]].filter(from => from !== sq && attacks(board.get(from), from, board.occupied).has(sq));

// Plays a line and keeps, for every move, the positions around it and what it took.
function follow(pos, ucis, max = LINE) {
  const steps = [];
  let p = pos;
  for (const u of (ucis || []).slice(0, max)) {
    const m = toMove(p, u);
    if (!m) break;
    const after = p.clone(); after.play(m);
    steps.push({ before: p, after, move: m, san: makeSan(p, m), color: p.turn, took: takenBy(p, m), promotes: m.promotion || null });
    p = after;
  }
  return steps;
}
// What `me` ends up winning (or losing, if negative) along a line, once the captures are over. Looks at the last two calm
// moments and believes the smaller change, so half an exchange is never called a loss. n: how many moves that takes.
function outcomeOf(steps, me) {
  const none = { value: 0, n: 0, lost: [], won: [], promoted: null };
  if (!steps.length) return none;
  const bal = p => material(p, me) - material(p, opposite(me)), start = bal(steps[0].before);
  const calm = steps.map((s, k) => k).filter(k => !steps[k].took && !steps[k].promotes && k > 0);
  if (steps[steps.length - 1].after.isEnd() && !calm.includes(steps.length - 1)) calm.push(steps.length - 1);
  if (!calm.length) return none;
  const at = k => bal(steps[k].after) - start;
  const last = calm.slice(-2);
  if (last.length > 1 && at(last[0]) * at(last[1]) <= 0) return none;
  const k = last.reduce((a, b) => Math.abs(at(b)) < Math.abs(at(a)) ? b : a);
  const value = at(k);
  let end = k; while (end > 0 && !steps[end].took && !steps[end].promotes) end--; // stop at the last capture
  // Pieces that were swapped for the same kind don't count; a bishop for a knight is an even swap.
  const kind = r => r === 'bishop' ? 'knight' : r;
  const lost = [], won = [];
  let promoted = null;
  for (const s of steps.slice(0, end + 1)) {
    if (s.promotes) promoted = s.color;
    if (!s.took) continue;
    const mine = s.color !== me ? lost : won, other = s.color !== me ? won : lost;
    const j = other.findIndex(r => kind(r) === kind(s.took.role));
    if (j >= 0) other.splice(j, 1); else mine.push(s.took.role);
  }
  return { value, n: end + 1, lost, won, promoted };
}
const COUNT = ['', 'a', 'two', 'three', 'four'];
function pieces(roles) {
  const n = {};
  for (const r of [...roles].sort((a, b) => pieceValue(b) - pieceValue(a))) n[r] = (n[r] || 0) + 1;
  return list(Object.entries(n).map(([r, k]) => k === 1 ? 'a ' + r : (COUNT[k] || k) + ' ' + r + 's'));
}

// What a move does, in words that follow "It": "takes the knight on e5", "attacks the queen on d8"...
// back: the move takes back what was just taken.
function purposes(before, m, back) {
  const me = before.turn, them = opposite(me), out = [];
  const after = before.clone(); after.play(m);
  if (after.isCheckmate()) return ['is checkmate'];
  if (isCastling(before, m)) return ['castles: the king gets away from the middle and the rook joins the game'];
  const p = before.board.get(m.from), took = takenBy(before, m), now = after.board;
  const danger = hangingMap(passed(before) || before, me).get(m.from);
  if (took) {
    const guarded = guards(now, m.to, them).length > 0;
    out.push(back ? `takes back on ${makeSquare(took.sq)}` : `takes the ${took.role} on ${makeSquare(took.sq)}${!guarded && took.role !== 'pawn' ? ' (nothing can take back)' : ''}`);
  }
  if (m.promotion) out.push(`turns the pawn into a ${m.promotion}`);
  if (after.isCheck()) out.push('gives check');
  // A piece that could be taken and now can't.
  if (danger && danger.gain >= 1 && p.role !== 'pawn' && !took && see(now, m.to, them) === 0) out.push(`gets the ${p.role} away from danger`);
  // Another piece of yours that could be taken and is safe now.
  const wasHanging = hangingMap(passed(before) || before, me), stillHanging = hangingMap(after, me);
  for (const [sq, h] of wasHanging) if (sq !== m.from && h.gain >= 2 && !stillHanging.has(sq) && now.get(sq)) { out.push(`protects the ${now.get(sq).role} on ${makeSquare(sq)}`); break; }
  const t = newTarget(before, after, me);
  if (t) out.push(`attacks the ${t.role} on ${makeSquare(t.sq)}`);
  if (!out.length) {
    const home = me === 'white' ? 0 : 7, rank = squareRank(m.from), to = makeSquare(m.to);
    if (['knight', 'bishop'].includes(p.role) && rank === home && squareRank(m.to) !== home) out.push(`brings the ${p.role} into the game`);
    else if (p.role === 'pawn' && ['d4', 'e4', 'd5', 'e5'].includes(to)) out.push('puts a pawn in the middle, where it controls important squares');
    else if (p.role === 'rook' && ![...now.pawn].some(sq => squareFile(sq) === squareFile(m.to))) out.push(`puts the rook on the open ${to[0]}-file`);
    else if (p.role === 'pawn' && isPassed(now, m.to, me)) out.push('pushes a pawn that no enemy pawn can stop');
    else if (p.role === 'king' && [...now.occupied].filter(sq => !['pawn', 'king'].includes(now.get(sq).role)).length <= 4) out.push('brings the king into the game, which is important in an endgame');
  }
  return out.slice(0, 3);
}
function isPassed(board, sq, me) {
  const dir = me === 'white' ? 1 : -1;
  return ![...board[opposite(me)].intersect(board.pawn)].some(x => Math.abs(squareFile(x) - squareFile(sq)) <= 1 && (squareRank(x) - squareRank(sq)) * dir > 0);
}
// The most valuable enemy piece that could be taken next and couldn't before the move.
function newTarget(before, after, me) {
  const free = passed(after);
  if (!free) return null;
  const old = hangingMap(before, opposite(me));
  let best = null;
  for (const [sq, h] of hangingMap(free, opposite(me))) {
    if (h.gain < 2 || (old.get(sq) || { gain: 0 }).gain >= h.gain) continue;
    const was = before.board.get(h.from); // it was attacked already: only something else (a check, a guard) has changed
    if (h.from !== undefined && was && was.color === me && attacks(was, h.from, before.board.occupied).has(sq)) continue;
    if (!best || h.gain > best.gain) best = { sq, role: after.board.get(sq).role, gain: h.gain };
  }
  return best;
}

// The words under the small board for one move of a line.
function sayStep(s, W) {
  const p = s.before.board.get(s.move.from), who = cap(W.name(s.color)), v = (a, b) => W.verb(s.color, a, b);
  if (s.after.isCheckmate()) return `${who} ${v('give')} checkmate.`;
  if (isCastling(s.before, s.move)) return `${who} ${v('castle')}.`;
  const check = s.after.isCheck() ? ' with check' : '';
  if (s.promotes) return `${cap(W.its(s.color))} pawn becomes a ${s.promotes}${check}.`;
  if (s.took) return `${cap(W.its(s.color))} ${p.role} takes ${W.its(opposite(s.color))} ${s.took.role}${check}.`;
  if (check) return `${cap(W.its(s.color))} ${p.role} gives check.`;
  const t = newTarget(s.before, s.after, s.color);
  return `${cap(W.its(s.color))} ${p.role} goes to ${makeSquare(s.move.to)}${t ? ` and attacks the ${t.role} on ${makeSquare(t.sq)}` : ''}.`;
}
const show = (steps, n, W) => steps.slice(0, Math.max(1, n)).map(s => ({ before: s.before, after: s.after, move: s.move, san: s.san, color: s.color, say: sayStep(s, W) }));
// How much of a line is worth showing: a whole mate, or up to the last capture that matters.
const mateIn = sc => sc && sc.type === 'mate' && sc.value > 0 ? sc.value : 0;
const showUpTo = (steps, sc, end) => mateIn(sc) && steps.length && steps[steps.length - 1].after.isCheckmate() ? steps.length : end || Math.min(3, steps.length);

// ------------------------------------------------------------ one move of a reviewed game
// c: { i, positions, history, results, moves } from the review, you: the reader's colour or null, pro: name the tactics.
function reading(c) {
  const before = c.positions[c.i], after = c.positions[c.i + 1], h = c.history[c.i], m = c.moves[c.i];
  const a = c.results[c.i], b = c.results[c.i + 1], me = h.color, them = opposite(me);
  const played = toMove(before, h.uci), pv = follow(after, b.pv, 15), best = follow(before, a.pv && a.pv.length ? a.pv : [a.best], 15);
  const isBest = !m.best || m.best === h.uci;
  const first = { before, after, move: played, san: h.san, color: me, took: takenBy(before, played), promotes: played.promotion || null };
  const line = [first, ...pv];
  // Taking back only evens things out: then the count starts at the capture before it, or a swap of queens would read as winning one.
  const last = c.i > 0 ? follow(c.positions[c.i - 1], [c.history[c.i - 1].uci])[0] : null, taken = last && last.took ? last.move.to : null;
  const backs = s => !!(s && s.took && s.took.sq === taken);
  const count = steps => { const o = outcomeOf((backs(steps[0]) ? [last, ...steps] : steps).slice(0, LINE + 1), me); return backs(steps[0]) ? { ...o, n: Math.max(0, o.n - 1) } : o; };
  const key = p => makeFen(p.toSetup()).split(' ').slice(0, p.remainingChecks ? 5 : 4).join(' '), end = c.positions.length - 1;
  const third = !c.positions[end].isEnd() && c.positions.filter(p => key(p) === key(c.positions[end])).length >= 3; // the game ended in a draw by repetition
  const again = third && c.i + 1 === end, lets = third && c.i + 2 === end; // by this move, or by the answer to it
  return { again, lets, before, after, h, m, a, b, me, them, played, pv, best, isBest, line, backs, reply: pv[0] || null,
    loss: count(line), gain: count(best), W: wording(c.you), pro: !!c.pro };
}

// Why did the reply win something? Returns { cause, text }.
function whatWasLost(r) {
  const { reply, before, after, me, them, played, W } = r;
  const v = reply.took, sq = v.sq, mine = W.its(me), victim = `${mine} ${v.role} on ${makeSquare(sq)}`, taker = reply.before.board.get(reply.move.from);
  const by = `the ${taker.role} on ${makeSquare(reply.move.from)}`;
  const nowGuarded = guards(after.board, sq, me);
  const cheap = pieceValue(taker.role) < pieceValue(v.role);
  const ending = !nowGuarded.length ? 'Nothing is guarding it.' : cheap ? `Even if ${W.name(me)} ${W.verb(me, 'take')} back, a ${v.role} is worth more than a ${taker.role}.` : `It is guarded, but not enough times.`;
  if (sq === played.to) return { cause: 'walked-in', text: `The ${v.role} went to ${makeSquare(sq)}, where ${by} can take it. ${ending}` };
  const guarded = guards(before.board, sq, me).includes(played.from);
  const free = passed(before), wasDanger = free && hangingMap(free, me).has(sq);
  if (!wasDanger && guarded && !guards(after.board, sq, me).includes(played.to)) return { cause: 'left-guard', text: `The ${r.before.board.get(played.from).role} was guarding ${victim}. Now that it has moved away, ${by} can take it. ${ending}` };
  if (wasDanger) return { cause: 'ignored', text: `${cap(victim)} was already in danger, and this move didn’t save it: ${by} can take it. ${ending}` };
  if (reply.move.from !== undefined && between(reply.move.from, sq).has(played.from)) return { cause: 'opened-line', text: `The ${before.board.get(played.from).role} was standing in the way. Now that it has moved, ${by} can take ${victim}. ${ending}` };
  return { cause: 'loses', text: `Now ${by} can take ${victim}. ${ending}` };
}
// What the side c wins, from the other side's outcome: "After the next few moves, White wins a rook for a knight."
function tellTrade(o, c, W, start) {
  const got = pieces(o.lost), gave = pieces(o.won), queen = o.promoted === c;
  if (queen) return `${start}${W.its(c)} pawn reaches the end and becomes a new piece.`;
  return got ? `${start}${W.name(c)} ${W.verb(c, 'win')} ${got}${gave ? ` for ${gave}` : ''}.` : '';
}
const flipOutcome = o => ({ ...o, value: -o.value, lost: o.won, won: o.lost });

function whatWentWrong(r) {
  const { a, b, me, them, reply, W, before, after, best, m } = r, text = [];
  const oppMate = mateIn(b.sc), myMate = mateIn(a.sc), bestSan = best[0] && best[0].san;
  const line = r.line, first = line[0];
  // Long lines that end a pawn up or down change from search to search: only claim what is big or comes soon.
  const sure = o => Math.abs(o.value) >= 2 || o.n <= 4;
  // The piece Stockfish takes next, by counting the captures on its square.
  const v = reply && reply.took, swap = v ? see(after.board, v.sq, them, reply.move.from) : 0;
  const taker = v ? reply.before.board.get(reply.move.from).role : null;
  const net = (first.took ? pieceValue(first.took.role) : 0) - swap, 
    follows = v && v.role === 'pawn' && r.loss.value <= -3 && sure(r.loss), // the pawn is the least of it
    takes = !follows && swap >= 1 && net <= -1 && r.gain.value > net;
  const forgot = best[0] && !r.isBest && r.backs(best[0]);
  const chance = !forgot && r.gain.value >= 1 && r.gain.value > r.loss.value && sure(r.gain);
  const you = W.name(me), opp = W.name(them);
  let cause, n = 1;
  if (r.again || (after.isEnd() && !after.isCheckmate())) {
    cause = 'draw';
    text.push(r.again ? 'The same position comes for the third time here, so the game is a draw.' : after.isStalemate() ? `It is stalemate: ${opp} ${W.verb(them, 'have', 'has')} no legal move and ${W.verb(them, 'are', 'is')} not in check, so the game is a draw.` : 'It ends the game in a draw.');
    if (bestSan) text.push(`${bestSan} would have kept the game going.`);
    return { cause, text, steps: show(line, 1, W) };
  }
  if (r.lets && b.sc && b.sc.type === 'cp' && Math.abs(b.sc.value) <= 50) { // it is only the draw that makes it bad
    text.push(`It lets ${opp} bring the same position for the third time, so the game is a draw.`);
    if (bestSan) text.push(`${bestSan} would have kept the game going.`);
    return { cause: 'draw', text, steps: show(line, 1, W) };
  }
  if (oppMate && reply) {
    const already = a.sc && a.sc.type === 'mate' && a.sc.value < 0;
    cause = already ? 'was-lost' : 'allowed-mate';
    text.push(reply.after.isCheckmate() ? `It allows ${reply.san}, which is checkmate.` : `Now ${opp} can force checkmate in ${moves(oppMate)}, starting with ${reply.san}.`);
    if (already) text.push(`${cap(W.its(me))} king was already in serious trouble before this move.`);
    n = 1 + showUpTo(r.pv, b.sc, 3);
  } else if (myMate) {
    cause = 'missed-mate';
    text.push(myMate === 1 ? `${cap(you)} had checkmate on the board: ${bestSan}.` : `${cap(you)} had a forced checkmate in ${moves(myMate)}, starting with ${bestSan}. This move lets the king get away.`);
    return { cause, text, steps: show(best, showUpTo(best, a.sc, 3), W) };
  } else if ((takes || (r.loss.value <= -1 && r.loss.value < r.gain.value && reply && sure(r.loss))) && !((forgot || chance) && r.gain.value - Math.min(0, net) > 0 && !takes && r.gain.value >= -r.loss.value)) {
    if (takes) { const w = whatWasLost(r); cause = w.cause; text.push(w.text); }
    else { cause = 'tactic'; text.push(`It looks safe, but ${reply.san} is a strong answer.`); }
    const only = takes && r.loss.lost.length === 1 && !r.loss.won.length && r.loss.lost[0] === v.role;
    const counts = r.loss.value <= -1 && sure(r.loss);
    if (!only && counts) text.push(tellTrade(r.loss, them, W, 'After the next few moves, '));
    n = counts && !only ? r.loss.n : 3;
  } else if (forgot) {
    cause = 'no-recapture';
    text.push(`${cap(opp)} had just taken something on ${makeSquare(best[0].move.to)}, and ${you} didn’t take back. ${bestSan} does that.`);
    return { cause, text, steps: show(best, 1, W) };
  } else if (chance) {
    cause = 'missed-win';
    text.push(`${r.loss.value >= 0 ? 'Nothing is lost, but ' : ''}${you} missed a chance. ${tellTrade(flipOutcome(r.gain), me, W, `After ${bestSan}, `)}`);
    text[0] = cap(text[0]);
    return { cause, text: text.filter(Boolean), steps: show(best, r.gain.n, W), tactic: tacticOf(best[0]) };
  } else {
    cause = 'position';
    const why = best[0] ? purposes(before, best[0].move, r.backs(best[0])) : [];
    text.push('No piece is lost here. It is a small thing about the position, not a big accident.');
    if (v && v.role !== 'pawn') text[0] = `Pieces come off the board, and what is left is better for ${opp}.`;
    else if (m.loss > 10) text[0] = 'No piece is lost straight away, but the position gets clearly worse.';
    if (reply) { const p = purposes(after, reply.move, !!first.took && reply.move.to === first.move.to); text.push(`Stockfish’s answer is ${reply.san}${p.length ? `: it ${list(p)}` : ''}.`);
      if (v && !first.took && !swap && pieceValue(taker) - pieceValue(v.role) >= 2) text.push(`That ${taker} is given up on purpose: taking it doesn’t save ${you}.`); }
    if (bestSan && why.length) text.push(`${bestSan} was better: it ${list(why)}.`);
    n = 2;
  }
  return { cause, text: text.filter(Boolean), steps: show(line, n, W), tactic: reply ? tacticOf(reply) : null };
}
const tacticOf = s => { if (!s || s.promotes) return null; const t = describeTactic(s.before, s.move); return t && t.kind !== 'mate' && t.kind !== 'free' && t.kind !== 'trade' ? { kind: t.kind, text: `${s.san} is ${t.text}.` } : null; };
const withTactic = (x, r) => x.tactic && r.pro ? { ...x, text: [...x.text, x.tactic.text] } : x;

// For the coach (src/coach-check.js): why a bad move was bad, and the tactic in the answer to it, or in the better move that was missed.
export function causeOf(c) {
  const r = reading(c), { cause } = whatWentWrong(r), s = cause === 'missed-win' ? r.best[0] : r.reply, t = s && !s.promotes ? describeTactic(s.before, s.move) : null;
  return { cause, tactic: t ? t.kind : null };
}

function whatWasBetter(r) {
  const { best, a, me, W, before } = r, s = best[0], text = [], p = purposes(before, s.move, r.backs(s)), mate = mateIn(a.sc);
  text.push(`${s.san}.${p.length ? ` It ${list(p)}.` : ''}`);
  if (mate > 1) text.push(`It forces checkmate in ${moves(mate)}.`);
  else if (!mate && (r.gain.value >= 2 || (r.gain.value >= 1 && r.gain.n <= 4))) { const t = tellTrade(flipOutcome(r.gain), me, W, 'After the next few moves, '); if (r.gain.n > 1) text.push(t); }
  else if (!p.length) text.push('It wins nothing straight away, but Stockfish likes the position best after it.');
  const alt = !mate && a.alt && a.alt !== r.h.uci && a.w2 != null && a.w - a.w2 <= 3 ? toMove(before, a.alt) : null;
  if (alt) text.push(`${makeSan(before, alt)} was about as good.`);
  return { text: text.filter(Boolean), steps: show(best, showUpTo(best, a.sc, r.gain.value >= 1 ? r.gain.n : 3), W), tactic: tacticOf(s) };
}
function whyGood(r) {
  const { before, after, a, b, me, them, W, m } = r, text = [], p = purposes(before, r.played, r.backs(r.line[0]));
  const line = r.line;
  const o = r.loss, mate = b.sc && b.sc.type === 'mate' && b.sc.value < 0 ? -b.sc.value : 0;
  if (p.length) text.push(`It ${list(p)}.`);
  if (m.cls === 'forced') text.push('It was the only legal move.');
  const lost = r.reply ? mateIn(b.sc) : 0; // the other side mates: what is taken on the way there doesn't count
  if (lost) {
    text.push(r.reply.after.isCheckmate() ? `But it allows ${r.reply.san}, which is checkmate.` : `But ${W.name(them)} can force checkmate in ${moves(lost)}, starting with ${r.reply.san}.`);
    return { text, steps: show(line, 1 + showUpTo(r.pv, b.sc, 3), W) };
  }
  if (mate) text.push(`${cap(W.name(them))} can’t stop checkmate any more: it comes in ${moves(mate)}.`);
  else if (o.value >= 2 && o.n > 1) text.push(tellTrade(flipOutcome(o), me, W, 'After the next few moves, '));
  if (r.isBest && m.cls !== 'forced' && a.w2 != null && a.w - a.w2 >= 15) text.push('Every other move was clearly worse.');
  if (!text.length) text.push(m.cls === 'book' ? 'It is a well-known opening move.' : m.cls === 'speculative' ? 'It is a gamble that gives the other side a problem to solve.' : 'It wins nothing straight away, but the position stays about as good as it was.');
  return { text: text.filter(Boolean), steps: after.isEnd() ? show(line, 1, W) : show(line, mate ? 1 + showUpTo(r.pv, { type: 'mate', value: mate }, 2) : o.value >= 1 ? o.n : 2, W), tactic: tacticOf(line[0]) };
}

// ------------------------------------------------------------ the opponent's threat
// Before your own move: what they were threatening. After somebody else's move: what it threatens now.
// Answered by giving that side a free move (see passed) and asking Stockfish what it would play.
export function threatAt(c) {
  const mine = c.history[c.i].color === c.you, j = mine ? c.i : c.i + 1, pos = c.positions[j];
  return { mine, j, pos, by: opposite(pos.turn), free: passed(pos), check: pos.isCheck(), over: pos.isEnd() };
}
// found: { w, pv, sc } for that free move, from the side that gets it.
export function explainThreat(c, found) {
  const t = threatAt(c), W = wording(c.you), who = W.name(t.by), other = pos => W.its(pos.turn);
  const was = t.mine ? (W.verb(t.by, 'were', 'was')) : (W.verb(t.by, 'are', 'is'));
  if (t.check) {
    const king = t.pos.board.kingOf(t.pos.turn), from = guards(t.pos.board, king, t.by);
    return { text: [`It ${t.mine ? 'was' : 'is'} check: ${W.its(t.by)} ${list(from.map(sq => `${t.pos.board.get(sq).role} on ${makeSquare(sq)}`))} ${from.length > 1 ? 'attack' : 'attacks'} ${other(t.pos)} king. That has to be dealt with first.`], steps: [] };
  }
  const now = 100 - c.results[t.j].w, steps = follow(t.free, found.pv, 15), o = outcomeOf(steps.slice(0, LINE), t.by), mate = mateIn(found.sc);
  const calm = { text: [`Nothing big. Even with a free move, ${who} couldn’t win a piece or give checkmate.`], steps: [] };
  if (!t.mine) calm.text = [`Nothing big. Even if ${who} could move again straight away, it wouldn’t win a piece or give checkmate.`];
  const s = steps[0], gain = s && s.took ? see(t.free.board, s.took.sq, t.by, s.move.from) : 0,
    won = gain >= 2 || o.value >= 1 ? gain : 0, soon = o.value >= 2 && o.n <= 5;
  if (!s || !(mate || ((won || soon) && found.w - now >= 5))) return calm;
  const text = [];
  if (mate) text.push(s.after.isCheckmate() ? `${cap(who)} ${was} threatening checkmate with ${s.san}.` : `${cap(who)} ${was} threatening ${s.san}, which forces checkmate in ${moves(mate)}.`);
  else if (won) text.push(`${cap(who)} ${was} threatening ${s.san}, taking the ${s.took.role} on ${makeSquare(s.took.sq)}${won >= pieceValue(s.took.role) ? ' for free' : ''}.`);
  else text.push(`${cap(who)} ${was} threatening ${s.san}. ${tellTrade(flipOutcome(o), t.by, W, 'After a few moves, ')}`);
  if (t.mine && BAD.includes(c.moves[c.i].cls)) {
    const reply = c.results[c.i + 1], again = reply.pv && toMove(c.positions[c.i + 1], reply.pv[0]);
    if (again && again.from === s.move.from && again.to === s.move.to) text.push(`${c.history[c.i].san} didn’t stop it.`);
  }
  return { text: text.map(x => x.trim()), steps: show(steps, showUpTo(steps, found.sc, won ? 1 : o.n), W), tactic: tacticOf(s) };
}

// ------------------------------------------------------------ what to do next time
const HABITS = {
  'walked-in': ['Before you let go of a piece, look at the square it is going to. Which enemy pieces can reach it?', '/puzzles?mode=themes&theme=hangingPiece', 'Free-piece puzzles'],
  'left-guard': ['Before you move a piece, ask what job it is doing. Is it guarding something?', '/lessons?l=remove-defender', 'Lesson: removing the defender'],
  'opened-line': ['Before you move a piece, look behind it. Does moving it open a line to something of yours?', '/lessons?l=discovered', 'Lesson: discovered attacks'],
  ignored: ['After every move your opponent makes, ask: what does it attack? Save that piece first, or attack something bigger.', '/puzzles?mode=themes&theme=hangingPiece', 'Free-piece puzzles'],
  loses: ['Before you play a move, check every piece your opponent could take after it.', '/puzzles?mode=themes&theme=hangingPiece', 'Free-piece puzzles'],
  tactic: ['Before you play a move, look at every check, capture and attack your opponent would have after it.', '/puzzles', 'Puzzles'],
  'allowed-mate': ['Before you play a move, look at every check your opponent would have, and where your king could go.', '/puzzles?mode=themes&theme=mateIn2', 'Mate-in-2 puzzles'],
  'was-lost': ['The trouble started earlier. Go back a few moves and look for the first big mistake.', null, null],
  'missed-mate': ['When the enemy king has few squares, look at every check before anything else.', '/puzzles?mode=themes&theme=mateIn2', 'Mate-in-2 puzzles'],
  'missed-win': ['After every move your opponent makes, look for what it left unguarded. Check every capture you have.', '/puzzles?mode=themes&theme=hangingPiece', 'Free-piece puzzles'],
  draw: ['When you are winning, check that your opponent still has a legal move before you play.', '/lessons?l=mate-stalemate', 'Lesson: checkmate and stalemate'],
  'no-recapture': ['When something of yours is taken, first look at every way to take back.', '/puzzles?mode=themes&theme=hangingPiece', 'Free-piece puzzles'],
  position: ['When nothing is attacked, find your piece that does the least and give it a better square.', '/lessons?l=opening-develop', 'Lesson: getting your pieces out'],
};

// ------------------------------------------------------------ questions and answers
export function questionsFor(c) {
  const h = c.history[c.i], m = c.moves[c.i], own = h.color === c.you, bad = BAD.includes(m.cls), out = [];
  const usable = c.results[c.i] && c.results[c.i + 1];
  if (!usable) return out;
  if (bad) out.push(['why', own ? 'Why was my move bad?' : 'Why was this move bad?']);
  else out.push(['why', ['book', 'forced', 'speculative'].includes(m.cls) ? 'What does this move do?' : own ? 'Why was my move good?' : 'Why was this move good?']);
  if (m.best && m.best !== h.uci && m.cls !== 'book') out.push(['better', own ? 'What should I have played?' : 'What was better?']);
  if (!threatAt(c).over) out.push(['threat', own ? 'What was the threat?' : 'What does it threaten?']);
  if (bad && own) out.push(['next', 'How do I spot it next time?']);
  return out;
}
// Answers: { text: [sentences], steps: [moves for the small board], link: [address, words] or null, locked: a tactic only Pro names }.
export function answer(id, c, found) {
  const r = reading(c), bad = BAD.includes(r.m.cls);
  let x;
  if (id === 'why') x = bad ? whatWentWrong(r) : whyGood(r);
  else if (id === 'better') x = whatWasBetter(r);
  else if (id === 'threat') x = explainThreat(c, found);
  else { const [text, href, words] = HABITS[whatWentWrong(r).cause]; return { text: [text], steps: [], link: href ? [href, words] : null, locked: false }; }
  const full = withTactic(x, r);
  return { text: full.text, steps: full.steps, link: null, locked: !!x.tactic && !r.pro, cause: x.cause };
}
