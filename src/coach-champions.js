// "Champions" on /coach/ask: who won the big titles and the latest events. The old winners are in src/champions.json (looked up by hand, with
// the date); new ones come by themselves from Lichess's broadcasts (src/chess-news.js), over what src/chess-events.json holds already.
import OLD from './champions.json';
import SEED from './chess-events.json';
import { GLUE, plain, polite } from './coach-questions.js';

const norm = s => plain(s).replace(/\b(womens|woman|female|ladies|girls)\b/g, 'women').replace(/\bchess com\b/g, ' ').replace(/ +/g, ' ').trim();
const yearOf = e => +(/\b(20\d\d)\b/.exec(e.name) || [])[1] || new Date(e.ended).getFullYear();
// An event of a title above. The name must say so without anything else that could make it another event.
const wrb = (kind, who) => new RegExp(`^fide world rapid (&|and) blitz (chess )?championships? 20\\d\\d \\| ${kind} \\| ${who}$`, 'i');
const IS = [
  ['women-speed', /^(chess\.com )?women[’']?s speed chess championship 20\d\d$/i], ['speed', /^(chess\.com )?speed chess championship 20\d\d$/i],
  ['women-rapid', wrb('rapid', 'women')], ['rapid', wrb('rapid', 'open')], ['women-blitz', wrb('blitz', 'women')], ['blitz', wrb('blitz', 'open')],
  ['women-world', /^fide women[’']?s world (chess )?championship( match)? 20\d\d$/i], ['world', /^fide world (chess )?championship( match)? 20\d\d$/i],
  ['candidates', /^fide candidates( tournament)? 20\d\d(:| \|) ?open$/i],
];
export const checked = OLD.checked;
// live: what /api/ask-coach/events gave. Gives { series: [{ id, name, wins: [{ year, who, note, event }] … }], events }, the newest first.
export function champions(live = []) {
  const events = new Map(SEED.events.map(e => [e.id, { ...e, fetched: SEED.fetched }])); for (const e of live) events.set(e.id, e);
  const list = [...events.values()].sort((a, b) => b.ended - a.ended), left = [];
  const series = OLD.series.map(s => ({ ...s, wins: s.wins.map(([year, who, note]) => ({ year, who, note })) }));
  for (const e of list) {
    const is = e.win && IS.find(([, re]) => re.test(e.name)), s = is && series.find(x => x.id === is[0]), year = yearOf(e);
    if (!s) { left.push(e); continue; }
    const had = s.wins.find(w => w.year === year);
    if (had) had.event = e; else s.wins.push({ year, who: e.win, event: e });
  }
  for (const s of series) s.wins.sort((a, b) => b.year - a.year);
  return { series, events: list };
}
const WORDS = new Set('won win wins winner winners champion champions championship championships title titles latest last current now recent recently new newest event events tournament tournaments result results who whos chess news happening happenings big took final finals'.split(' '));
// { series, year }, { events: [...] }, { latest: true } or null.
export function aboutChampion(typed, { series, events }, now = new Date()) {
  let text = norm(polite(typed)), year = null;
  const y = /\b(1[89]\d\d|20\d\d)\b/.exec(text), rel = /\b(last|this) year\b/.exec(text);
  if (y) { year = +y[1]; text = text.replace(y[0], ' '); } else if (rel) { year = now.getFullYear() - (rel[1] === 'last' ? 1 : 0); text = text.replace(rel[0], ' '); }
  const words = text.split(' ').filter(w => w && !GLUE.has(w)), rest = words.filter(w => !WORDS.has(w));
  if (rest.some(w => /\d/.test(w)) || /\b(how|when|where)\b/.test(text)) return null; // only who won
  if (!rest.length) return !year && words.some(w => /^(event|tournament|result|news|happening)/.test(w)) ? { latest: true } : null;
  const same = a => a.split(' ').length === rest.length && a.split(' ').every(w => rest.includes(w)), s = series.find(x => x.asks.some(same));
  if (s) return { series: s, year };
  const want = [...new Set(rest)], women = want.includes('women');
  const fit = events.filter(e => { const have = norm(e.name).split(' '); return want.every(w => have.includes(w)) && (!year || yearOf(e) === year); });
  const plainOnes = women ? fit : [...fit.filter(e => !norm(e.name).includes('women')), ...fit.filter(e => norm(e.name).includes('women'))];
  return plainOnes.length ? { events: plainOnes.slice(0, 5) } : null;
}
export const CHAMPION_EXAMPLES = ['Who won the Speed Chess Championship?', 'Who is the world champion?', 'Who won the Candidates in 2024?', 'What are the latest results?'];
