// What the bots would do in the positions of look.mjs, next to what the people did there: how much winning chance a move loses
// on average, and how often it loses 20% or more.   node calibrate.mjs look-*.jsonl
import { readFileSync } from 'fs';
import { S } from './site.mjs';
import { loadSrc } from '../load-src.mjs';

const W = await loadSrc('weak-play.js'), TRIES = 40, all = process.argv.slice(2).flatMap(f => readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l)));
const show = (name, losses, n) => console.log('  ' + name.padEnd(12), `loses ${(100 * losses.reduce((a, b) => a + b, 0) / n).toFixed(1)}%`, `| big mistakes per 40 moves ${(40 * losses.filter(x => x >= 0.2).length / n).toFixed(1)}`);
for (const who of ['people:400', 'people:1000', 'people:1600']) {
  const list = all.filter(p => p.who === who && p.played >= 0);
  const games = [...new Set(list.map(p => p.game))], per = games.map(g => list.filter(p => p.game === g)), mean = list.reduce((a, p) => a + p.loss[p.played], 0) / list.length;
  const error = Math.sqrt(per.reduce((a, l) => a + l.reduce((s, p) => s + p.loss[p.played] - mean, 0) ** 2, 0)) / list.length;
  console.log(`${list.length} positions of ${who} (people's own number is certain to about ${(100 * error).toFixed(1)}%)`);
  show('people', list.map(p => p.loss[p.played]), list.length);
  const run = f => list.flatMap(p => Array.from({ length: TRIES }, () => p.loss[p.legal.indexOf(f(p))] ?? 0));
  for (const e of [+who.slice(7)]) show('old ' + e, run(p => W.pickWeakMove(p.lines, () => p.legal, W.weakParams(e), Math.random, p.fullmove, p.endgame, p.obvious)), list.length * TRIES);
  for (const e of [+who.slice(7)]) show('bot ' + e, run(p => W.pickHumanMove(p.lines, p.legal, e, p.obvious, u => p.hangs.includes(u))), list.length * TRIES);
  for (const e of [200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400]) show('Echo ' + e, run(p => S.pickMove(p.lines, p.legal, e, p.obvious, u => p.hangs.includes(u))), list.length * TRIES);
}
