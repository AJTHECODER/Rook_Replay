// Checks the openings of the opening study with Stockfish and writes src/opening-study-data.json for the page, and
// src/opening-study-lines.json for the bot board.
//   node check-opening-study.mjs            checks all of them and writes the files (about 4 minutes)
//   node check-opening-study.mjs italian    checks some, shows more, and writes nothing
// A line that starts with !! is a problem. It can't check the words: read them against the engine's lines.
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan, makeSanVariation } from 'chessops/san';
import { parseSquare, parseUci } from 'chessops/util';
import { Engine, uciOf } from './engine.mjs';
import STUDIES from './opening-study.mjs';

const only = process.argv.slice(2), ENGINES = 4, DEPTH = 16, src = fileURLToPath(new URL('../src/', import.meta.url));
const LOSS = 75; // the most a move of the player may be worse than the best one, in hundredths of a pawn (110 in a risky opening)
const LOWEST = { white: -45, black: -80 }; // the worst a line may stand for the player, unless the opening says it is risky
const pawns = cp => (cp / 100).toFixed(1), seen = new Map();
let problems = 0;

async function check(engine, S) {
  const out = [], bang = t => { problems++; out.push('!! ' + t); }, all = [], wants = new Map(); let low = 999;
  const top = pos => { const fen = makeFen(pos.toSetup()); if (!seen.has(fen)) seen.set(fen, engine.best(fen, DEPTH, 4)); return seen.get(fen); };
  for (const k of ['id', 'name', 'side', 'first', 'idea']) if (!S[k]) bang('no ' + k);
  if (S.plan.length !== 3) bang('the plan needs 3 parts');
  if (S.lines.length !== 3) bang('an opening needs 3 lines');
  for (const [i, l] of S.lines.entries()) {
    const pos = Chess.default(), moves = [], sans = [], steps = [], also = {}, evals = [];
    const go = async san => {
      const m = parseSan(pos, san); if (!m) throw new Error(`${l.name}: illegal move ${san}`);
      const mine = pos.turn === S.side, u = uciOf(pos, m), fen = makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
      if (mine) {
        // In one opening the same position always asks for the same move, or the player could not know what to play.
        if (wants.has(fen) && wants.get(fen) !== u) bang(`${l.name}: ${san} here, but another line plays ${wants.get(fen)}`);
        wants.set(fen, u);
        const best = await top(pos), p = pos.clone(); p.play(m);
        const worth = -(await top(p))[0].score; low = Math.min(low, worth); evals.push(`${san} ${pawns(worth)}`);
        if (worth < best[0].score - (S.risky ? 110 : LOSS)) bang(`${l.name}: ${san} (${pawns(worth)}) is worse than ${makeSanVariation(pos, best[0].pv.slice(0, 5).map(parseUci))} (${pawns(best[0].score)})`);
        const good = best.map(b => ({ ...b, u: uciOf(pos, parseUci(b.pv[0])) })).filter(b => b.u !== u && b.score >= Math.max(best[0].score - 35, -60)).map(b => b.u);
        if (good.length) also[moves.length] = good;
      }
      moves.push(u); sans.push(san); pos.play(m);
    };
    for (const san of l.from ? l.from.split(' ') : []) await go(san);
    const from = moves.length;
    if (!i !== !from) bang(`${l.name}: only the main line starts from move 1`);
    if (from && !all[0].sans.join(' ').startsWith(l.from) && !(all[1] && all[1].sans.join(' ').startsWith(l.from))) bang(`${l.name}: its first moves are not in another line`);
    for (const [text, say] of l.steps) {
      for (const san of text.split(' ')) await go(san);
      if (pos.turn === S.side) bang(`${l.name}: the step ${text} does not end with the player’s move`);
      if (!say) bang(`${l.name}: ${text} has no words`);
      steps.push([moves.length, say]);
    }
    if (!l.next) bang(`${l.name}: no next`);
    for (const a of l.arrows) { const p = pos.board.get(parseSquare(a.slice(0, 2))); if (!p || p.color !== S.side) bang(`${l.name}: the arrow ${a} does not start at a piece of the player`); }
    // What the engine would play next, to read the words against.
    const next = pos.clone(), reply = (await top(pos))[0]; out.push(`   ${l.name}: ${evals.join(', ')}\n      ${sans.length} moves, then ${makeSanVariation(next, reply.pv.slice(0, 8).map(parseUci))}`);
    all.push({ name: l.name, moves, sans, from, steps, next: l.next, arrows: l.arrows, also });
  }
  if ((low < LOWEST[S.side]) !== !!S.risky) bang(`risky should be ${low < LOWEST[S.side]}: the lowest is ${pawns(low)}`);
  const first = S.first.split(' ').length;
  if (all[0].sans.slice(0, first).join(' ') !== S.first) bang('first is not the start of the main line');
  console.log([`${S.id}: lowest ${pawns(low)}`, ...out.filter(l => only.length || l.startsWith('!!'))].join('\n'));
  return {
    page: { id: S.id, name: S.name, side: S.side, first, idea: S.idea, ...(S.risky ? { risky: S.risky } : {}), plan: S.plan, lines: all.map(({ sans, moves, ...l }) => ({ ...l, moves: moves.join(' ') })) },
    board: { id: S.id, name: S.name, side: S.side, start: S.first, lines: all.map(l => l.sans.join(' ')) },
  };
}

const jobs = STUDIES.filter(s => !only.length || only.includes(s.id)), results = new Array(jobs.length); let n = 0;
if (new Set(STUDIES.map(s => s.id)).size !== STUDIES.length) throw new Error('two openings with the same id');
if (!only.length) for (const side of ['white', 'black']) {
  const list = STUDIES.filter(s => s.side === side);
  if (list.length !== 10) { problems++; console.log(`!! ${list.length} openings with ${side}`); }
  // Ganesh's rule: the free ones start with 1.e4 e5, and the others don't.
  list.forEach((s, i) => { if (s.first.startsWith('e4 e5') !== i < 5) { problems++; console.log(`!! ${s.id} is in the wrong half`); } });
}
await Promise.all(Array.from({ length: Math.min(ENGINES, jobs.length) }, async () => {
  const engine = await new Engine().ready();
  while (n < jobs.length) { const i = n++; try { results[i] = await check(engine, jobs[i]); } catch (e) { problems++; console.log(`!! ${jobs[i].id}: ${e.message}`); } }
  engine.p.kill();
}));
console.log(`${jobs.length} openings, ${problems} problems`);
if (!only.length && !problems) for (const [file, key] of [['opening-study-data.json', 'page'], ['opening-study-lines.json', 'board']]) writeFileSync(src + file, '[\n' + results.map(r => JSON.stringify(r[key])).join(',\n') + '\n]\n');
process.exit(problems ? 1 : 0);
