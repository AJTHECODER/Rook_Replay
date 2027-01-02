// "What is the best move here?", "Who is winning?" and "Is Nf3 good after e4 e5?" on /coach/ask. The question is read by rules, the answer comes from
// the site's own Stockfish, in the player's browser. What people play there comes from the opening book and the games database.
import { Chess, normalizeMove } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';
import { asMove, lineOf, tokens } from './coach-facts.js';
import { plain, polite } from './coach-questions.js';
import { CLASSES, classify, winPct } from './review.js';

// ------------------------------------------------------------ the question
const FEN = /(?:^|\s)((?:[pnbrqkPNBRQK1-8]{1,8}\/){7}[pnbrqkPNBRQK1-8]{1,8})(?:\s+([wb])(?=\s|$)(?:\s+(-|[KQkq]{1,4})(?=\s|$))?(?:\s+(-|[a-h][36])(?=\s|$))?(?:\s+\d+\s+\d+)?)?/;
const BEST = /\b(best|strongest|correct|right|good|top|next|winning) (next |possible |available )?(moves?|repl(y|ies)|responses?|continuations?|answers?|plays?)\b|\bwhat (should|would|do|does|can|could|must) (i|you|we|white|black|stockfish|the engine|the computer|blitz echo) (have )?(play|played|do|done|move|moved|choose|recommend|suggest)\b|\bwhat (now|next)\b|\bwhat to (play|do|move)\b|\bbest for (white|black|me)\b|\bhow (do|should|can|would) (i|you|we|white|black) (reply|respond|answer|continue)\b/i;
const EVAL = /\bwho (is|was|s)?\s*(winning|better|ahead|losing|worse|won|stands better)\b|\bwhos (winning|better|ahead|losing|worse)\b|\b(eval|evaluat\w*|analy[sz]e|assess|rate this position)\b|\b(am|was|is|are) (i|we|white|black) (winning|losing|better|worse|lost|ahead|behind)\b/i;
const JUDGE = /\b(is|was|would|are|how good|how bad|how about|what about|what if|should|can|could|why not|good|bad|better|mistake|blunder)\b/i;
const HERE = /\b(here|this|that|now|the|current|same) ?(position|board|spot|fen)?\b/i;
const FREE = new Set('a an the is it its was were be would are am i me my we you your do does did have has had can could should must what whats which who whos how why when if in on at of to for from by with as and or not after against following response reply respond answer continue continuation here this that now current same position board spot fen move moves play plays played playing choose recommend suggest best strongest correct right good top next winning possible available better worse bad losing lost ahead behind mistake blunder idea eval evaluate evaluation analyse analyze assess rate white black whites blacks side turn stockfish engine computer blitz echo think say according tell show give find please about then so just really game opening starting start won stands any some there done moved'.split(' '));
// "What should Black play after e4 e5?": whose move is asked for, if the question says so.
const askedFor = text => { // "The best reply to White's move e4" isn't White's move
  const m = /\b(?:should|would|does|do|did|can|could|must|for|as) (white|black)\b|\b(white|black)(?:['’]?s)? (?:best |next |strongest |to )?(?:move|play|reply|response|answer)\b/i.exec(text.replace(/\b(?:to|against|after|for) (?:white|black)(?:['’]?s)? (?:\w+ )?(?:move|play|reply|answer)\b(?!\s*$)/gi, ' ')); return m ? (m[1] || m[2]).toLowerCase() : null; };
const other = c => (c === 'white' ? 'black' : 'white'), Side = c => (c === 'white' ? 'White' : 'Black');

// { kind: 'best' | 'eval' | 'move', move?, and where: fen, line, game: { last | number }, or this }. Null: something else.
export function aboutPosition(typed) {
  const f = FEN.exec(typed), text = polite(f ? typed.replace(f[0], ' ') : typed);
  const kind = EVAL.test(text) ? 'eval' : BEST.test(text) ? 'best' : null;
  const words = tokens(text), found = words.map(asMove), moves = found.filter(Boolean);
  if (f) {
    const said = /\b(white|black)(?:s)? (?:to (?:move|play)|move|turn)\b/i.exec(plain(text)), side = f[2] || (said ? said[1][0].toLowerCase() : 'w');
    const fen = `${f[1]} ${side} ${f[3] || '-'} ${f[4] || '-'} 0 1`;
    return moves.length === 1 && JUDGE.test(text) ? { kind: 'move', move: moves[0], fen } : { kind: kind || 'best', fen, guessed: !f[2] && !said };
  }
  if (/[+#]?\b(pawns?|rooks?|knights?|bishops?|queens?|kings?) (vs?|versus|against)\b/i.test(text)) return null; // an endgame by name
  // "at move 12 in my last game", "in my last game"
  const n = /\bmove (?:number |no )?(\d{1,3})\b|\b(\d{1,3})(?:st|nd|rd|th) move\b/i.exec(text), mine = /\b(?:my|our) (?:last|latest|previous|recent) (?:game|match)\b|\blast game\b/i.test(text);
  if (n || mine) {
    if (!kind || (kind === 'eval' && !n) || moves.length) return null; // "Did I win my last game?" is no question for the engine
    const rest = plain(text).split(' ').filter(w => !FREE.has(w) && !/^(last|latest|previous|recent|our|match|number|no|\d+(st|nd|rd|th)?)$/.test(w));
    return rest.length ? null : { kind, game: n ? { number: +(n[1] || n[2]) } : { last: true } };
  }
  const extra = words.filter((w, i) => !found[i]).flatMap(w => plain(w).split(' ')).filter(w => w && !FREE.has(w));
  if (extra.length) return null;
  const cut = text.split(/\b(?:after|against|following|in response to|in reply to|in answer to|respond to|reply to)\b/i), head = tokens(cut[0]).map(asMove).filter(Boolean), tail = tokens(cut.slice(1).join(' ')).map(asMove).filter(Boolean);
  if (tail.length) {
    const line = lineOf(tail); if (!line) return kind || head.length ? { kind: kind || 'move', broken: tail } : null;
    if (head.length === 1 && (JUDGE.test(cut[0]) || kind)) return { kind: 'move', move: head[0], line };
    return head.length || !kind ? null : { kind, line, side: askedFor(text) };
  }
  if (moves.length === 1 && JUDGE.test(text) && HERE.test(text.replace(/\bthe\b/gi, ' '))) return { kind: 'move', move: moves[0], this: true };
  if (moves.length === 1 && /\b(what if|how about|what about|should i|can i) /i.test(text)) return { kind: 'move', move: moves[0], this: true };
  if (moves.length) { const line = kind && lineOf(moves); return line ? { kind, line, side: askedFor(text) } : null; }
  return kind ? { kind, this: true } : null;
}

// ------------------------------------------------------------ the position
const WRONG = { ERR_KINGS: 'Each side needs exactly one king.', ERR_EMPTY: 'That board is empty.', ERR_OPPOSITE_CHECK: 'The side that isn’t to move is in check, and that can’t happen.', ERR_PAWNS_ON_BACKRANK: 'A pawn can’t stand on the first or the last row.', ERR_IMPOSSIBLE_CHECK: 'That check can’t happen in a real game.' };
// { pos } or { wrong: a sentence }.
export function positionOf(fen) {
  const s = parseFen(fen); if (s.isErr) return { wrong: 'I can’t read that position. Copy the whole FEN and try again.' };
  const p = Chess.fromSetup(s.unwrap()); if (p.isErr) return { wrong: WRONG[p.error.message] || 'That position can’t happen in a game.' };
  const b = p.unwrap().board; // more pieces than a game can have: the engine isn't made for that
  if (['white', 'black'].some(c => b[c].size() > 16 || b.pawn.intersect(b[c]).size() > 8)) return { wrong: 'That’s more pieces than one side can have.' };
  return { pos: p.unwrap() };
}
export const START = INITIAL_FEN;
export function playLine(line) { const pos = Chess.default(); for (const s of line) pos.play(parseSan(pos, s)); return pos; }

// ------------------------------------------------------------ what Stockfish says
const score = l => (l.mate !== undefined ? { type: 'mate', value: l.mate } : { type: 'cp', value: l.cp });
// The moves that follow, as players write them.
export function written(pos, ucis, most = 6) {
  const p = pos.clone(), out = [];
  for (const u of ucis.slice(0, most)) { const m = normalizeMove(p, parseUci(u)); if (!m || !p.isLegal(m)) break; const n = p.fullmoves; out.push((p.turn === 'white' ? `${n}. ` : out.length ? '' : `${n}... `) + makeSan(p, m)); p.play(m); }
  return out.join(' ');
}
// sc: for the side to move.
export function verdict(sc, turn) {
  if (sc.type === 'mate') { const who = sc.value > 0 ? turn : other(turn), n = Math.abs(sc.value); return { who, head: `${Side(who)} has checkmate in ${n}`, white: who === 'white' ? 100 : 0 }; }
  const cp = turn === 'white' ? sc.value : -sc.value, a = Math.abs(cp), who = cp > 0 ? 'white' : 'black', white = Math.round(winPct({ type: 'cp', value: cp }));
  if (a < 35) return { who: null, head: 'It’s about even', white };
  return { who, head: `${Side(who)} is ${a < 90 ? 'a little better' : a < 250 ? 'clearly better' : 'winning'}`, white, pawns: (a / 100).toFixed(1) };
}
// Asks the engine: { over } | { best, uci, sc, line, more: [{ san, white }], judged? }. move: a move as it was typed, to be judged.
export async function look(pos, engine, { move, ms = 1500 } = {}) {
  if (pos.isEnd()) return { over: pos.isCheckmate() ? { head: `It’s checkmate: ${Side(other(pos.turn))} has won` } : { head: pos.isStalemate() ? 'It’s a draw by stalemate' : 'It’s a draw, nobody has enough pieces to win' } };
  const want = move ? parseSan(pos, move) : null; if (move && !want) return { cant: move };
  const fen = makeFen(pos.toSetup()), list = (await engine.ask(fen, { ms, lines: 3 })).filter(Boolean), san = u => makeSan(pos, normalizeMove(pos, parseUci(u)));
  const top = list[0], sc = score(top), out = { fen, best: san(top.uci), uci: top.uci, sc, line: written(pos, top.pv), more: list.slice(1).map(l => ({ san: san(l.uci), sc: score(l) })) };
  if (!want) return out;
  const u = makeUci(normalizeMove(pos, want)), key = x => makeUci(normalizeMove(pos, parseUci(x))), isBest = key(top.uci) === u;
  const own = isBest ? top : list.find(l => key(l.uci) === u) || (await engine.ask(fen, { ms, lines: 1, only: [u] }))[0], after = pos.clone(); after.play(want);
  const mates = s => s.type === 'mate' && s.value < 0, s2 = score(own);
  const { cls } = classify({ isBest: isBest || after.isCheckmate(), wBest: winPct(sc), wAfter: winPct(s2), wSecond: null, allowsMate: mates(s2) && !mates(sc) });
  return { ...out, judged: { san: makeSan(pos, want), cls, label: CLASSES[cls].label, sc: s2, line: written(pos, own.pv), uci: u } };
}
export const SAID = {
  best: s => `Yes! ${s} is the best move`, excellent: s => `${s} is excellent`, good: s => `${s} is fine`, forced: s => `${s} is the only move`,
  inaccuracy: s => `${s} is a bit loose`, mistake: s => `${s} is a mistake`, miss: s => `${s} misses something`, blunder: s => `Ouch, ${s} is a blunder`,
};
