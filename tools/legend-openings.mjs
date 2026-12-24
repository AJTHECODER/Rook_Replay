// Makes src/legend-openings.json: what Tal, Capablanca and Morphy really played in the opening, for the bots in their
// style (src/legends.js). Give it a folder with Tal.pgn, Capablanca.pgn and Morphy.pgn, the game collections from
// pgnmentor.com (not kept in this repository):  node legend-openings.mjs /path/to/the/pgn/files
import { readFileSync, writeFileSync } from 'fs';
import { parsePgn, startingPosition } from 'chessops/pgn';
import { parseSan } from 'chessops/san';
import { loadSrc } from './load-src.mjs';

const { bookKey, BOOK_PLIES } = await loadSrc('legends.js');
const dir = process.argv[2];
if (!dir) throw new Error('Which folder are the PGN files in?');
const out = {};
for (const [id, file] of [['tal', 'Tal'], ['capablanca', 'Capablanca'], ['morphy', 'Morphy']]) {
  const seen = {}, count = {}, kept = new Set();
  let games = 0;
  for (const g of parsePgn(readFileSync(`${dir}/${file}.pgn`, 'latin1'))) {
    if (g.headers.get('FEN')) continue; // odds games and studies
    const side = g.headers.get('White').startsWith(file) ? 'white' : g.headers.get('Black').startsWith(file) ? 'black' : null;
    const sans = [...g.moves.mainline()].slice(0, BOOK_PLIES).map(n => n.san), id = g.headers.get('White') + g.headers.get('Black') + g.headers.get('Date') + [...g.moves.mainline()].map(n => n.san).join(' ');
    if (!side || sans.length < 4 || kept.has(id)) continue;
    kept.add(id);
    const pos = startingPosition(g.headers).unwrap();
    games++;
    for (const san of sans) {
      const m = parseSan(pos, san);
      if (!m) break;
      if (pos.turn === side) { const k = bookKey(pos); (seen[k] ||= {})[san.replace(/[+#]/g, '')] = ((seen[k] || {})[san.replace(/[+#]/g, '')] || 0) + 1; count[k] = (count[k] || 0) + 1; }
      pos.play(m);
    }
  }
  // Positions met once in a big collection say little about the player and would double the file.
  const min = games > 400 ? 2 : 1;
  out[id] = { games, pos: Object.fromEntries(Object.entries(seen).filter(([k]) => count[k] >= min).map(([k, v]) => [k, Object.entries(v).sort((a, b) => b[1] - a[1]).map(([s, n]) => s + ':' + n).join(' ')])) };
  console.log(id, games, 'games,', Object.keys(out[id].pos).length, 'positions');
}
writeFileSync('../src/legend-openings.json', JSON.stringify(out));
