// Fills src/chess-events.json with the big events of the last months, by the same rules as the site itself uses every three hours
// (src/chess-news.js). Run: node chess-events.mjs [words to search for]... (Lichess lists only the latest 120 broadcasts without them). Behind a proxy: NODE_USE_ENV_PROXY=1.
import { readFileSync, writeFileSync } from 'fs';
import { loadSrc } from './load-src.mjs';
const { bigEvent, eventKey, readEvent } = await loadSrc('chess-news.js');
const FILE = new URL('../src/chess-events.json', import.meta.url);
const ask = async (path, again = 2) => {
  await new Promise(r => setTimeout(r, 600));
  const r = await fetch('https://lichess.org' + path, { headers: { accept: 'application/json' } });
  if (r.status === 429 && again) { await new Promise(x => setTimeout(x, 61000)); return ask(path, again - 1); }
  if (!r.ok) throw new Error(path + ' ' + r.status); return r.json();
};
let old = { events: [] }; try { old = JSON.parse(readFileSync(FILE)); } catch (e) {}
const found = new Map(old.events.map(e => [e.id, e])), seen = new Set();
const lists = [async () => { const d = await ask('/api/broadcast/top?page=1'); return [...d.active, ...d.past.currentPageResults]; }, ...[2, 3, 4, 5].map(p => async () => (await ask('/api/broadcast/top?page=' + p)).past.currentPageResults),
  ...process.argv.slice(2).map(q => async () => (await ask('/api/broadcast/search?q=' + encodeURIComponent(q))).currentPageResults)];
for (const list of lists) for (const b of await list()) {
  if (!bigEvent(b) || seen.has(eventKey(b))) continue; seen.add(eventKey(b));
  try { for (const e of await readEvent(b.tour.id, ask, Date.now())) { found.set(e.id, e); console.log(e.name, '=>', e.win || 'tied: ' + e.tied, e.score); } } catch (e) { console.log(b.tour.name, e.message); }
}
writeFileSync(FILE, JSON.stringify({ fetched: Date.now(), events: [...found.values()].sort((a, b) => b.ended - a.ended) }, null, 1) + '\n');
