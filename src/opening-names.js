import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
// Named openings (Lichess chess-openings, CC0): [eco, name, "SAN SAN ..."] loaded on demand from /data/openings.json.
let list = null;
let byLine = null;    // a line of moves -> its number in the list
let byEnd = null;     // the position a line ends in -> the same, so a name is found whatever move order reached it
let bookSet = null;   // every position along the lines
let loading = null;
// A position without its move counters: piece placement, side to move, castling and en passant.
export const positionKey = pos => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
export function loadOpenings() {
  if (loading) return loading;
  loading = fetch('/data/openings.json').then(r => r.json()).then(async data => {
    const lines = new Map(), ends = new Map(), all = new Set(), at = new Map([['', { pos: Chess.default() }]]);
    let rested = performance.now();
    for (let i = 0; i < data.length; i++) {
      lines.set(data[i][2], i);
      let line = '', here = at.get(line);
      for (const san of data[i][2].split(' ')) { // many lines begin alike, so each position is worked out once
        line += (line && ' ') + san;
        let next = at.get(line);
        if (!next) {
          const pos = here.pos.clone(); pos.play(parseSan(pos, san));
          at.set(line, next = { pos, key: positionKey(pos) }); all.add(next.key);
        }
        here = next;
      }
      if (!ends.has(here.key)) ends.set(here.key, i);
      if (performance.now() - rested > 40) { await new Promise(r => setTimeout(r)); rested = performance.now(); } // keep the page quick
    }
    list = data; byLine = lines; byEnd = ends; bookSet = all;
    return list;
  }).catch(() => { loading = null; return null; });
  return loading;
}
export const openingsList = () => list;
// For searching: "Queen’s Gambit", "queens gambit" and "Grunfeld" find Queen's Gambit and Grünfeld.
export const searchable = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f'’‘`´]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Moves as they are typed ("1.e4 e5 2.Nf3") as they are in the list: "e4 e5 nf3".
export const searchMoves = s => String(s || '').toLowerCase().replace(/\d+\.+/g, ' ').replace(/\s+/g, ' ').trim();
// The last named opening that the given SAN moves (from the normal start) came through: { index, eco, name, plies } or null.
const played = new Map(); // moves -> { pos, key }: the same game is asked about again and again
export function openingFor(sans) {
  if (!byLine) return null;
  if (played.size > 3000) played.clear();
  let found = null, line = '', pos = Chess.default();
  for (let n = 1; n <= Math.min(sans.length, 40); n++) {
    const san = sans[n - 1].replace(/[+#!?]/g, '');
    line += (line && ' ') + san;
    let at = played.get(line);
    if (!at) {
      const m = parseSan(pos, san);
      if (!m) break;
      const after = pos.clone(); after.play(m);
      played.set(line, at = { pos: after, key: positionKey(after) });
    }
    pos = at.pos;
    const i = byLine.has(line) ? byLine.get(line) : byEnd.get(at.key);
    if (i !== undefined) found = { index: i, eco: list[i][0], name: list[i][1], plies: n };
  }
  return found;
}

// Every position reached along any named opening line, so a book position is recognised whatever move order reached it.
export const namedBookPositions = () => bookSet;
