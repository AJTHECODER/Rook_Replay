// Checks the checkmate patterns (tools/mates.mjs) and writes src/mates-data.json for the page (a few seconds).
//   node check-mates.mjs          checks all of them and writes the file
//   node check-mates.mjs opera    checks one, shows more, and writes nothing
// Every exercise is checked twice: by trying every move (src/mate-search.js), and by Stockfish. It must end in its own
// pattern (mate-shapes.mjs), and no other move may be as good. It can't check the words: read them.
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { Engine } from './engine.mjs';
import { loadSrc } from './load-src.mjs';
import { anatomy, SHAPES } from './mate-shapes.mjs';
import MATES from './mates.mjs';

const { mates, forced2, legal } = await loadSrc('mate-search.js'), { why } = await loadSrc('mate-why.js');
const only = process.argv[2], here = fileURLToPath(new URL('.', import.meta.url));
let problems = 0, boards = 0;
const bang = (where, text) => { problems++; console.log(`!! ${where}: ${text}`); };
const engine = await new Engine().ready();

async function check(id, where, fen, moves) {
  boards++;
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap(), list = moves.split(' '), n = (list.length + 1) / 2, sans = [];
  if (n !== 1 && n !== 2) return bang(where, 'only mate in 1 or 2');
  if (moves.split(' ').some(u => u.length > 4)) bang(where, 'a pawn becomes a piece: the board can only make a queen');
  // Stockfish: this move is mate in n, and the next best one isn't.
  const best = await engine.best(fen, 14, 2), sf = best[0].score === 10000 - n && best[0].pv[0] === list[0] && (!best[1] || best[1].score < 10000 - n);
  if (!sf) bang(where, `Stockfish says ${best.map(l => l.pv[0] + ' ' + l.score).join(', ')}`);
  if (n === 2) {
    const one = mates(pos), two = forced2(pos);
    if (one.length) bang(where, 'there is a mate in 1: ' + one);
    if (two.join() !== list[0]) bang(where, 'the mates in 2 are ' + two);
  }
  list.forEach((u, i) => {
    const m = parseUci(u);
    if (i === list.length - 1) { const all = mates(pos); if (all.join() !== u) bang(where, `the mates are ${all}`); }
    if (!pos.isLegal(m)) throw new Error(`${where}: ${u} is not legal`);
    if (i % 2) sans.push(`(one of ${legal(pos).length})`);
    sans.push(makeSan(pos, m)); pos.play(m);
  });
  if (!pos.isCheckmate()) return bang(where, 'not checkmate');
  const A = anatomy(pos), shapes = Object.keys(SHAPES).filter(k => SHAPES[k](A));
  if (shapes.join() !== id) bang(where, `looks like ${shapes.join(' and ') || 'nothing we know'}`);
  if (only) console.log(`   ${where}: ${sans.join(' ')}\n      ${why(pos).text}`);
}

const jobs = MATES.filter(m => !only || m.id === only), seen = new Map();
for (const M of jobs) {
  for (const k of ['id', 'name', 'idea', 'spot']) if (!M[k]) bang(M.id, 'no ' + k);
  await check(M.id, M.id + ' example', ...M.show);
  for (const part of ['find', 'mix']) for (const [game, fen, moves] of M[part]) {
    if (seen.has(game)) bang(M.id, `${game} is also in ${seen.get(game)}`); seen.set(game, M.id);
    await check(M.id, `${M.id} ${part} ${game}`, fen, moves);
  }
}
engine.p.kill();
console.log(`${jobs.length} patterns, ${boards} positions, ${problems} problems`);
const small = list => list.map(([, fen, moves]) => [fen, moves]);
if (!only && !problems) writeFileSync(here + '../src/mates-data.json', '[\n' + MATES.map(m => JSON.stringify({ ...m, find: small(m.find), mix: small(m.mix) })).join(',\n') + '\n]\n');
process.exit(problems ? 1 : 0);
