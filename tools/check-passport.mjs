// Checks the Chess passport against the site's list of named openings: a game in an opening gets that opening's stamp, and no other.
// Run after changing src/passport-core.js: node check-passport.mjs [-v]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { makeUci } from 'chessops/util';
import { loadSrc } from './load-src.mjs';

const { STAMPS, FIRST_MOVES, stampFor } = await loadSrc('passport-core.js'), { OPENINGS } = await loadSrc('openings.js');
const uci = line => { const pos = Chess.default(); return line.split(' ').map(san => { const m = parseSan(pos, san); pos.play(m); return makeUci(m); }); };
assert.equal(new Set(STAMPS.map(s => s.id)).size, STAMPS.length);
for (const s of STAMPS) for (const line of [s.line, ...(s.also || [])]) assert.equal(stampFor(s.side, uci(line)), s.id, `${s.id}: ${line}`);
// Whoever picks an opening against the bot and plays its lines gets a stamp for it. (A Ruy Lopez is an Open Game for Black.)
for (const o of OPENINGS) { const s = STAMPS.find(x => x.opening === o.id); assert(s && s.side === o.side, 'no stamp for ' + o.id); for (const line of o.lines) assert.equal(stampFor(o.side, uci(line)), s.id, `${o.id}: ${line}`); }

// The names in openings.json, by what they begin with. The first one that fits.
const FAMILIES = {
  white: [['Italian Game', 'italian'], ['Ruy Lopez', 'ruy'], ['Scotch Game', 'scotch'], ['Vienna G', 'vienna'], ["King's Gambit", 'kingsgambit'], ['Danish Gambit', 'danish'], ['Catalan', 'catalan'], ["Queen's Gambit", 'qg'], ['Slav', 'qg'], ['Semi-Slav', 'qg'],
    ['London System', 'london'], ['English Opening', 'english'], ['Réti Opening', 'reti'], ['Trompowsky', 'trompowsky']],
  black: [['Sicilian', 'sicilian'], ['French', 'french'], ['Caro-Kann', 'caro'], ['Scandinavian', 'scandi'], ['Alekhine', 'alekhine'], ["Petrov", 'petrov'], ["Queen's Gambit Declined", 'qgd'], ['Slav Defense', 'slav'], ['Semi-Slav', 'slav|qgd'],
    ["King's Indian Defense", 'kid'], ['Grünfeld', null], ['Nimzo-Indian', 'nimzo'], ['Dutch', 'dutch'], ['Ruy Lopez', 'open'], ['Italian', 'open']],
};
let right = 0, all = 0; const wrong = new Map(), t = performance.now();
for (const [, name, line] of JSON.parse(readFileSync(new URL('../src/openings-data.json', import.meta.url), 'utf8'))) for (const side of ['white', 'black']) {
  const f = FAMILIES[side].find(([start]) => name.startsWith(start)); if (!f) continue;
  const got = stampFor(side, uci(line)); all++;
  if (String(f[1]).split('|').includes(String(got))) right++; else { const k = `${side} ${f[0]} -> ${got}`; wrong.set(k, [...(wrong.get(k) || []), `${name}: ${line}`]); }
}
if (process.argv.includes('-v')) for (const [k, list] of wrong) console.log(k, list.length, '\n   ' + list.slice(0, 3).join('\n   '));
console.log(`${STAMPS.length} stamps. ${right} of ${all} named lines get the stamp of their name (${(100 * right / all).toFixed(1)}%).`);
assert(right / all > .95, 'too many openings get another stamp; see them with -v');
const long = uci(OPENINGS[0].lines[0]).slice(0, FIRST_MOVES), t2 = performance.now();
for (let i = 0; i < 1000; i++) stampFor('white', long);
console.log(`1000 games take ${(performance.now() - t2).toFixed(0)} ms.`);
