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
