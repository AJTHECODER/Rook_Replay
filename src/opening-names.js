import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
// Named openings (Lichess chess-openings, CC0): [eco, name, "SAN SAN ..."] loaded on demand from /data/openings.json.
let list = null;
let byLine = null;
let loading = null;
export function loadOpenings() {
  if (loading) return loading;
  loading = fetch('/data/openings.json').then(r => r.json()).then(data => {
    list = data;
    byLine = new Map();
    data.forEach((o, i) => byLine.set(o[2], i));
    return list;
  }).catch(() => { loading = null; return null; });
  return loading;
}
export const openingsList = () => list;
// Longest named opening that the given SAN moves start with: { index, eco, name, plies } or null.
export function openingFor(sans) {
  if (!byLine) return null;
  const clean = sans.map(s => s.replace(/[+#!?]/g, ''));
  for (let n = Math.min(clean.length, 40); n > 0; n--) {
    const i = byLine.get(clean.slice(0, n).join(' '));
    if (i !== undefined) return { index: i, eco: list[i][0], name: list[i][1], plies: n };
  }
  return null;
}

// Every position reached along any named opening line (piece placement, side to move, castling and en passant;
// move counters left out), so a book position is recognised whatever move order reached it.
let bookSet = null;
export const positionKey = pos => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
export function namedBookPositions() {
  if (bookSet || !list) return bookSet;
  bookSet = new Set();
  for (const o of list) {
    const pos = Chess.default();
    for (const san of o[2].split(' ')) {
      const m = parseSan(pos, san);
      if (!m) break;
      pos.play(m);
      bookSet.add(positionKey(pos));
    }
  }
  return bookSet;
}
