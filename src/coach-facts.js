// "When was that game played?" and "How often is e4 played?" on /coach/ask: what a typed question asks for. No language model.
// The games come from the games database (src/ask-coach-server.js), the numbers of moves also from the opening book.
import { Chess } from 'chessops/chess';
import { makeSan, parseSan } from 'chessops/san';
import { GLUE, plain, polite } from './coach-questions.js';

// Games with a name of their own. [names, the players, the year, the exact day if the database has only the year]
export const NAMED = [
  [['immortal game'], ['Anderssen', 'Kieseritzky'], 1851, '1851.06.21'], [['evergreen game'], ['Anderssen', 'Dufresne'], 1852],
  [['opera game', 'opera house game', 'night at the opera'], ['Morphy', 'Isouard'], 1858], [['game of the century', 'century game'], ['Byrne', 'Fischer'], 1956, '1956.10.17'],
  [['kasparov immortal', 'kasparovs immortal', 'pearl of wijk aan zee'], ['Kasparov', 'Topalov'], 1999, '1999.01.20'], [['gold coins game', 'gold coin game'], ['Levitsky', 'Marshall'], 1912],
  [['immortal zugzwang game', 'immortal zugzwang', 'zugzwang immortal'], ['Saemisch', 'Nimzowitsch'], 1923], [['rubinstein immortal', 'rubinsteins immortal'], ['Rotlewi', 'Rubinstein'], 1907],
  [['peruvian immortal'], ['Canal', 'NN'], 1934], [['deep blue game', 'deep blue beats kasparov'], ['Deep Blue', 'Kasparov'], 1997, '1997.05.11'],
].map(([names, [a, b], year, date]) => ({ names, a, b, year, date }));
// The day of a game from the database: a named game's own, when only its year is there. (Deep Blue's other games of 1997 have their own days.)
export function dayOf(g) {
  if (/^\d{4}\.\d\d\.\d\d$/.test(g.date || '') || !g.year) return g.date;
  for (const n of NAMED) if (n.date && n.year === g.year && /immortal|century|beats/i.test(g.event || '') && plain(g.white + ' ' + g.black).includes(plain(n.a)) && plain(g.white + ' ' + g.black).includes(plain(n.b))) return n.date;
  return g.date;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function sayDay(date) { // "1956.10.17": "17 October 1956"
  const m = /^(\d{4})(?:\.(\d\d))?(?:\.(\d\d))?$/.exec(date || ''); if (!m) return null;
  const month = m[2] && MONTHS[+m[2] - 1]; return [month && m[3] ? +m[3] : null, month, m[1]].filter(Boolean).join(' ');
}

// ------------------------------------------------------------ moves in a question
const PIECE = { king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N', horse: 'N', pawn: '' };
const LOOKS = /^([KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h](x[a-h])?[1-8](=[QRBN])?|O-O(-O)?)[+#]?$/;
// Words as moves: "knight to f3" is Nf3, "nf3" too. "bc4" is a bishop: a pawn's capture has an x.
export function asMove(w) {
  const s = w.replace(/0-0-0/, 'O-O-O').replace(/0-0/, 'O-O').replace(/^o-o-o$/, 'O-O-O').replace(/^o-o$/, 'O-O').replace(/[!?]+$/, '');
  if (LOOKS.test(s)) return s.replace(/[+#]$/, '');
  const up = /^[nkqrb]/.test(s) ? s[0].toUpperCase() + s.slice(1) : s.replace(/^[A-H]/, c => c.toLowerCase());
  return LOOKS.test(up) ? up.replace(/[+#]$/, '') : null;
}
const spoken = text => text.replace(/\b(king|queen|rook|bishop|knight|horse|pawn)s?(?: (?:to|on|takes?(?: on)?|x))? ([a-h][1-8])\b/gi, (m, p, sq) => PIECE[p.toLowerCase()] + (/take|x/i.test(m) && !/pawn/i.test(p) ? 'x' : '') + sq.toLowerCase())
  .replace(/\bcastl(?:e|es|ing) (?:kingside|short)\b/gi, 'O-O').replace(/\bcastl(?:e|es|ing) (?:queenside|long)\b/gi, 'O-O-O');
export const tokens = text => spoken(text).replace(/(\d+)\.(\.\.)?/g, ' ').split(/[\s,;?!"“”()]+/).filter(Boolean).map(w => w.replace(/\.$/, ''));
// The moves as a line from the start, or null when one of them isn't legal there.
export function lineOf(moves) {
  const pos = Chess.default(), out = [];
  for (const s of moves) { const m = parseSan(pos, s); if (!m) return null; out.push(makeSan(pos, m)); pos.play(m); }
  return out;
}

// ------------------------------------------------------------ how often
const OFTEN = /\b(how (often|many times|common|popular|rare|usual|frequent|frequently|many games|much)|percent|percentage|what share|number of times)\b/i;
const MINE = /\b(i|my|me|ive|i've)\b/i;
const FREE = new Set('game games played play plays playing chess move moves people players player usually been white black first opening time times often common popular rare usual percent percentage percentages percentile share number many much present masters master grandmasters grandmaster frequently frequent after against following response reply answer followed other someone history total total made make chosen choose seen used use one single start starting starts opens ever then'.split(' '));
// { move, line, mine } : a move, after a line or at any time. { start } : a whole line from the first move. { last } : "this move". Null: something else.
export function aboutOften(typed) {
  const text = polite(typed); if (!OFTEN.test(text)) return null;
  const mine = MINE.test(text), [head, ...rest] = text.split(/\b(?:after|against|following|in response to|in reply to|in answer to)\b/i), split = t => { const moves = [], other = []; for (const w of tokens(t)) { const m = asMove(w); if (m) moves.push(m); else other.push(...plain(w).split(' ').filter(Boolean)); } return { moves, other }; };
  const h = split(head), t = split(rest.join(' ')), extra = [...h.other, ...t.other].filter(w => !GLUE.has(w) && !FREE.has(w));
  if (!h.moves.length && !t.moves.length && /\bcastl(e|es|ed|ing)\b/i.test(text) && !mine && !extra.filter(w => !/^castl/.test(w)).length) return { castle: true };
  if (extra.length) return null;
  if (!h.moves.length && !t.moves.length) return /\b(this|that|the) (move|opening|line)\b/i.test(text) ? { last: true, mine } : null;
  if (!h.moves.length) return null;
  if (t.moves.length) { const line = lineOf(t.moves); return line && h.moves.length === 1 ? { move: h.moves[0], line, mine } : null; }
  if (h.moves.length > 1) { const line = lineOf(h.moves); return line ? { start: line, mine } : null; }
  return { move: h.moves[0], line: [], mine };
}

// ------------------------------------------------------------ which game
const WHEN = /\b(when|what (year|date|day|month)|which (year|date|day)|how long ago|how old|what tournament|what event|where was)\b/i, PGN = /\b(pgn|the moves of|all the moves)\b/i;
const TALK = new Set('game games match matches play played plays playing happen happened happens place take took year date day month pgn moves all long ago old famous first last between beat beats beaten defeat defeated defeats lose lost loses win won wins draw drew drawn vs versus v against and chess in at the tournament event held world championship find copy download get send full text exactly exact won who result'.split(' '));
// { game } a named one, { a, b, year } two players, { whole } moves, { this: true } "that game", { who } one player. pgn: the moves are wanted.
export function aboutGame(typed) {
  const text = polite(typed), ask = WHEN.test(text), pgn = PGN.test(text), won = /\bwho won\b/i.test(text), words = ' ' + plain(text) + ' ';
  const moves = tokens(text).map(asMove).filter(Boolean);
  if (moves.length >= 6) { const line = lineOf(moves); if (line && (ask || pgn || /\b(game|played)\b/i.test(text) || moves.length >= 12)) return { whole: line, pgn }; }
  const named = NAMED.find(g => g.names.some(n => words.includes(' ' + n + ' '))); // "What is the Immortal Game?" has an answer in the library
  if (named && (ask || pgn || won || /\b(show|find|play|see)\b/i.test(text))) return { game: named, pgn };
  if (MINE.test(typed.replace(/\b(can|could|would|will) you\b/gi, ' ').replace(/\b(give|show|tell|send|get|find) me\b/gi, ' ').replace(/\bcan i (have|see|get)\b/gi, ' '))) return null; // the player's own games
  if ((ask || pgn) && /\b(this|that|the last|the) (?:chess )?(game|match)\b/i.test(text) && !words.trim().split(' ').some(w => !GLUE.has(w) && !TALK.has(w) && !/^\d+$/.test(w))) return { this: true, pgn };
  const year = (/\b(1[4-9]\d\d|20\d\d)\b/.exec(words) || [])[1];
  const clean = p => plain(p).split(' ').filter(w => w && !GLUE.has(w) && !TALK.has(w) && !/^\d+$/.test(w)).join(' ');
  const parts = plain(text).split(/ (?:vs|versus|v|against|and|beat|beats|defeat|defeated|play|played|lose to|lost to|draw with|drew with) /).map(clean).filter(Boolean);
  const versus = / (vs|versus|v|against) /.test(words);
  if (parts.length === 2 && (ask || pgn || won || versus) && parts.every(p => p.split(' ').length <= 4)) return { a: parts[0], b: parts[1], ...(year ? { year: +year } : {}), pgn };
  return null;
}
// A game as a text that every chess program can read.
export function pgnOf(g) {
  const q = s => String(s || '?').replace(/["\\]/g, ''), out = [], moves = g.moves.split(' ');
  moves.forEach((s, i) => out.push(i % 2 ? s : `${i / 2 + 1}. ${s}`)); out.push(g.result || '*');
  const lines = []; let l = ''; for (const w of out.join(' ').split(' ')) { if ((l + ' ' + w).length > 80) { lines.push(l); l = w; } else l = l ? l + ' ' + w : w; } lines.push(l);
  const [y, m = '??', d = '??'] = (dayOf(g) || '????').split('.');
  return [['Event', g.event], ['Site', g.site], ['Date', [y, m, d].join('.')], ['White', g.white], ['Black', g.black], ['Result', g.result || '*']].map(([k, v]) => `[${k} "${q(v)}"]`).join('\n') + '\n\n' + lines.join('\n') + '\n';
}

// ------------------------------------------------------------ the share of a move, from the opening book (public/data/human-book.json)
// The book has five groups of players, and in each one only moves that at least 4% of them played. So a rare move can be missing in some groups
// (then only a most can be told), and the listed moves don't add up to all games: how many reached a position is taken from the move that led there.
export const BOOK_GAMES = 2500000; // about: how many games the book was made from
const bare = s => s.replace(/[+#]/g, '');
const groupsAt = (book, line) => String(book.pos[line.map(bare).join(' ')] || '').split('|').map(part => new Map(part.split(' ').filter(Boolean).map(x => { const k = x.lastIndexOf(':'); return [x.slice(0, k), +x.slice(k + 1)]; }))).filter(m => m.size);
const sum = a => a.reduce((x, y) => x + y, 0);
// { of: games that got there, n: with this move, share, most: the share it can be at most, exact, moves: [{ san, share }] } or null when too few got there.
export function moveShare(book, line, san) {
  const g = groupsAt(book, line); if (!g.length || line.length >= book.maxPly) return null;
  const listed = sum(g.map(m => sum([...m.values()]))), before = line.length ? groupsAt(book, line.slice(0, -1)) : null;
  const of = Math.max(listed, line.length ? sum(before.map(m => m.get(bare(line[line.length - 1])) || 0)) : BOOK_GAMES); if (of < 50) return null;
  const tell = k => { const n = sum(g.map(m => m.get(k) || 0)), gone = sum(g.filter(m => !m.has(k)).map(m => sum([...m.values()]))) * 0.045; return { san: k, n, share: n / of, most: (n + gone) / of }; };
  const all = [...new Set(g.flatMap(m => [...m.keys()]))].map(tell).sort((a, b) => b.n - a.n), one = tell(bare(san));
  return { ...one, of, exact: one.n > 0 && one.most - one.share < 0.015, moves: all.filter(m => m.most - m.share < 0.015) };
}
