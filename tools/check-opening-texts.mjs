// Checks the lines on the opening pages (opening-texts.mjs) with Stockfish, about a minute.
//   node check-opening-texts.mjs                    all of them
//   node check-opening-texts.mjs "Italian Game"     one, with every score
// A line that starts with !! is a problem. It can't check the words: read them against the engine's lines.
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan, makeSan, makeSanVariation } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { Engine } from './engine.mjs';
import { readFileSync } from 'fs';
import BEST from './opening-texts.mjs';
import MORE from './opening-texts-more.mjs';

const TEXTS = { ...MORE, ...BEST }, NAMES = JSON.parse(readFileSync(new URL('../src/openings-data.json', import.meta.url), 'utf8')).map(([, n, m]) => [n.split(':')[0].trim(), m.split(' ').length, m]);
for (const n of new Set(NAMES.map(x => x[0]))) if (!TEXTS[n]) { console.log(`!! ${n}: no words`); process.exitCode = 1; }

const only = process.argv[2], DEPTH = 16;
const LOSS = 70; // the most a move may be worse than the best one, in hundredths of a pawn; a mistake costs at least LEAST
const LEAST = 45;
const seen = new Map(), jobs = []; let problems = 0;
const bang = t => { problems++; console.log('!! ' + t); };
for (const [name, T] of Object.entries(TEXTS)) {
  if (only && only !== name) continue;
  for (const k of ['idea', 'white', 'black', 'lines', 'suits', 'see', ...(BEST[name] ? ['mistake'] : [])]) if (!T[k] || !T[k].length) bang(`${name}: no ${k}`);
  // The moves that make the opening are what they are, also in a bad one. What comes after them must be good.
  const mine = NAMES.filter(x => x[0] === name).sort((a, b) => a[1] - b[1]).map(x => x[2].split(' '));
  for (const [what, moves] of T.lines) jobs.push({ name, what, moves, free: MORE[name] ? (mine.find(own => own.every((m, i) => moves.split(' ')[i] === m)) || []).length : 0 });
  if (T.mistake) jobs.push({ name, what: 'the mistake', moves: T.mistake[0], mistake: true, answer: T.mistake[1] });
}
async function check(engine, { name, what, moves, mistake, answer, free = 0 }) {
  const pos = Chess.default(), scores = [], sans = moves.split(' ');
  const top = p => { const fen = makeFen(p.toSetup()); if (!seen.has(fen)) seen.set(fen, p.isEnd() ? Promise.resolve([{ score: p.isCheckmate() ? -10000 : 0, pv: [] }]) : engine.best(fen, DEPTH, 1)); return seen.get(fen).then(l => l[0]); };
  const go = async san => { // how much the move costs
    const m = parseSan(pos, san); if (!m || makeSan(pos, m) !== san) throw new Error(`the move ${san}`);
    const best = await top(pos), better = makeSanVariation(pos, best.pv.slice(0, 4).map(parseUci)); pos.play(m);
    const now = -(await top(pos)).score, cost = best.score - now; scores.push(`${san} ${(now / 100).toFixed(1)}`); return { cost, better, now };
  };
  let worst = 0;
  for (const [i, san] of sans.entries()) {
    const { cost, better } = await go(san), last = i === sans.length - 1;
    worst = Math.max(worst, cost);
    if (!mistake && i >= free && cost > LOSS) bang(`${name}, ${what}: ${san} costs ${cost}, better ${better}`);
    if (mistake && last && worst < LEAST) bang(`${name}: the mistake ${san} costs only ${worst}`);
  }
  if (answer) { const r = await go(answer); if (r.cost > 60) bang(`${name}: ${answer} costs ${r.cost}, better ${r.better}`); if (r.now < 60) bang(`${name}: after ${answer} it is only ${r.now}`); }
  const next = pos.isEnd() ? '' : makeSanVariation(pos, (await top(pos)).pv.slice(0, 8).map(parseUci));
  if (only || mistake) console.log(`${name}, ${what}: ${only ? scores.join(', ') : scores.slice(-4).join(', ')}  then ${next}`);
}
await Promise.all(Array.from({ length: 4 }, async () => {
  const engine = await new Engine().ready();
  while (jobs.length) { const j = jobs.shift(); try { await check(engine, j); } catch (e) { bang(`${j.name}, ${j.what}: ${e.message}`); } }
  engine.p.kill();
}));
console.log(problems ? `${problems} problems` : 'All lines are fine');
process.exit(problems ? 1 : process.exitCode || 0);
