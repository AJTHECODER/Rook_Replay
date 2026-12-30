// Who won the big chess events, for "Ask your coach". New results come by themselves from the official broadcasts of Lichess
// (its public API; the worker asks every three hours). Only results that follow from the scores are kept: no text from the web is shown.
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/ +/g, ' ').trim().slice(0, 90);
const flip = n => clean(n).replace(/ \([A-Z]{3}\)$/, '').replace(/^([^,]+),\s*(.+)$/, '$2 $1');
const DAY = 86400000, HOUR = 3600000;
const PART_ONLY = /\b(stage 1|qualif\w*|round \d+|round of \d+|quarter\w*|semi\w*|play-?in|swiss \d*|group|pool|division|league|matches|teams?|3rd|third|day \d+|u\d\d|seniors?|round-? ?robin|tie-? ?breaks?|exhibition|q\d|last chance|losers?|winners?|amateurs?|futures)\b/i;
const NOT_ONE = /\b(teams?|olympiad|university|league|clubs?|\w*qualif\w*|disabilities)\b/i; // won by teams, or not one event
const UNCLEAR = /tie|play-?off|armageddon|sudden|bracket/i; // these rounds decide in ways that the plain scores don't show

// The parts of an event that have a winner of their own: "Rapid | Women", or "Rapid | Open" shown on two pages of boards.
export function partsOf(j) {
  const group = j.group, tours = group && group.tours && group.tours.length ? group.tours : [{ id: j.tour.id, name: '' }], by = new Map();
  for (const t of tours) {
    const name = clean(t.name).replace(/\s*\|?\s*Boards? [\d+\- ]+$/i, '').trim();
    if (PART_ONLY.test(name)) continue;
    if (!by.has(name)) by.set(name, []); by.get(name).push(t.id);
  }
  const title = clean(group && group.name || j.tour.name); if (NOT_ONE.test(title)) return [];
  return [...by].map(([name, ids]) => ({ name: [title, name.replace(/\s*\|?\s*(stage 2|finals?|play-?offs?|knockout( stage)?)\s*/gi, ' | ').replace(/^[ |]+|[ |]+$/g, '').replace(/ *\| *\| */g, ' | ')].filter(Boolean).join(' | '), ids }));
}
// How many rounds an event was going to have, if its format says so.
export function roundsIn(format) {
  const f = String(format || ''), swiss = /(\d+)[- ]rounds?\b/i.exec(f), all = /(\d+)[- ]players?[^,]*round[- ]robin/i.exec(f);
  if (swiss) return +swiss[1];
  return all ? (+all[1] - (all[1] % 2 ? 0 : 1)) * (/double/i.test(f) ? 2 : 1) : null;
}
const FINAL = /^(the )?(grand )?finals?\b/i;
// tours: [{ tour, rounds, players }], the pages of one part. final: { games } of the rounds called "Final", if there are any.
// Gives { win, second, score, how } or { tied: [names], score }, or null when it isn't over or the scores alone don't say who won.
export function winnerOf(tours, final, now) {
  const rounds = tours.flatMap(t => t.rounds), first = tours[0].tour, format = first.info && first.info.format || '';
  if (!rounds.length || (!final && rounds.some(r => !r.finished))) return null;
  const ended = Math.max(...rounds.filter(r => r.finished && (!final || FINAL.test(r.name))).map(r => r.finishedAt || r.startsAt || 0));
  if (!(ended > 0)) return null;
  if (final) {
    const score = new Map();
    for (const g of final.games || []) {
      const p = (g.players || []).map(x => x.name), s = { '1-0': [1, 0], '0-1': [0, 1], '½-½': [0.5, 0.5] }[g.status];
      if (p.length !== 2 || !p[0] || !p[1] || !s) return null;
      p.forEach((n, i) => score.set(n, (score.get(n) || 0) + s[i]));
    }
    const [a, b] = [...score].sort((x, y) => y[1] - x[1]);
    return score.size === 2 && a[1] > b[1] && now - ended > (rounds.every(r => r.finished) ? 6 * HOUR : 2 * DAY) /* a round that wasn't needed stays open */ ? { win: flip(a[0]), second: flip(b[0]), score: `${a[1]}–${b[1]}`, how: 'final', ended } : null;
  }
  if (/knock-?out|elimination|team/i.test(format) || rounds.some(r => UNCLEAR.test(r.name))) return null;
  const want = roundsIn(format), played = Math.max(...tours.map(t => t.rounds.length));
  if (now - ended < (want && played >= want ? 6 * HOUR : 3 * DAY)) return null; // the next round may not be listed yet, and the format can be wrong
  const by = new Map();
  for (const p of tours.flatMap(t => t.players)) {
    if (!p.name || typeof p.score !== 'number') continue;
    const k = p.fideId || p.name, x = by.get(k), n = p.played || 0;
    // Two pages of boards: each can have a part of a player's games, or all of them.
    if (!x) by.set(k, { name: p.name, score: p.score, played: n });
    else if (x.played + n <= played) { x.score += p.score; x.played += n; } else if (n > x.played) { x.score = p.score; x.played = n; }
  }
  const list = [...by.values()].sort((a, b) => b.score - a.score); if (list.length < 2) return null;
  const [a, b] = list;
  if (list.length === 2) return a.score > b.score ? { win: flip(a.name), second: flip(b.name), score: `${a.score}–${b.score}`, how: 'match', ended } : null;
  if (a.score > a.played || a.played > played) return null; // other points than 1 and ½, or a table over more than this part
  const top = list.filter(p => p.score === a.score).map(p => flip(p.name));
  return top.length === 1 ? { win: top[0], second: null, score: `${a.score}/${a.played}`, how: 'points', ended } : top.length < 5 ? { tied: top, score: `${a.score}/${a.played}`, how: 'points', ended } : null;
}
// Everything one event gives. ask(path) reads JSON from lichess.org.
export async function readEvent(id, ask, now) {
  const j = await ask(`/api/broadcast/${id}`), out = [];
  for (const part of partsOf(j).slice(0, 6)) {
    const tours = [];
    for (const t of part.ids.slice(0, 4)) { const d = t === j.tour.id ? j : await ask(`/api/broadcast/${t}`); tours.push({ tour: d.tour, rounds: d.rounds || [], players: [] }); }
    const last = tours.length === 1 ? tours[0].rounds.filter(r => FINAL.test(r.name) && r.finished) : [];
    if (!last.length && !tours.every(t => t.rounds.length && t.rounds.every(r => r.finished))) continue;
    let final = null;
    if (last.length) { final = { games: [] }; for (const r of last.slice(0, 6)) final.games.push(...((await ask(`/api/broadcast/-/-/${r.id}`)).games || [])); }
    else for (const t of tours) t.players = await ask(`/broadcast/${t.tour.id}/players`);
    const r = winnerOf(tours, final, now);
    if (r) out.push({ id: part.ids[0], name: part.name, url: tours[0].tour.url, ...r });
  }
  return out;
}

// ------------------------------------------------------------ which events, and keeping them
export const bigEvent = b => !!(b && b.tour && b.tour.name && (b.tour.tier || 0) >= 5 && !/by lichess/i.test(b.tour.name + ' ' + (b.group || '')));
export const eventKey = b => clean(b.group || b.tour.name.split(' | ')[0]);
const TABLE = 'CREATE TABLE IF NOT EXISTS chess_events (id TEXT PRIMARY KEY, data TEXT, ended INTEGER, fetched INTEGER NOT NULL)';
const GIVE_UP = 5 * DAY, BUDGET = 14; // requests in one go: the worker may only make a few
// Every three hours. An event whose winner can't be told yet is asked about again until some days after its end. What is kept stays when a request fails.
export async function updateNews(env, headers, now = Date.now()) {
  await env.DB.prepare(TABLE).run();
  let left = BUDGET;
  const ask = async path => {
    if (left-- <= 0) throw new Error('enough for now');
    const r = await fetch('https://lichess.org' + path, { headers: { ...headers, accept: 'application/json' } });
    if (!r.ok) throw new Error(`Lichess ${r.status}`);
    return r.json();
  };
  const top = await ask('/api/broadcast/top?page=1'), keys = new Map();
  for (const b of [...(top.active || []), ...(top.past && top.past.currentPageResults || [])]) if (bigEvent(b) && !keys.has(eventKey(b))) keys.set(eventKey(b), b.tour);
  if (!keys.size) return 0;
  // "seen:<name>" remembers when an event was looked at. The one looked at longest ago comes first.
  const { results } = await env.DB.prepare("SELECT id, fetched, ended FROM chess_events WHERE id LIKE 'seen:%' ORDER BY fetched DESC LIMIT 500").all(), seen = new Map(results.map(r => [r.id.slice(5), r]));
  const todo = [...keys].filter(([k]) => !seen.has(k) || now - seen.get(k).ended < GIVE_UP).sort((a, b) => (seen.has(a[0]) ? seen.get(a[0]).fetched : 0) - (seen.has(b[0]) ? seen.get(b[0]).fetched : 0));
  let kept = 0;
  const put = (id, data, ended) => env.DB.prepare('INSERT INTO chess_events (id, data, ended, fetched) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, ended = excluded.ended, fetched = excluded.fetched').bind(id, data, ended, now).run();
  for (const [k, tour] of todo) {
    if (left < 3) break;
    let list = null; try { list = await readEvent(tour.id, ask, now); } catch (e) { if (!/enough/.test(e.message)) console.log('chess event', k, e.message); }
    for (const e of list || []) { await put(e.id, JSON.stringify(e), e.ended); kept++; }
    await put('seen:' + k, null, Math.max(...(tour.dates || []), tour.createdAt || 0));
  }
  return kept;
}
export async function newsList(env) {
  await env.DB.prepare(TABLE).run();
  const { results } = await env.DB.prepare('SELECT data, fetched FROM chess_events WHERE data IS NOT NULL ORDER BY ended DESC LIMIT 300').all();
  return results.map(r => ({ ...JSON.parse(r.data), fetched: r.fetched }));
}
