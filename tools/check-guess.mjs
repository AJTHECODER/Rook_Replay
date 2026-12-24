// Checks "Guess the move" with Stockfish and writes src/guess-data.json for the page (about 4 minutes).
//   node check-guess.mjs          checks every game and writes the file
//   node check-guess.mjs opera    checks one game, shows the engine's lines, and writes nothing
// The games are in guess-games.mjs, their moves come from src/famous-games.json. At every moment that is asked, each legal
// move gets a score, so the page can tell a move that is just as good from one that throws the game away.
// The engine's answers are kept in the computer's temporary folder, so after a change of words this takes a second.
// A line that starts with !! is a problem. It can't check the words: read them against the engine's lines.
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan, makeSan, makeSanVariation } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { Engine, uciOf } from './engine.mjs';
import GAMES from './guess-games.mjs';

const only = process.argv[2], ENGINES = 4, here = fileURLToPath(new URL('.', import.meta.url));
const FAMOUS = JSON.parse(readFileSync(here + '../src/famous-games.json', 'utf8'));
const KEPT = tmpdir() + '/check-guess-engine.json', kept = existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, 'utf8')) : {};
const best = async (engine, fen, depth, n) => kept[`${depth} ${n} ${fen}`] ||= (await engine.best(fen, depth, n)).filter(Boolean);
const MATE = 9000, isMate = v => v > MATE;
const show = v => Math.abs(v) > MATE ? (v > 0 ? 'mate' : '-mate') : (v / 100).toFixed(1);
let problems = 0;

// What a move is worth next to the real one. '=' just as good, '+' good too, and for the others what is left afterwards:
// a: still better, b: about equal, c: worse, d: losing, e: mated.
const LOST = v => v >= 80 ? 'a' : v > -80 ? 'b' : v > -300 ? 'c' : v > -MATE ? 'd' : 'e';
function mark(v, real, mates) {
  if (mates) return '+'; // the real move is checkmate and this one is not
  if (isMate(real) ? isMate(v) : v >= real - 50 || (v >= 500 && real - v < 500)) return '=';
  return v >= 300 || (v >= real - 100 && v >= -50) ? '+' : LOST(v);
}

async function moment(engine, G, all, key) {
  const [name, ask, why] = key, i = all.findIndex(m => m.name === name), out = [], bang = t => { problems++; out.push(`!! ${G.id} ${name}: ${t}`); };
  if (i < 0) { bang('is not a move of the winner in this game'); return { out }; }
  if (!ask || !why) bang('no words');
  const { before, u, san } = all[i], fen = makeFen(before.toSetup()), scores = new Map();
  // Every move first, then a longer look at the best ones and at the real one.
  for (const l of await best(engine, fen, 14, 218)) scores.set(l.pv[0], l);
  const close = await best(engine, fen, 20, 6); for (const l of close) scores.set(l.pv[0], l);
  const std = new Map([...scores].map(([k, l]) => [uciOf(before, parseUci(k)), l]));
  if (!close.some(l => uciOf(before, parseUci(l.pv[0])) === u)) {
    const p = all[i].after; const l = p.isCheckmate() ? { score: 10000, pv: [] } : (await best(engine, makeFen(p.toSetup()), 19, 1)).map(x => ({ score: -x.score, pv: x.pv }))[0];
    std.set(u, { score: l.score, pv: [u, ...l.pv] });
  }
  const real = std.get(u).score, top = Math.max(...[...std.values()].map(l => l.score));
  if (!isMate(real) && top > real + 60 && real < 400) bang(`${san} (${show(real)}) is not the best move: ${show(top)}`);
  const moves = {}, same = [];
  for (const [k, l] of std) {
    if (k === u) continue;
    const p = before.clone(); p.play(parseUci(l.pv[0]));
    const m = p.isCheckmate() ? '=' : mark(l.score, real, all[i].after.isCheckmate() && isMate(l.score)); let reply = '';
    if (m > 'Z' && l.pv[1]) reply = uciOf(p, parseUci(l.pv[1]));
    if (m === '=') same.push(makeSan(before, parseUci(k)));
    moves[k] = m + reply;
  }
  const legal = [...before.allDests().values()].reduce((n, d) => n + d.size(), 0);
  if (std.size < legal) bang(`only ${std.size} of ${legal} moves have a score`);
  out.push(`${G.id} ${name} ${show(real)}${same.length ? '  as good: ' + same.join(' ') : ''}`);
  if (only) for (const [, l] of [[0, std.get(u)], ...close.map(l => [0, l])]) out.push('     ' + show(l.score) + ' ' + makeSanVariation(before, l.pv.slice(0, 14).map(parseUci)));
  return { out, data: { at: i, ask, why, moves } };
}

function read(G) {
  const g = FAMOUS.find(x => x.white.trim() === G.names[0] && x.black.trim() === G.names[1] && x.year === G.year);
  if (!g) throw new Error(G.id + ': not in famous-games.json');
  if (g.result !== (G.side === 'white' ? '1-0' : '0-1')) throw new Error(G.id + ': the player did not win');
  const pos = Chess.default(), all = [];
  for (const [i, san] of g.moves.split(' ').entries()) {
    const m = parseSan(pos, san), before = pos.clone(), mine = pos.turn === G.side; if (!m) throw new Error(`${G.id}: ${san} is not legal`);
    pos.play(m); all.push({ san, u: uciOf(before, m), before, after: pos.clone(), name: mine ? `${(i >> 1) + 1}${i % 2 ? '...' : '.'}${san}` : '' });
  }
  for (const k of ['title', 'hero', 'rival', 'place', 'story', 'end', 'lesson']) if (!G[k]) { problems++; console.log(`!! ${G.id}: no ${k}`); }
  return all;
}

const games = GAMES.filter(g => !only || g.id === only), jobs = games.flatMap(G => { const all = read(G); return G.moments.map(key => ({ G, all, key })); });
if (new Set(GAMES.map(g => g.id)).size !== GAMES.length) throw new Error('two games with the same id');
let n = 0;
await Promise.all(Array.from({ length: ENGINES }, async () => {
  const engine = await new Engine().ready();
  while (n < jobs.length) { const j = jobs[n++]; j.got = await moment(engine, j.G, j.all, j.key); console.log(j.got.out.join('\n')); }
  engine.p.kill();
}));
console.log(`${games.length} games, ${jobs.length} moments, ${problems} problems`);
writeFileSync(KEPT, JSON.stringify(kept));
if (!only && !problems) writeFileSync(here + '../src/guess-data.json', '[\n' + games.map(G => {
  const { names, moments, ...rest } = G, mine = jobs.filter(j => j.G === G);
  return JSON.stringify({ ...rest, moves: mine[0].all.map(m => m.u).join(' '), moments: mine.map(j => j.got.data) });
}).join(',\n') + '\n]\n');
process.exit(problems ? 1 : 0);
