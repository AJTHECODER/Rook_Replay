// Finds the answer in the coach's library (src/coach-library.js) that fits a typed question. No language model: the words of the question
// are compared with the ways each answer can be asked for, and rare words ("fianchetto") count more than common ones ("move").
import { GO, WRITTEN } from './coach-library.js';
import { plain } from './coach-questions.js';
import LESSONS from './lesson-data.json';
import STUDY from './opening-study-data.json';

const set = s => new Set(s.split(' '));
const SMALL = set('a an the is are was were am be been do does did i you your my me mine it its in on of to and for at as or that this these there s t so just really actually please tell explain describe give show about chess mean means can could should would will shall hey hi hello coach pls plz us we our they them if with from by have has get got some any also someone somebody people thing things called word');
const ASKING = set('how why what who when where which'), LIGHT = 0.6;
const SAME = { defence: 'defense', defences: 'defense', centre: 'center', center: 'center', colour: 'color', colours: 'color', coloured: 'colored', horse: 'knight', check: 'check', checkmating: 'checkmate', checkmated: 'checkmate', mate: 'checkmate', mates: 'checkmate', castled: 'castle', castling: 'castle', castles: 'castle', forking: 'fork', forked: 'fork', pinned: 'pin', pinning: 'pin', openings: 'opening', moves: 'move', moving: 'move', moved: 'move', pieces: 'piece', improve: 'better', improving: 'better', good: 'good', played: 'play', playing: 'play', plays: 'play', promoted: 'promotion', promote: 'promotion', promoting: 'promotion', queening: 'promotion', sacrificing: 'sacrifice', sacrifices: 'sacrifice', sac: 'sacrifice', ratings: 'rating', gm: 'grandmaster', grandmasters: 'grandmaster', important: 'good', useful: 'good', fastest: 'fast', quickly: 'fast', faster: 'fast', kid: 'kids', children: 'kids', child: 'kids', blundering: 'blunder', blunders: 'blunder', losing: 'lose', loses: 'lose', winning: 'win', wins: 'win', bongo: 'bongcloud', beginner: 'beginners', newbie: 'beginners', capturing: 'capture', captures: 'capture', taking: 'capture', passant: 'passant', practise: 'practice', analyse: 'analyze', probability: 'possibilities', possibility: 'possibilities', stalemated: 'stalemate', fianceto: 'fianchetto', fiancheto: 'fianchetto', fiancetto: 'fianchetto', wat: 'what', wats: 'what', cant: 'not', cannot: 'not', '4': 'four', '2': 'two', '3': 'three', '50': 'fifty', '960': 'chess960', oo: 'castle' };
const same = w => (Object.hasOwn(SAME, w) ? SAME[w] : null); // "constructor" is a word too
const stem = w => same(w) || (w.length > 4 && /[^s]s$/.test(w) ? same(w.slice(0, -1)) || w.slice(0, -1) : w);
const wordsOf = text => plain(String(text).replace(/\bwhat['’]?s\b/gi, 'what is').replace(/\bwho['’]?s\b/gi, 'who is').replace(/\bhow['’]?s\b/gi, 'how is').replace(/n['’]t\b/gi, ' not').replace(/-/g, ' ')).split(' ').filter(Boolean);
const keep = text => { const all = wordsOf(text), big = all.filter(w => !SMALL.has(w)); return [...new Set((big.some(w => !ASKING.has(w)) ? big : all).map(stem))]; };

// ------------------------------------------------------------ every answer: { id, title, text, go: [address, words], asks }
const lesson = Object.fromEntries(LESSONS.map(l => [l.id, l]));
const link = go => (!go ? null : go.startsWith('l:') ? ['/lessons?l=' + go.slice(2), 'Open the lesson'] : go.startsWith('p:') ? ['/puzzles?mode=themes&theme=' + go.slice(2), 'Solve puzzles like this'] : [go, GO[go]]);
const opened = names => names.flatMap(n => [`what is the plan in the ${n}`, `how do i play the ${n}`, `what is the idea of the ${n}`, `explain the ${n}`, `is the ${n} good`, `tell me about the ${n} opening`, `why play the ${n}`, `how do i beat the ${n}`, `how to play against the ${n}`]);
const NICK = { ruy: ['ruy lopez', 'spanish opening', 'spanish'], qg: ['queens gambit'], qgd: ['queens gambit declined'], kia: ['kings indian attack'], najdorf: ['najdorf', 'sicilian najdorf'], dragon: ['dragon', 'sicilian dragon'], caro: ['caro kann', 'caro kann defense', 'caro'], london: ['london system', 'london'], morphy: ['morphy defense'],
  petrov: ['petrov', 'petrov defense', 'petroff', 'russian game'], kingsgambit: ['kings gambit'], twoknights: ['two knights defense', 'two knights'], italian: ['italian game', 'italian', 'giuoco piano'], scotch: ['scotch game', 'scotch'], vienna: ['vienna game', 'vienna'], catalan: ['catalan', 'catalan opening'], english: ['english opening', 'english'], french: ['french defense', 'french'], berlin: ['berlin defense', 'berlin'], philidor: ['philidor defense'] };
export const LIBRARY = [
  ...WRITTEN.map(e => ({ title: e.title, text: e.text, go: link(e.go), moves: e.moves, asks: e.opening ? opened(e.opening) : e.ask, opening: !!e.opening })),
  ...STUDY.map(o => ({ title: o.name, text: `${o.idea} The plan: ${o.plan.map((p, i) => (i ? p[0].toLowerCase() + p.slice(1) : p[0].toLowerCase() + p.slice(1)).replace(/\.$/, '')).join('; ')}.`, go: ['/opening-study#' + o.id, 'Learn it step by step'], asks: opened(NICK[o.id] || [o.name]), opening: true })),
  ...LESSONS.filter(l => !WRITTEN.some(e => e.go === 'l:' + l.id)).map(l => ({ title: l.title, text: l.text.join(' '), go: link('l:' + l.id), asks: [`what is ${l.title.replace(/\(.*\)/, '')}`, `how does ${l.title.replace(/\(.*\)/, '')} work`] })),
].map((e, i) => ({ ...e, id: i }));

const WAYS = LIBRARY.flatMap(e => e.asks.map(a => ({ e, words: keep(a), all: wordsOf(a).join(' ') })));
const seen = new Map(); for (const w of WAYS) for (const x of new Set(w.words)) { if (!seen.has(x)) seen.set(x, new Set()); seen.get(x).add(w.e.id); }
const weight = w => (ASKING.has(w) ? LIGHT : 1 + Math.log(LIBRARY.length / (seen.has(w) ? seen.get(w).size : 0.7)));
// One letter wrong in a long word: "fianceto", "zugswang".
const near = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
};
const spell = w => (seen.has(w) || w.length < 6 ? w : [...seen.keys()].find(x => x.length > 5 && near(w, x)) || w);

// [{ e, score }], the best first. 1: exactly one of the ways to ask it.
export function find(typed) {
  const asked = keep(typed).map(spell), exact = wordsOf(typed).join(' '), W = asked.reduce((n, w) => n + weight(w), 0), best = new Map();
  if (!asked.length) return [];
  for (const way of WAYS) {
    const both = way.words.filter(w => asked.includes(w)).reduce((n, w) => n + weight(w), 0);
    if (!both) continue;
    const score = way.all === exact ? 1.01 : 2 * both / (W + way.words.reduce((n, w) => n + weight(w), 0));
    if (!best.has(way.e.id) || best.get(way.e.id).score < score) best.set(way.e.id, { e: way.e, score });
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}
export const SURE = 0.74, MAYBE = 0.42;
// { answer, also: [title] }, { maybe: [entries] } or null.
export function know(typed) {
  const list = find(typed); if (!list.length) return null;
  if (list[0].score >= SURE) return { answer: list[0].e, score: list[0].score };
  const maybe = list.filter(x => x.score >= MAYBE).slice(0, 3).map(x => x.e);
  return maybe.length ? { maybe } : null;
}
// Whether a question is about chess at all. It decides only how the coach says that it has no answer.
const CHESS = set('chess board square squares piece pieces pawn pawns knight knights bishop bishops rook rooks queen queens king kings checkmate mate check castle castling opening openings endgame endgames middlegame gambit defense defence attack fork pin skewer elo rating blitz bullet rapid classical grandmaster gm fide stockfish engine tactic tactics strategy sacrifice blunder stalemate draw resign tournament champion championship puzzle puzzles variation line file rank diagonal promotion passant zugzwang fianchetto tempo exchange move moves game games match player players capture notation pgn fen clock increment carlsen kasparov fischer tal morphy capablanca karpov anand gukesh hikaru nakamura sicilian caro kann french london italian spanish theory brilliant position');
export const isChess = typed => wordsOf(typed).some(w => CHESS.has(w) || /^[kqrbn]?x?[a-h][1-8]$/.test(w));
// A few of the answers, for buttons.
export const byTitle = t => LIBRARY.find(e => e.title === t);
