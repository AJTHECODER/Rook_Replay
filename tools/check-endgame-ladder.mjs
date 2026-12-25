// Checks the endgame ladder (src/endgame-ladder-core.js) against the endgame tablebase, where every position with so few
// pieces is solved: each step has to be a win, and it is played out with the best moves for both sides until the step is
// climbed. The games are written to tests/endgame-ladder-lines.json.
//   node check-endgame-ladder.mjs     (it asks checkblitz.com; behind a proxy: NODE_USE_ENV_PROXY=1)
import { writeFileSync } from 'fs';
import { makeFen } from 'chessops/fen';
import { normalizeMove } from 'chessops/chess';
import { makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { loadSrc } from './load-src.mjs';

const { STEPS, reached, climbed, isWon, isLost, toughest, winners } = await loadSrc('endgame-ladder-core.js');
const { setup, ending, keyOf } = await loadSrc('won-core.js');
const site = process.env.SITE || 'https://checkblitz.com';
const tableKey = pos => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ') + ' 0 1';
async function ask(pos) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(site + '/api/tablebase?fen=' + encodeURIComponent(tableKey(pos)));
    if (r.ok) return r.json();
    await new Promise(ok => setTimeout(ok, 1500 * (i + 1)));
  }
  throw new Error('the tablebase did not answer');
}
const lines = {}; let problems = 0;
await Promise.all(STEPS.map(async (step, n) => {
  const pos = setup(step.fen), me = pos.turn, seen = new Map([[keyOf(pos), 1]]), moves = [], sans = [], bad = [], only = [];
  if (me !== 'white') bad.push('White has to start');
  for (;;) {
    const t = await ask(pos), mine = pos.turn === me, good = mine ? winners(t) : null;
    if (!(mine ? isWon(t) : isLost(t))) { bad.push(`not won after ${sans.join(' ')}`); break; }
    if (mine) only.push(`${good.length}/${t.moves.length}`);
    const u = mine ? good[0].uci : toughest(t); if (!u) { bad.push('the tablebase doesn’t say how long it takes'); break; }
    const m = normalizeMove(pos, parseUci(u)); sans.push(makeSan(pos, m)); moves.push(u); pos.play(m);
    seen.set(keyOf(pos), (seen.get(keyOf(pos)) || 0) + 1);
    const end = ending(pos, me, seen);
    if (end && !end.won) { bad.push(end.why); break; }
    if (end || reached(pos, me, step.goal)) break;
  }
  if (!bad.length && !climbed(step.id, moves)) bad.push('climbed() doesn’t believe the game');
  if (step.hints.length !== 2 || step.hints.some(h => !h)) bad.push('needs two hints');
  problems += bad.length; lines[step.id] = moves;
  step.out = `${n + 1}. ${step.name}: ${bad.length ? 'PROBLEM ' + bad.join('; ') : `won, ${Math.ceil(moves.length / 2)} moves`}\n   moves that keep the win: ${only.join(' ')}\n   ${sans.join(' ')}`;
}));
console.log(STEPS.map(s => s.out).join('\n'));
console.log(problems ? `${problems} problems` : 'All ten are proven wins.');
if (!problems) writeFileSync(new URL('../tests/endgame-ladder-lines.json', import.meta.url), '{\n' + STEPS.map(s => `  "${s.id}": ${JSON.stringify(lines[s.id].join(' '))}`).join(',\n') + '\n}\n');
process.exit(problems ? 1 : 0);
