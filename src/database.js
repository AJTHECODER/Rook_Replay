// Rook_Replay games & openings database page.
import { Chess } from 'chessops/chess';
import { parseSan, makeSan } from 'chessops/san';
import { parsePgn, startingPosition } from 'chessops/pgn';
import { makeSquare, opposite } from 'chessops/util';
import PIECES from './pieces.json';
import { loadOpenings, openingFor, openingsList } from './opening-names.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SOURCES = { 'lichess-study': 'Lichess study', lichess: 'Lichess player', chesscom: 'Chess.com player', pgn: 'PGN file' };

// Historical collections published as Lichess studies (World Championship matches 1886 onwards + classics).
const STUDIES = [
  ['1858 Morphy – Anderssen', 'TyYe7iYu'], ['1886 Steinitz – Zukertort', 'beM3pwZa'], ['1889 Steinitz – Chigorin', 'D9TyW8VV'],
  ['1890 Steinitz – Gunsberg', 'QFkiT2sJ'], ['1892 Steinitz – Chigorin II', 'G6WWBFU0'], ['1894 Steinitz – Lasker', 'qyDrsjZ2'],
  ['1896 Lasker – Steinitz II', 'qQ60p6GU'], ['1907 Lasker – Marshall', '2k6CI0TT'], ['1908 Lasker – Tarrasch', 'TFFyOff1'],
  ['1909 Lasker – Janowski', 'eClAcf0a'], ['1910 Lasker – Schlechter', '0KNdpNQd'], ['1910 Lasker – Janowski', '0udqWQdc'],
  ['1921 Lasker – Capablanca', 'mUCqnOSS'], ['1927 Capablanca – Alekhine', 'G5ogxOsz'], ['1929 Alekhine – Bogoljubow', 'wnoAvzBk'],
  ['1934 Alekhine – Bogoljubow II', 'O9v2NaOU'], ['1934 Menchik – Graf', 'Mp0ruIUY'], ['1935 Alekhine – Euwe', 'vNaOB23W'],
  ['1937 Alekhine – Euwe II', 'CcnVF8Aj'], ['1948 World Championship Tournament', 'eA8PlINJ'], ['1951 Botvinnik – Bronstein', 'Niha8CRu'],
  ['1954 Botvinnik – Smyslov', 'YL4pmkIt'], ['1956 Women’s Championship Tournament', '3jHEElLY'], ['1957 Botvinnik – Smyslov II', 'MPkpQJkr'],
  ['1958 Botvinnik – Smyslov III', 'AK4EthCc'], ['1958 Rubtsova – Bykova', 'VnQkhwUy'], ['1959 Bykova – Zvorykina', 'CmPAhrt7'],
  ['1960 Botvinnik – Tal', 'wC9lnnUr'], ['1961 Botvinnik – Tal II', 'eN0uvvNe'], ['1962 Bykova – Gaprindashvili', '45nzR0lH'],
  ['1963 Botvinnik – Petrosian', '5TfavKIP'], ['1965 Gaprindashvili – Kushnir', 'TlSMeoSy'], ['1966 Petrosian – Spassky', 'hm6ViybN'],
  ['1969 Petrosian – Spassky II', '4c6eS6SH'], ['1969 Gaprindashvili – Kushnir II', 'HXq1eCqO'], ['1972 Spassky – Fischer', 'Eyl4uwTZ'],
  ['1972 Gaprindashvili – Kushnir III', 'Zk8T60Uk'], ['1975 Gaprindashvili – Alexandria', 'J2UsvFd1'], ['1978 Karpov – Korchnoi', 'iQgHCyqA'],
  ['1978 Gaprindashvili – Chiburdanidze', 'J9GGiLxm'], ['1981 Karpov – Korchnoi II', 'G4s4xOR9'], ['1981 Chiburdanidze – Alexandria', 'a1fbAQMn'],
  ['1984 Karpov – Kasparov', 'wgJ634pR'], ['1984 Chiburdanidze – Levitina', 'IWuGpo0U'], ['1985 Karpov – Kasparov II', 'b6q7gDGK'],
  ['1986 Karpov – Kasparov III', '4S5UuAGn'], ['1986 Chiburdanidze – Akhmilovskaya', 'HwxDCW4d'], ['1987 Karpov – Kasparov IV', 'dXHewez0'],
  ['1988 Chiburdanidze – Ioseliani', 'MHBZ6RQE'], ['1990 Karpov – Kasparov V', 'dOfsx9Cq'], ['1991 Chiburdanidze – Xie', 'a2qUVLj3'],
  ['1992 Fischer – Spassky II', 'DS7UPzqU'], ['1993 Kasparov – Short', 'HdrEkPSF'], ['1993 Karpov – Timman', 'oHnbE1SD'],
  ['1993 Xie – Ioseliani', 'XsNaAXrS'], ['1995 Kasparov – Anand', 'HpQRsYHb'], ['1996 Karpov – Kamsky', '2aidcLzT'],
  ['1996 Xie – Polgar', 'NA28aU3x'], ['1999 Xie – Galliamova', 'Ef87T9U8'], ['2000 Kasparov – Kramnik', 'XAbxnp53'],
  ['2004 Kramnik – Leko', '9ubc1elI'], ['2006 Kramnik – Topalov', 'huDqpKnt'], ['2007 World Championship Tournament', 'LeX7mHMl'],
  ['2008 Anand – Kramnik', 'HALtyMwL'], ['2010 Anand – Topalov', 'a3SlSwsE'], ['2011 Hou – Koneru', 'sabfoIzO'],
  ['2012 Anand – Gelfand', 'JSPeC3w6'], ['2013 Anand – Carlsen', 'PWQ5l7ky'], ['2013 Ushenina – Hou', 'tV9n1lY7'],
  ['2014 Anand – Carlsen II', 'nurfx2OL'], ['2016 Carlsen – Karjakin', 'edeMUtJW'], ['2016 Muzychuk – Hou', 'l8GckzzE'],
  ['2018 Carlsen – Caruana', '7WCFYt0R'], ['2018 Tan – Ju', 'fjMKuM8W'], ['2020 Ju – Goryachkina', '8DC5cVBx'],
];

// ---------------------------------------------------------------- data
let games = [];      // { id, w, b, we, be, r, y, ev, eco, op, src, mv }
let me = null;
let line = [];       // explorer: SAN moves from the start
let viewer = null;   // { game, sans, positions, idx }

async function api(url, opt) {
  const r = await fetch(url, Object.assign({ credentials: 'same-origin' }, opt || {}));
  if (r.status === 401) { location.href = '/login'; throw new Error('logged out'); }
  return r;
}
// Cache the database in IndexedDB so returning visits only download new games.
function idb() {
  return new Promise((res, rej) => {
    const rq = indexedDB.open('rook-replay-db', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  });
}
async function cacheGet() {
  try { const db = await idb(); return await new Promise(r => { const q = db.transaction('kv').objectStore('kv').get('games'); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); }); }
  catch (e) { return null; }
}
async function cachePut(v) {
  try { const db = await idb(); db.transaction('kv', 'readwrite').objectStore('kv').put(v, 'games'); } catch (e) {}
}
async function loadGames(fresh) {
  $('db-status').textContent = 'Loading games…';
  const meta = await (await api('/api/db/meta')).json();
  let cached = fresh ? null : await cacheGet();
  if (cached && (cached.count > meta.count || cached.maxId > meta.maxId)) cached = null; // something was deleted
  games = cached ? cached.games : [];
  let after = cached ? cached.maxId : 0;
  while (after < meta.maxId) {
    const page = await (await api('/api/db/games?limit=1000&after=' + after)).json();
    if (!page.games.length) break;
    games.push(...page.games);
    after = page.games[page.games.length - 1].id;
    $('db-status').textContent = `Loading games… ${games.length.toLocaleString()} / ${meta.count.toLocaleString()}`;
  }
  if (games.length > meta.count) { const ids = new Set(); games = games.filter(g => !ids.has(g.id) && ids.add(g.id)); }
  await cachePut({ count: meta.count, maxId: meta.maxId, games });
  renderSources(meta.sources);
  $('db-status').textContent = `${games.length.toLocaleString()} games in the database`;
  renderExplorer();
  renderSearch();
}

// ---------------------------------------------------------------- board
function positionFor(sans) {
  const pos = Chess.default();
  for (const s of sans) { const m = parseSan(pos, s); if (!m) break; pos.play(m); }
  return pos;
}
function drawBoard(el, pos, last, flipped) {
  const frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark') + (last && (sq === last.from || sq === last.to) ? ' last' : '');
    d.dataset.sq = makeSquare(sq);
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${PIECES[(p.color === 'white' ? 'w' : 'b') + p.role]}")`; d.appendChild(pc); }
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  el.replaceChildren(frag);
}
function lastMove(sans) {
  if (!sans.length) return null;
  const pos = positionFor(sans.slice(0, -1));
  const m = parseSan(pos, sans[sans.length - 1]);
  return m && m.from !== undefined ? m : m ? { to: m.to } : null;
}

// ---------------------------------------------------------------- explorer
function gamesAt(sans) {
  const prefix = sans.join(' ');
  if (!prefix) return games;
  const p2 = prefix + ' ';
  return games.filter(g => g.mv === prefix || g.mv.startsWith(p2));
}
function renderExplorer() {
  const pos = positionFor(line);
  drawBoard($('ex-board'), pos, lastMove(line), $('ex-flip').dataset.on === '1');
  const on = openingFor(line);
  $('ex-name').textContent = on ? `${on.eco} · ${on.name}` : line.length ? 'Unnamed position' : 'Starting position';
  $('ex-line').innerHTML = line.length
    ? line.map((s, i) => `${i % 2 === 0 ? `<span class="num">${i / 2 + 1}.</span>` : ''}<a href="#" data-i="${i}">${esc(s)}</a>`).join(' ')
    : '<span class="muted">Tap a move below to explore.</span>';
  for (const a of $('ex-line').querySelectorAll('a')) a.onclick = e => { e.preventDefault(); line = line.slice(0, +a.dataset.i + 1); renderExplorer(); };
  const here = gamesAt(line);
  const n = line.length;
  const stats = new Map();
  for (const g of here) {
    const mv = g.mv.split(' ')[n];
    if (!mv) continue;
    let s = stats.get(mv);
    if (!s) stats.set(mv, s = { san: mv, games: 0, w: 0, d: 0, b: 0 });
    s.games++;
    if (g.r === '1-0') s.w++; else if (g.r === '0-1') s.b++; else if (g.r === '1/2-1/2') s.d++;
  }
  const rows = [...stats.values()].sort((a, b) => b.games - a.games);
  $('ex-moves').innerHTML = rows.map(s => {
    const t = s.w + s.d + s.b || 1;
    return `<tr data-san="${esc(s.san)}"><td><b>${esc(s.san)}</b></td><td>${s.games.toLocaleString()}</td>
      <td><div class="wdl"><i class="w" style="width:${100 * s.w / t}%">${s.w / t > .14 ? Math.round(100 * s.w / t) + '%' : ''}</i><i class="d" style="width:${100 * s.d / t}%">${s.d / t > .14 ? Math.round(100 * s.d / t) + '%' : ''}</i><i class="b" style="width:${100 * s.b / t}%">${s.b / t > .14 ? Math.round(100 * s.b / t) + '%' : ''}</i></div></td></tr>`;
  }).join('') || `<tr><td colspan="3" class="muted">${games.length ? 'No database games continue from here.' : 'The database is empty — an admin can import games in the Import tab.'}</td></tr>`;
  for (const tr of $('ex-moves').querySelectorAll('tr[data-san]')) tr.onclick = () => { line = line.concat(tr.dataset.san); renderExplorer(); };
  const top = here.slice().sort((a, b) => ((b.we || 0) + (b.be || 0)) - ((a.we || 0) + (a.be || 0)) || (b.y || 0) - (a.y || 0)).slice(0, 50);
  $('ex-games-title').textContent = `Games from this position (${here.length.toLocaleString()})`;
  $('ex-games').innerHTML = gameRows(top);
  bindGameRows($('ex-games'));
  $('ex-back').disabled = !line.length;
}
function gameRows(list) {
  return list.map(g => `<tr data-id="${g.id}"><td>${esc(g.w || '?')}${g.we ? ` <span class="muted">${g.we}</span>` : ''}</td><td>${esc(g.b || '?')}${g.be ? ` <span class="muted">${g.be}</span>` : ''}</td>
    <td class="res">${esc(g.r === '1/2-1/2' ? '½–½' : g.r || '*')}</td><td>${g.y || ''}</td><td class="muted">${esc(g.ev || '')}</td><td class="muted">${esc(g.eco || '')}</td></tr>`).join('')
    || '<tr><td colspan="6" class="muted">No games.</td></tr>';
}
function bindGameRows(tbody) {
  for (const tr of tbody.querySelectorAll('tr[data-id]')) tr.onclick = () => openViewer(+tr.dataset.id);
}

// ---------------------------------------------------------------- game search
function renderSearch() {
  const pl = $('s-player').value.trim().toLowerCase();
  const y1 = parseInt($('s-from').value, 10), y2 = parseInt($('s-to').value, 10);
  const res = $('s-result').value, op = $('s-opening').value.trim().toLowerCase(), src = $('s-source').value;
  const list = games.filter(g =>
    (!pl || (g.w || '').toLowerCase().includes(pl) || (g.b || '').toLowerCase().includes(pl)) &&
    (!y1 || (g.y && g.y >= y1)) && (!y2 || (g.y && g.y <= y2)) &&
    (!res || g.r === res) && (!src || g.src === src) &&
    (!op || (g.eco || '').toLowerCase() === op || (g.op || '').toLowerCase().includes(op)));
  $('s-count').textContent = `${list.length.toLocaleString()} games found${list.length > 300 ? ' — showing the first 300' : ''}`;
  $('s-games').innerHTML = gameRows(list.slice(0, 300));
  bindGameRows($('s-games'));
}

// ---------------------------------------------------------------- openings list
function renderOpenings() {
  const list = openingsList();
  if (!list) { $('o-list').innerHTML = '<tr><td class="muted">Loading…</td></tr>'; return; }
  const q = $('o-search').value.trim().toLowerCase();
  const hits = [];
  for (let i = 0; i < list.length && hits.length < 300; i++) {
    const [eco, name, mv] = list[i];
    if (!q || name.toLowerCase().includes(q) || eco.toLowerCase() === q || mv.toLowerCase().startsWith(q)) hits.push(i);
  }
  $('o-count').textContent = `${list.length.toLocaleString()} named openings${q ? ` · ${hits.length >= 300 ? '300+' : hits.length} match` : ''}`;
  $('o-list').innerHTML = hits.map(i => {
    const [eco, name, mv] = list[i];
    const n = mv.split(' ').length;
    const inDb = gamesAt(mv.split(' ')).length;
    return `<tr><td class="mono">${eco}</td><td><b>${esc(name)}</b><div class="muted small">${esc(mv)}</div></td><td class="muted">${inDb.toLocaleString()} games</td>
      <td><div class="actions"><button class="small" data-ex="${i}">Explore</button><a class="btn small" href="/?practice=${i}&side=${n % 2 ? 'white' : 'black'}">Practise</a></div></td></tr>`;
  }).join('');
  for (const b of $('o-list').querySelectorAll('button[data-ex]')) b.onclick = () => { line = list[+b.dataset.ex][2].split(' '); tab('explorer'); renderExplorer(); };
}

// ---------------------------------------------------------------- viewer
async function openViewer(id) {
  const r = await api('/api/db/games/' + id);
  if (!r.ok) return;
  const g = (await r.json()).game;
  viewer = { game: g, sans: g.moves.split(' '), idx: g.moves.split(' ').length };
  $('viewer').hidden = false;
  $('v-title').textContent = `${g.white || '?'} – ${g.black || '?'}  ${g.result || ''}`;
  $('v-sub').textContent = [g.event, g.site && !/^https?:/.test(g.site) ? g.site : null, g.date, g.eco ? `${g.eco} ${g.opening || ''}` : g.opening].filter(Boolean).join(' · ');
  $('v-review').href = '/?dbgame=' + g.id;
  $('v-openex').href = '/?explore=' + g.id;
  $('v-source').hidden = !(g.site && /^https:\/\/(lichess\.org|www\.chess\.com)\//.test(g.site));
  if (!$('v-source').hidden) $('v-source').href = g.site;
  renderViewer();
  $('viewer').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function renderViewer() {
  const v = viewer; if (!v) return;
  const sans = v.sans.slice(0, v.idx);
  drawBoard($('v-board'), positionFor(sans), lastMove(sans), $('v-flip').dataset.on === '1');
  $('v-moves').innerHTML = v.sans.map((s, i) => `${i % 2 === 0 ? `<span class="num">${i / 2 + 1}.</span>` : ''}<a href="#" data-i="${i}" class="${i === v.idx - 1 ? 'at' : ''}">${esc(s)}</a>`).join(' ');
  for (const a of $('v-moves').querySelectorAll('a')) a.onclick = e => { e.preventDefault(); v.idx = +a.dataset.i + 1; renderViewer(); };
  const on = openingFor(sans);
  $('v-opening').textContent = on ? `${on.eco} ${on.name}` : '';
}

// ---------------------------------------------------------------- import (admin)
function log(msg) { const el = $('i-log'); el.textContent += msg + '\n'; el.scrollTop = el.scrollHeight; }
// PGN text -> rows for /api/db/import (standard chess games only).
function parseGames(text, source, ref) {
  const out = [];
  let skipped = 0;
  for (const game of parsePgn(text)) {
    const h = game.headers;
    const variant = (h.get('Variant') || 'Standard').toLowerCase();
    if (h.get('FEN') || !['standard', 'chess', 'from position'].includes(variant)) { skipped++; continue; }
    const start = startingPosition(h);
    if (start.isErr) { skipped++; continue; }
    const pos = start.value;
    const sans = [];
    for (const node of game.moves.mainline()) {
      const m = parseSan(pos, node.san);
      if (!m) break;
      sans.push(makeSan(pos, m));
      pos.play(m);
    }
    if (sans.length < 2) { skipped++; continue; }
    const date = h.get('UTCDate') || h.get('Date') || '';
    const year = parseInt(date.slice(0, 4), 10);
    const on = openingFor(sans);
    const white = h.get('White') || '', black = h.get('Black') || '';
    out.push({
      source, source_ref: ref, white, black, white_elo: h.get('WhiteElo'), black_elo: h.get('BlackElo'),
      result: h.get('Result'), date: date.replace(/\?/g, '').replace(/\.+$/, ''), year: year > 0 ? year : null,
      event: h.get('Event'), site: h.get('Site') || h.get('Link') || null, eco: (on && on.eco) || h.get('ECO') || null,
      opening: (on && on.name) || h.get('Opening') || null, moves: sans.join(' '),
      dedupe: [white, black, date, h.get('Round') || '', sans.slice(0, 40).join(' ')].join('|').slice(0, 200),
    });
  }
  return { rows: out, skipped };
}
async function upload(rows) {
  let added = 0, dup = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const r = await api('/api/db/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ games: rows.slice(i, i + 50) }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'upload failed');
    added += d.added; dup += d.skipped || 0;
  }
  return { added, dup };
}
async function proxyText(url) {
  const r = await api('/api/db/proxy?url=' + encodeURIComponent(url));
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).hostname}`);
  return r.text();
}
async function importPgnText(text, source, ref, label) {
  const { rows, skipped } = parseGames(text, source, ref);
  const { added, dup } = await upload(rows);
  log(`✓ ${label}: ${added} added${dup ? `, ${dup} already there` : ''}${skipped ? `, ${skipped} skipped (variants/odd positions)` : ''}`);
  return added;
}
let busy = false;
async function runImport(fn) {
  if (busy) return;
  busy = true;
  for (const b of document.querySelectorAll('#import button')) b.disabled = true;
  try { await fn(); } catch (e) { log('✗ ' + e.message); }
  busy = false;
  for (const b of document.querySelectorAll('#import button')) b.disabled = false;
  log('Done. Refreshing…');
  await loadGames();
}
async function importStudies(ids) {
  let total = 0;
  for (const [name, id] of ids) {
    try { total += await importPgnText(await proxyText(`https://lichess.org/api/study/${id}.pgn`), 'lichess-study', name, name); }
    catch (e) { log(`✗ ${name}: ${e.message}`); }
  }
  log(`Historical import finished: ${total} new games.`);
}
async function importLichessUser(u, max) {
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=${max}&perfType=blitz,rapid,classical,correspondence&clocks=false&evals=false&opening=true`;
  log(`Fetching up to ${max} Lichess games of ${u}…`);
  await importPgnText(await proxyText(url), 'lichess', u.toLowerCase(), `Lichess ${u}`);
}
async function importChesscomUser(u, months) {
  const arch = JSON.parse(await proxyText(`https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}/games/archives`));
  const list = (arch.archives || []).slice(-months);
  if (!list.length) { log(`✗ No Chess.com games found for ${u}.`); return; }
  for (const a of list) {
    try { await importPgnText(await proxyText(a + '/pgn'), 'chesscom', u.toLowerCase(), `Chess.com ${u} ${a.split('/').slice(-2).join('-')}`); }
    catch (e) { log(`✗ ${a}: ${e.message}`); }
  }
}
function renderSources(sources) {
  $('i-sources').innerHTML = (sources || []).map(s => `<tr><td>${esc(SOURCES[s.source] || s.source)}</td><td>${esc(s.source_ref || '')}</td><td>${s.n.toLocaleString()}</td>
    <td class="muted">${s.y1 || ''}${s.y2 && s.y2 !== s.y1 ? '–' + s.y2 : ''}</td>
    <td>${me && me.role === 'admin' ? `<button class="small danger" data-src="${esc(s.source)}" data-ref="${esc(s.source_ref == null ? '' : s.source_ref)}" data-null="${s.source_ref == null ? 1 : 0}">Remove</button>` : ''}</td></tr>`).join('')
    || '<tr><td colspan="5" class="muted">Nothing imported yet.</td></tr>';
  for (const b of $('i-sources').querySelectorAll('button[data-src]')) b.onclick = async () => {
    if (!confirm(`Remove all games from ${b.dataset.ref || b.dataset.src}?`)) return;
    await api('/api/db/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: b.dataset.src, source_ref: b.dataset.null === '1' ? null : b.dataset.ref }) });
    await loadGames(true);
  };
}

// ---------------------------------------------------------------- tabs & boot
function tab(name) {
  for (const t of ['explorer', 'search', 'openings', 'import']) {
    $(t).hidden = t !== name;
    $('t-' + t).classList.toggle('on', t === name);
  }
  if (name === 'openings') renderOpenings();
}
async function boot() {
  try {
    const st = JSON.parse(localStorage.getItem('rook-replay-settings') || '{}');
    const T = { green: ['#eeeed2', '#769656'], brown: ['#f0d9b5', '#b58863'], blue: ['#dee3e6', '#8ca2ad'], grey: ['#e3e3e3', '#a3a3a3'], purple: ['#ece4f7', '#9f87c4'], coral: ['#f6e4d8', '#d58a6e'], night: ['#a5adb8', '#4f5966'] }[st.theme];
    if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
  } catch (e) {}
  for (const t of ['explorer', 'search', 'openings', 'import']) $('t-' + t).onclick = () => tab(t);
  $('ex-back').onclick = () => { line.pop(); renderExplorer(); };
  $('ex-reset').onclick = () => { line = []; renderExplorer(); };
  for (const id of ['ex-flip', 'v-flip']) $(id).onclick = () => { $(id).dataset.on = $(id).dataset.on === '1' ? '0' : '1'; renderExplorer(); renderViewer(); };
  for (const id of ['s-player', 's-from', 's-to', 's-opening']) $(id).oninput = renderSearch;
  for (const id of ['s-result', 's-source']) $(id).onchange = renderSearch;
  $('o-search').oninput = renderOpenings;
  $('v-first').onclick = () => { viewer.idx = 0; renderViewer(); };
  $('v-prev').onclick = () => { viewer.idx = Math.max(0, viewer.idx - 1); renderViewer(); };
  $('v-next').onclick = () => { viewer.idx = Math.min(viewer.sans.length, viewer.idx + 1); renderViewer(); };
  $('v-last').onclick = () => { viewer.idx = viewer.sans.length; renderViewer(); };
  $('v-close').onclick = () => { $('viewer').hidden = true; viewer = null; };
  $('v-explore').onclick = () => { line = viewer.sans.slice(0, viewer.idx); tab('explorer'); renderExplorer(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  document.addEventListener('keydown', e => {
    if (!viewer || /input|select|textarea/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') $('v-prev').click();
    if (e.key === 'ArrowRight') $('v-next').click();
  });
  $('db-reload').onclick = () => loadGames(true);
  // import controls
  $('i-studies').innerHTML = STUDIES.map(([n, id], i) => `<label class="chk"><input type="checkbox" data-i="${i}" checked> ${esc(n)}</label>`).join('');
  $('i-all').onclick = () => { for (const c of $('i-studies').querySelectorAll('input')) c.checked = true; };
  $('i-none').onclick = () => { for (const c of $('i-studies').querySelectorAll('input')) c.checked = false; };
  $('i-go-studies').onclick = () => runImport(() => importStudies([...$('i-studies').querySelectorAll('input:checked')].map(c => STUDIES[+c.dataset.i])));
  $('i-go-lichess').onclick = () => { const u = $('i-li-user').value.trim(); if (u) runImport(() => importLichessUser(u, Math.min(2000, Math.max(1, parseInt($('i-li-max').value, 10) || 200)))); };
  $('i-go-chesscom').onclick = () => { const u = $('i-cc-user').value.trim(); if (u) runImport(() => importChesscomUser(u, Math.min(24, Math.max(1, parseInt($('i-cc-months').value, 10) || 3)))); };
  $('i-go-study').onclick = () => {
    const m = $('i-study').value.trim().match(/([A-Za-z0-9]{8})(?:\/|$|\?|#)/) || $('i-study').value.trim().match(/^([A-Za-z0-9]{8})$/);
    if (!m) { log('✗ Paste a Lichess study link like https://lichess.org/study/abcd1234'); return; }
    runImport(() => importStudies([[`Study ${m[1]}`, m[1]]]));
  };
  $('i-go-pgn').onclick = () => {
    const text = $('i-pgn').value;
    const name = $('i-pgn-name').value.trim() || 'Pasted PGN';
    if (text.trim()) runImport(() => importPgnText(text, 'pgn', name, name));
  };
  $('i-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 30 * 1024 * 1024) { log('✗ File is over 30 MB — split it into smaller files.'); return; }
    const text = await f.text();
    runImport(() => importPgnText(text, 'pgn', f.name, f.name));
  };

  const meR = await api('/api/me');
  me = (await meR.json()).user;
  $('t-import').hidden = false;
  $('i-admin').hidden = me.role !== 'admin';
  $('i-viewer-note').hidden = me.role === 'admin';
  await loadOpenings();
  tab('explorer');
  renderExplorer();
  await loadGames();
}
document.addEventListener('DOMContentLoaded', boot);
