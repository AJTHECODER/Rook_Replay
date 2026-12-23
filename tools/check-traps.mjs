// Checks the opening traps with Stockfish and writes src/traps-data.json for the page (about 2 minutes).
//   node check-traps.mjs          checks all of them and writes the file
//   node check-traps.mjs legal    checks one, shows more, and writes nothing
// A line that starts with !! is a problem. It can't check the words: read them against the engine's lines.
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan, makeSanVariation } from 'chessops/san';
import { parseUci, makeUci } from 'chessops/util';
import { Engine, uciOf } from './engine.mjs';
import TRAPS from './traps.mjs';

const only = process.argv[2], ENGINES = 4, DEPTH = 17, here = fileURLToPath(new URL('.', import.meta.url));
const pawns = cp => Math.abs(cp) > 9000 ? (cp > 0 ? 'mate' : '-mate') : (cp / 100).toFixed(1);
let problems = 0;

async function check(engine, T) {
  const out = [], bang = t => { problems++; out.push('!! ' + t); };
  const white = T.side === 'white', steps = [], moves = [], all = [];
  let mistake = -1;
  const go = (pos, san) => { const m = parseSan(pos, san); if (!m) throw new Error('illegal move ' + san); const u = uciOf(pos, m), before = pos.clone(); pos.play(m); return { u, san, before, after: pos.clone(), mine: (before.turn === 'white') === white }; };
  const pos = Chess.default();
  for (const [text, say] of T.steps) {
    const list = text.replace('? ', '').split(' ');
    if (text.startsWith('? ')) { if (mistake >= 0 || list.length !== 1) bang('one mistake, alone in its step'); mistake = moves.length; }
    for (const s of list) { const m = go(pos, s); moves.push(m.u); all.push(m); }
    if (!say) bang('a step without text');
    steps.push([moves.length, say]);
  }
  if (mistake < 0) { bang('no mistake'); return out; }
  if (all[mistake].mine) bang('the mistake is the player’s own move');
  const p = all[mistake].before.clone(), dodge = T.dodge[0].split(' ').map(s => go(p, s));
  if (dodge[0].mine || !dodge[dodge.length - 1].mine) bang('the other line starts with the other side and ends with the player');
  for (const k of ['id', 'name', 'opening', 'idea', 'won', 'fell']) if (!T[k]) bang('no ' + k);

  // Scores for the player. The best moves of a position, and what one move is worth.
  const top = async (at, n) => (await engine.best(makeFen(at.toSetup()), DEPTH, n));
  const worth = async at => at.isCheckmate() ? 10000 : at.isEnd() ? 0 : -(await top(at, 1))[0].score;
  const also = {}, evals = [];
  // Every move the player has to find must be the best one, or as good as winning.
  const mustBeGood = async (m, key) => {
    const list = await top(m.before, 6), best = list[0].score, v = await worth(m.after);
    if (v < best - 60 && v < 300) bang(`${m.san} (${pawns(v)}) is worse than ${makeSanVariation(m.before, [parseUci(list[0].pv[0])])} (${pawns(best)})`);
    const good = list.filter(l => l.pv[0] !== makeUci(parseSan(m.before, m.san)) && (l.score >= best - 50 || (l.score >= 500 && best < 9000))).map(l => uciOf(m.before, parseUci(l.pv[0])));
    if (good.length) also[key] = good;
    out.push(`   ${key} ${m.san} ${pawns(v)}  best: ${list.slice(0, 3).map(l => pawns(l.score) + ' ' + makeSanVariation(m.before, l.pv.slice(0, 5).map(parseUci))).join(' | ')}`);
    return v;
  };
  // The way to the trap: how bad does the player's position get when the other side plays well?
  let low = 9999;
  for (const m of all.slice(0, mistake)) if (m.mine) { const v = await worth(m.after); evals.push(v); low = Math.min(low, v); }
  // The mistake must really be one.
  const before = (await top(all[mistake].before, 1))[0].score, fell = -(await worth(all[mistake].after));
  if (-before - fell > -70) bang(`${all[mistake].san} costs only ${pawns(fell + before)}`);
  if (fell < 60) bang(`after the mistake the player has only ${pawns(fell)}`);
  out.push(`   mistake ${all[mistake].san}: ${pawns(-before)} → ${pawns(fell)}`);
  for (let i = mistake + 1; i < all.length; i++) if (all[i].mine) await mustBeGood(all[i], i);
  const last = all[all.length - 1], end = last.after.isCheckmate() ? 10000 : last.mine ? await worth(last.after) : (await top(last.after, 1))[0].score;
  if (end < 60) bang(`the trap ends at ${pawns(end)}`);
  // The other line: a good answer of the other side, then the player's best.
  const d = -(await worth(dodge[0].after)), dv = await worth(dodge[0].after);
  if (dv < before - 60) bang(`${dodge[0].san} is not the best answer (${pawns(-dv)} for the player, the best gives ${pawns(-before)})`);
  let dEnd = d;
  for (let i = 0; i < dodge.length; i++) if (dodge[i].mine) dEnd = await mustBeGood(dodge[i], 'd' + i);
  low = Math.min(low, dEnd);
  if ((low < -100) !== !!T.risky) bang(`risky should be ${low < -100}: the lowest is ${pawns(low)}`);
  console.log([`${T.id}: lowest ${pawns(low)}, ends at ${pawns(end)}, other line ${pawns(dEnd)}`, ...out.filter(l => only || l.startsWith('!!') || l.includes('mistake'))].join('\n'));
  return { id: T.id, name: T.name, opening: T.opening, side: T.side, ...(T.risky ? { risky: true } : {}), ...(T.fell[1] >= 40 ? { fell: T.fell[0] } : {}), idea: T.idea, moves: moves.join(' '), mistake, steps, won: T.won, dodge: dodge.map(m => m.u).join(' '), dodgeText: T.dodge[1], also };
}

const jobs = TRAPS.filter(t => !only || t.id === only), results = new Array(jobs.length); let n = 0;
if (new Set(TRAPS.map(t => t.id)).size !== TRAPS.length) throw new Error('two traps with the same id');
await Promise.all(Array.from({ length: Math.min(ENGINES, jobs.length) }, async () => {
  const engine = await new Engine().ready();
  while (n < jobs.length) { const i = n++; try { results[i] = await check(engine, jobs[i]); } catch (e) { problems++; console.log(`!! ${jobs[i].id}: ${e.message}`); } }
  engine.p.kill();
}));
console.log(`${jobs.length} traps, ${problems} problems`);
if (!only && !problems) writeFileSync(here + '../src/traps-data.json', '[\n' + results.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
process.exit(problems ? 1 : 0);
