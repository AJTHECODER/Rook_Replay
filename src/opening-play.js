// "Play my opening": the bot steers the game into the opening you picked, then answers like real players of its level do,
// and the game notices when somebody leaves the opening. Nobody is stopped: after that it is an ordinary game.
// (The strict way, where only the book move is accepted, is `inPractice` in app.js.)
import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { cleanSan, openingById } from './openings.js';
import { positionKey } from './opening-names.js';

// How often real players must choose a move for it to count as part of the opening.
const USUAL = 0.05;
// A main line stays possible for the bot even where players of its level hardly ever choose it.
const MAIN_LINE = 0.15;

// Where each opening begins. Until then only its own lines count: 2.f4 is a fine move, but it isn't the Italian Game.
const STARTS = {
  london: ['d4 d5 Bf4', 'd4 Nf6 Bf4'], italian: ['e4 e5 Nf3 Nc6 Bc4'], ruy: ['e4 e5 Nf3 Nc6 Bb5'], qg: ['d4 d5 c4'],
  scotch: ['e4 e5 Nf3 Nc6 d4'], english: ['c4'],
  najdorf: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'e4 c5 Nf3 d6 Bb5+', 'e4 c5 c3'], french: ['e4 e6'], caro: ['e4 c6'],
  kid: ['d4 Nf6 c4 g6', 'd4 Nf6 Nf3 g6', 'd4 Nf6 Bf4 g6'], qgd: ['d4 d5 c4 e6'], scandi: ['e4 d5'], e5black: ['e4 e5'],
};

const maps = new Map();
// The opening's lines by position, so another order of moves is fine: position -> its moves, and the positions it starts from.
function mapOf(id) {
  if (maps.has(id)) return maps.get(id);
  const op = openingById(id), moves = new Map(), starts = new Set();
  const walk = (line, each) => {
    const pos = Chess.default();
    for (const san of line.split(' ')) { each(positionKey(pos), san); pos.play(parseSan(pos, san)); }
    return positionKey(pos);
  };
  for (const line of op.lines) {
    const end = walk(line, (key, san) => { if (!moves.has(key)) moves.set(key, new Map()); moves.get(key).set(cleanSan(san), san); });
    if (!moves.has(end)) moves.set(end, new Map());
  }
  for (const line of STARTS[id] || (op.start ? [op.start] : op.lines)) starts.add(walk(line, () => {}));
  maps.set(id, { moves, starts });
  return maps.get(id);
}

// What real players chose after these moves: [{ san, share }], from the rating groups in `order`, the first that has any.
function chosen(book, sans, order) {
  const entry = book && sans.length < book.maxPly && book.pos[sans.join(' ')];
  if (!entry) return [];
  const groups = entry.split('|');
  for (const i of order) {
    if (!groups[i]) continue;
    const list = groups[i].split(' ').map(x => { const k = x.lastIndexOf(':'); return { san: x.slice(0, k), n: +x.slice(k + 1) }; });
    const all = list.reduce((a, m) => a + m.n, 0);
    return list.map(m => ({ san: m.san, share: m.n / all }));
  }
  return [];
}
const GOOD_PLAYERS = [3, 4, 2, 1, 0]; // rated 1800 and up, if there are any games

// The moves that belong to the opening here, main lines first, then the most played.
function movesHere(map, begun, book, sans, pos) {
  const main = map.moves.get(positionKey(pos)) || new Map(), real = chosen(book, sans, GOOD_PLAYERS);
  const share = san => (real.find(m => cleanSan(m.san) === cleanSan(san)) || { share: 0 }).share;
  const list = [...main.values()].map(san => ({ san, main: true, share: share(san) }));
  if (begun) for (const m of real) if (m.share >= USUAL && !main.has(cleanSan(m.san))) list.push({ ...m, main: false });
  return list.sort((a, b) => b.main - a.main || b.share - a.share);
}

// How the game stands in opening `id`. sans: the moves so far; positions: the position before each of them and the one now;
// book: the human opening book (data/human-book.json).
//   { now: 'in', moves }           still in the opening; `moves` are the ones that belong to it here
//   { now: 'out', ply, san, usual } the move numbered `ply` (from 0) left it; `usual`: the move that belonged there
//   { now: 'done', ply }           the lines ended after `ply` half-moves and nobody left them
// `moves` is empty unless the game is still in the opening.
export function followOpening(id, sans, positions, book) {
  const map = mapOf(id);
  let at = { now: 'in' }, begun = map.starts.has(positionKey(positions[0]));
  const here = i => movesHere(map, begun, book, sans.slice(0, i), positions[i]);
  for (let i = 0; i < sans.length; i++) {
    const moves = at.now === 'in' ? here(i) : [];
    const key = positionKey(positions[i + 1]);
    if (map.moves.has(key)) at = { now: 'in' }; // also back in it by another order of moves
    else if (at.now === 'in' && !moves.length) at = { now: 'done', ply: i };
    else if (at.now === 'in' && !moves.some(m => cleanSan(m.san) === cleanSan(sans[i]))) {
      // The bot may answer as weaker players do. While there are games to go by, that is still the opening.
      at = { now: 'out', ply: i, san: sans[i], usual: moves[0].san, begun }; // begun: the opening was on the board before that
      if (begun && positions[i].turn !== openingById(id).side && chosen(book, sans.slice(0, i + 1), GOOD_PLAYERS).length) at = { now: 'in' };
    }
    if (map.starts.has(key)) begun = true;
  }
  if (at.now !== 'in') return { ...at, moves: [] };
  const moves = here(sans.length);
  return moves.length ? { now: 'in', moves, begun } : { now: 'done', ply: sans.length, moves };
}

// The bot's move while the game is in the opening (`at` from followOpening), or null.
// elo: its level. always: true for a bot that plays the same moves every time.
export function openingReply(at, sans, book, elo, always = false, random = Math.random) {
  if (at.now !== 'in') return null;
  let group = 0;
  if (book) book.bands.forEach((from, i) => { if (elo >= from) group = i; });
  const real = chosen(book, sans, [group, group - 1, group + 1, group - 2, group + 2]);
  const weight = new Map();
  for (const m of at.moves) if (m.main) weight.set(cleanSan(m.san), { san: m.san, w: MAIN_LINE });
  for (const m of real) {
    const k = cleanSan(m.san), old = weight.get(k);
    if (old) old.w += m.share; else if (at.begun) weight.set(k, { san: m.san, w: m.share });
  }
  // Nothing known at its own level: what good players do.
  if (!weight.size) for (const m of at.moves) weight.set(cleanSan(m.san), { san: m.san, w: m.share });
  const list = [...weight.values()];
  if (!list.length) return null;
  if (always) return list.reduce((a, b) => (b.w > a.w ? b : a)).san;
  let r = random() * list.reduce((a, m) => a + m.w, 0);
  for (const m of list) { r -= m.w; if (r <= 0) return m.san; }
  return list[list.length - 1].san;
}
