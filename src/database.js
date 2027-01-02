// CheckBlitz games & openings database page.
import { Chess } from 'chessops/chess';
import { parseSan, makeSan } from 'chessops/san';
import { parsePgn, startingPosition } from 'chessops/pgn';
import { makeSquare, makeUci, parseUci, squareFile, squareRank, opposite } from 'chessops/util';
import { normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { glide, pieceImg, THEME_PAIRS, volume, maybeAnimate, markDragDrop } from './style.js';
import { readTextFile } from './text-file.js';
import { loadOpenings, openingFor, openingsList, searchable, searchMoves } from './opening-names.js';
import { boardImage, spoken } from './board-keys.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SOURCES = { famous: 'Famous games', broadcast: 'Top events (added automatically)', 'lichess-study': 'Historical', lichess: 'Lichess player', chesscom: 'Chess.com player', pgn: 'PGN file' };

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
let exDb = 'local';  // explorer source: local | masters | lichess
let remoteGen = 0;
let viewer = null;   // { game, sans, positions, idx }

async function api(url, opt) {
  const r = await fetch(url, Object.assign({ credentials: 'same-origin' }, opt || {}));
  if (r.status === 401) { location.href = '/login'; return new Promise(() => {}); }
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
  renderFamous();
}

// ---------------------------------------------------------------- player ratings
// Elo shown next to a name: the rating recorded in that game when there is one,
// otherwise the player's best-ever FIDE rating (★) from Wikipedia's peak-rating list.
// FIDE ratings began in 1971, so older masters (Morphy, Capablanca…) have none.
let peaks = null, peakIdx = null;
const plain = t => String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\./g, ' ').trim();
// Other spellings of the same surname found in old game records.
const SPELLINGS = { kortchnoi: 'korchnoi', kortschnoj: 'korchnoi', polugayevsky: 'polugaevsky', polugayevski: 'polugaevsky', huebner: 'hubner',
  smyslow: 'smyslov', petrosyan: 'petrosian', ljubojevich: 'ljubojevic', 'gukesh d': 'gukesh dommaraju' };
function nameKey(n) {
  let s = plain(n); s = SPELLINGS[s] || s;
  s = s.replace(/^[a-z]+(?=,|$)/, w => SPELLINGS[w] || w);
  if (s.includes(',')) { const [last, first] = s.split(',').map(x => x.trim()); return [last, first.slice(0, 1)]; }
  const p = s.split(/\s+/); return [p[p.length - 1] || '', p.length > 1 ? p[0].slice(0, 1) : ''];
}
async function loadPeaks() {
  try { peaks = await (await fetch('/data/peaks.json')).json(); } catch (e) { return; }
  peakIdx = new Map();
  const add = (k, n) => { const a = peakIdx.get(k) || new Set(); a.add(n); peakIdx.set(k, a); };
  for (const n of Object.keys(peaks)) { const [l, f] = nameKey(n); add(l + '|' + f, n); add(l + '|', n); }
  if (games.length) { renderFamous(); renderSearch(); renderExplorer(); }
}
function peakFor(name) {
  if (!peakIdx || !name) return null;
  const [l, f] = nameKey(name);
  const c = peakIdx.get(l + '|' + f) || (!f ? peakIdx.get(l + '|') : null);
  return c && c.size === 1 ? Object.assign({ name: [...c][0] }, peaks[[...c][0]]) : null;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function eloTag(name, elo) {
  if (elo) return ` <span class="elo" title="Rating at the time of this game">${elo}</span>`;
  const p = peakFor(name); if (!p) return '';
  const when = `${MONTHS[+p.d.slice(5, 7) - 1]} ${p.d.slice(0, 4)}`;
  const tip = p.x ? `${p.name}'s highest-ever FIDE rating: ${p.r} (${when})` : `${p.name}'s best FIDE rating on the lists since 1971: ${p.r} (${when}). Earlier years had no FIDE ratings.`;
  return ` <span class="elo peak" title="${esc(tip)}">★${p.r}</span>`;
}
// A row of a list is chosen by a tap anywhere on it. The keyboard and screen readers use this button in it, which looks like
// the text it holds; its click goes on to the row.
const rowButton = html => `<button type="button" class="rowgo">${html}</button>`;
// Fills a list again. Someone who chose a row with the keyboard stays in the list.
function fill(list, html) {
  const held = list.contains(document.activeElement);
  list.innerHTML = html;
  if (held) (list.querySelector('.rowgo') || $('ex-back')).focus({ preventScroll: true });
}
function playerCell(name, elo) { return esc(name || '?') + eloTag(name, elo); }

// ---------------------------------------------------------------- board
function positionFor(sans) {
  const pos = Chess.default();
  for (const s of sans) { const m = parseSan(pos, s); if (!m) break; pos.play(m); }
  return pos;
}
function drawBoard(el, pos, last, flipped, said) { // said: the last move, for a screen reader
  const frag = document.createDocumentFragment();
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark') + (last && (sq === last.from || sq === last.to) ? ' last' : '');
    d.dataset.sq = makeSquare(sq);
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  el.replaceChildren(frag);
  boardImage(el, pos.board, said ? spoken(said) : '');
}
function lastMove(sans) {
  if (!sans.length) return null;
  const pos = positionFor(sans.slice(0, -1));
  const m = parseSan(pos, sans[sans.length - 1]);
  return m && m.from !== undefined ? m : m ? { to: m.to } : null;
}

// ---------------------------------------------------------------- evaluation bar (Stockfish 19 in a web worker)
const EVAL_KEY = 'rook-replay-dbeval';
let evalOn = true;
try { evalOn = localStorage.getItem(EVAL_KEY) !== 'off'; } catch (e) {}
const analyzer = {
  w: null, cur: null, pending: null, busy: false,
  start() {
    if (this.w) return;
    try { this.w = new Worker('/engine/stockfish-19-lite-single.js'); } catch (e) { this.w = null; return; }
    this.w.onmessage = e => this.onLine(String(e.data));
    this.w.onerror = () => { this.failed = true; };
    this.w.postMessage('uci'); this.w.postMessage('setoption name MultiPV value 1'); this.w.postMessage('isready');
  },
  request(job) { this.start(); if (!this.w) return; this.pending = job; if (this.busy) this.w.postMessage('stop'); else this.next(); },
  // The board shows a position without an evaluation now: what still comes is about another one.
  halt() { this.pending = null; this.cur = null; if (this.busy && this.w) this.w.postMessage('stop'); },
  next() {
    const j = this.pending; if (!j) return;
    this.pending = null; this.cur = j; this.busy = true;
    this.w.postMessage('position fen ' + j.fen);
    this.w.postMessage('go movetime 3000');
  },
  onLine(l) {
    if (l.startsWith('info') && l.includes(' pv ') && !l.includes('bound') && this.cur && !this.pending) {
      const t = l.split(' '), si = t.indexOf('score'), di = t.indexOf('depth'), mi = t.indexOf('multipv');
      if (mi >= 0 && t[mi + 1] !== '1') return;
      this.cur.cb({ depth: +t[di + 1], score: { type: t[si + 1], value: +t[si + 2] }, pv: t.slice(t.indexOf('pv') + 1) });
    } else if (l.startsWith('bestmove')) {
      this.busy = false;
      if (this.cur && !this.pending) this.cur.cb({ done: true });
      this.cur = null;
      this.next();
    }
  },
};
const whiteShare = ev => ev.type === 'mate' ? (ev.value > 0 ? 100 : ev.value < 0 ? 0 : 50) : 50 + 50 * (2 / (1 + Math.exp(-0.004 * ev.value)) - 1);
const fmtEval = ev => ev.type === 'mate' ? (ev.value > 0 ? '+M' : '-M') + Math.abs(ev.value) : (ev.value > 0 ? '+' : '') + (ev.value / 100).toFixed(1);
function setBar(prefix, ev, flipped, text) {
  const bar = $(prefix + '-evbar'), line = $(prefix + '-evline');
  bar.classList.toggle('off', !evalOn);
  line.hidden = !evalOn;
  if (!evalOn) return;
  bar.classList.toggle('flip', flipped);
  if (ev) {
    const sh = whiteShare(ev);
    bar.querySelector('i').style.height = sh + '%';
    bar.classList.toggle('blackfav', sh < 50);
    bar.querySelector('span').textContent = ev.type === 'mate' && ev.value === 0 ? '' : fmtEval(ev).replace('+', '');
  }
  if (text != null) line.innerHTML = text;
}
// Show the evaluation of a position (pos = chessops position) on the bar with this prefix ('ex' or 'v').
function evaluate(prefix, pos, flipped) {
  setBar(prefix, null, flipped, null);
  if (!evalOn) return;
  if (pos.isEnd()) analyzer.halt();
  if (pos.isCheckmate()) { setBar(prefix, { type: 'mate', value: pos.turn === 'white' ? -1 : 1 }, flipped, '<b>Checkmate</b>'); $(prefix + '-evbar').querySelector('span').textContent = pos.turn === 'white' ? '0-1' : '1-0'; return; }
  if (pos.isStalemate() || pos.isInsufficientMaterial()) { setBar(prefix, { type: 'cp', value: 0 }, flipped, '<b>Draw</b>'); return; }
  const fen = makeFen(pos.toSetup());
  const sign = pos.turn === 'white' ? 1 : -1;
  setBar(prefix, null, flipped, '<span class="muted">Stockfish is thinking…</span>');
  analyzer.request({ fen, cb: r => {
    if (r.done || !r.score) return;
    const ev = { type: r.score.type, value: r.score.value * sign };
    const p = pos.clone(); const sans = [];
    for (const u of r.pv.slice(0, 7)) { let m = parseUci(u); if (!m) break; if (m.from !== undefined) m = normalizeMove(p, m); if (!p.isLegal(m)) break; sans.push(makeSan(p, m)); p.play(m); }
    const n = pos.fullmoves;
    const pv = sans.map((s, i) => { const white = (pos.turn === 'white') === (i % 2 === 0); const num = n + Math.floor((i + (pos.turn === 'white' ? 0 : 1)) / 2); return (white ? num + '. ' : i === 0 ? num + '… ' : '') + s; }).join(' ');
    setBar(prefix, ev, flipped, `<b>${fmtEval(ev)}</b> · ${ev.type === 'mate' ? 'forced mate' : 'depth ' + r.depth} · ${esc(pv)}`);
  } });
}

// ---------------------------------------------------------------- explorer
// The position after these moves, whatever order they were played in. Only moves that are the same ones in another order are
// played out on a board, so it stays quick with thousands of games.
const sameMoves = (list, n) => { const side = k => list.filter((_, i) => i < n && i % 2 === k).sort().join(' '); return side(0) + '|' + side(1); };
const placeOf = sans => makeFen(positionFor(sans).toSetup()).split(' ').slice(0, 4).join(' ');
function reaches(sans) {
  const prefix = sans.join(' '), p2 = prefix + ' ', n = sans.length, known = new Map();
  if (!n) return () => true;
  const bag = sameMoves(sans, n), place = placeOf(sans);
  return mv => {
    if (mv === prefix || mv.startsWith(p2)) return true;
    if (n < 3 || mv.length < prefix.length) return false;
    const first = mv.split(' ', n); if (first.length < n) return false;
    const key = first.join(' ');
    if (!known.has(key)) known.set(key, sameMoves(first, n) === bag && placeOf(first) === place);
    return known.get(key);
  };
}
const gamesAt = sans => { const here = reaches(sans); return games.filter(g => here(g.mv)); };
function renderExplorer() {
  $('ex-games-card').hidden = false;
  if (exDb === 'human') { renderHuman(); renderNamed(); return; }
  if (exDb !== 'local') { renderRemote(); renderNamed(); return; }
  renderNamed();
  $('ex-remote-note').hidden = true;
  $('ex-moves-title').textContent = 'Moves played here';
  const pos = positionFor(line);
  drawBoard($('ex-board'), pos, lastMove(line), $('ex-flip').dataset.on === '1', line[line.length - 1]);
  evaluate('ex', pos, $('ex-flip').dataset.on === '1');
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
  fill($('ex-moves'), rows.map(s => {
    const t = s.w + s.d + s.b || 1;
    return `<tr data-san="${esc(s.san)}"><td>${rowButton(`<b>${esc(s.san)}</b>`)}</td><td>${s.games.toLocaleString()}</td>
      <td><div class="wdl"><i class="w" style="width:${100 * s.w / t}%">${s.w / t > .14 ? Math.round(100 * s.w / t) + '%' : ''}</i><i class="d" style="width:${100 * s.d / t}%">${s.d / t > .14 ? Math.round(100 * s.d / t) + '%' : ''}</i><i class="b" style="width:${100 * s.b / t}%">${s.b / t > .14 ? Math.round(100 * s.b / t) + '%' : ''}</i></div></td></tr>`;
  }).join('') || `<tr><td colspan="3" class="muted">${games.length ? 'No database games continue from here.' : 'The database is empty — an admin can import games in the Import tab.'}</td></tr>`);
  for (const tr of $('ex-moves').querySelectorAll('tr[data-san]')) tr.onclick = () => { line = line.concat(tr.dataset.san); renderExplorer(); };
  const top = here.slice().sort((a, b) => ((b.we || 0) + (b.be || 0)) - ((a.we || 0) + (a.be || 0)) || (b.y || 0) - (a.y || 0)).slice(0, 50);
  $('ex-games-title').textContent = `Games from this position (${here.length.toLocaleString()})`;
  $('ex-games').innerHTML = gameRows(top);
  bindGameRows($('ex-games'));
  $('ex-back').disabled = !line.length;
}
function gameRows(list) {
  return list.map(g => `<tr data-id="${g.id}"><td>${rowButton(playerCell(g.w, g.we))}</td><td>${playerCell(g.b, g.be)}</td>
    <td class="res">${esc(g.r === '1/2-1/2' ? '½–½' : g.r || '*')}</td><td>${g.y || ''}</td><td class="muted">${esc(g.ev || '')}</td><td class="muted">${esc(g.eco || '')}</td></tr>`).join('')
    || '<tr><td colspan="6" class="muted">No games.</td></tr>';
}
function bindGameRows(tbody) {
  for (const tr of tbody.querySelectorAll('tr[data-id]')) tr.onclick = () => openViewer(+tr.dataset.id);
}

// ---------------------------------------------------------------- Lichess explorer (Masters + all Lichess games)
// SAN line -> UCI with castling written king-to-g/c (what the Lichess explorer expects).
function uciLine(sans) {
  const pos = Chess.default(); const out = [];
  for (const s of sans) {
    const m = parseSan(pos, s); if (!m) break;
    let u = makeUci(m);
    const p = m.from !== undefined && pos.board.get(m.from), t = m.from !== undefined && pos.board.get(m.to);
    if (p && p.role === 'king' && t && t.role === 'rook' && t.color === p.color)
      u = makeSquare(m.from) + makeSquare((squareFile(m.to) > squareFile(m.from) ? 6 : 2) + squareRank(m.from) * 8);
    out.push(u); pos.play(m);
  }
  return out;
}
function drawExplorerHeader() {
  const pos = positionFor(line);
  drawBoard($('ex-board'), pos, lastMove(line), $('ex-flip').dataset.on === '1', line[line.length - 1]);
  evaluate('ex', pos, $('ex-flip').dataset.on === '1');
  const on = openingFor(line);
  $('ex-name').textContent = on ? `${on.eco} · ${on.name}` : line.length ? 'Unnamed position' : 'Starting position';
  $('ex-line').innerHTML = line.length
    ? line.map((s, i) => `${i % 2 === 0 ? `<span class="num">${i / 2 + 1}.</span>` : ''}<a href="#" data-i="${i}">${esc(s)}</a>`).join(' ')
    : '<span class="muted">Tap a move below to explore.</span>';
  for (const a of $('ex-line').querySelectorAll('a')) a.onclick = e => { e.preventDefault(); line = line.slice(0, +a.dataset.i + 1); renderExplorer(); };
  $('ex-back').disabled = !line.length;
}
const wdlBar = (w, d, b) => { const t = w + d + b || 1; const c = (n, k) => `<i class="${k}" style="width:${100 * n / t}%">${n / t > .14 ? Math.round(100 * n / t) + '%' : ''}</i>`; return `<div class="wdl">${c(w, 'w')}${c(d, 'd')}${c(b, 'b')}</div>`; };
async function renderRemote() {
  drawExplorerHeader();
  const db = exDb, gen = ++remoteGen;
  const label = db === 'masters' ? 'Masters (over-the-board games of 2200+ players since 1952)' : 'All rated online games';
  $('ex-moves-title').textContent = 'Moves played here — ' + (db === 'masters' ? 'Masters' : 'online games');
  $('ex-remote-note').hidden = false;
  $('ex-remote-note').innerHTML = `<span class="muted small">Loading ${esc(label)}…</span>`;
  let data = null, problem = null;
  try {
    const r = await api(`/api/db/lichess?db=${db}&play=${uciLine(line).join(',')}`);
    data = await r.json().catch(() => null);
    if (!r.ok) problem = data && data.needToken ? 'token' : data && data.badToken ? 'badtoken' : (data && data.error) || 'Could not reach Lichess.';
  } catch (e) { problem = 'Could not reach Lichess.'; }
  if (gen !== remoteGen || exDb !== db) return;
  if (problem) {
    $('ex-remote-note').innerHTML = problem === 'token'
      ? `<b>Lichess explorer is not switched on yet.</b><div class="muted small" style="margin-top:6px">The site owner needs a free Lichess token: log in to lichess.org → <b>lichess.org/account/oauth/token</b> → create a token (no boxes ticked) → in Cloudflare open the <b>chess2</b> Worker → Settings → Variables and Secrets → add a <b>Secret</b> named <b>LICHESS_TOKEN</b> with the token.</div>`
      : problem === 'badtoken' ? '<b>Lichess rejected the token.</b> <span class="muted small">Create a new token on lichess.org and update the LICHESS_TOKEN secret in Cloudflare.</span>'
      : `<b>${esc(problem)}</b>`;
    $('ex-moves').innerHTML = ''; $('ex-games').innerHTML = ''; $('ex-games-title').textContent = 'Games from this position';
    return;
  }
  const total = (data.white || 0) + (data.draws || 0) + (data.black || 0);
  $('ex-remote-note').innerHTML = `<span class="muted small">${esc(label)} · <b>${total.toLocaleString()}</b> games reached this position</span>`;
  fill($('ex-moves'), (data.moves || []).map(m => {
    const n = m.white + m.draws + m.black;
    return `<tr data-san="${esc(m.san)}"><td>${rowButton(`<b>${esc(m.san)}</b>`)}${m.averageRating ? ` <span class="muted small">${m.averageRating}</span>` : ''}</td><td>${n.toLocaleString()}</td><td>${wdlBar(m.white, m.draws, m.black)}</td></tr>`;
  }).join('') || '<tr><td colspan="3" class="muted">No games continue from here.</td></tr>');
  for (const tr of $('ex-moves').querySelectorAll('tr[data-san]')) tr.onclick = () => { line = line.concat(tr.dataset.san); renderExplorer(); };
  const list = [...(data.topGames || []).map(g => ({ ...g, kind: 'Top' })), ...(data.recentGames || []).map(g => ({ ...g, kind: 'Recent' }))];
  $('ex-games-title').textContent = `Games from this position (${list.length} shown — tap one to open it in the Explorer)`;
  $('ex-games').innerHTML = list.map(g => `<tr data-lid="${esc(g.id)}"><td>${rowButton(`${esc(g.white && g.white.name || '?')} <span class="muted">${g.white && g.white.rating || ''}</span>`)}</td><td>${esc(g.black && g.black.name || '?')} <span class="muted">${g.black && g.black.rating || ''}</span></td>
    <td class="res">${g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '½–½'}</td><td>${g.year || ''}</td><td class="muted">${db === 'lichess' ? g.kind + ' · ' + esc(g.speed || '') : 'Masters'}</td><td></td></tr>`).join('')
    || '<tr><td colspan="6" class="muted">No games listed.</td></tr>';
  for (const tr of $('ex-games').querySelectorAll('tr[data-lid]')) { tr.style.cursor = 'pointer'; tr.onclick = () => { location.href = `/board?lichess=${encodeURIComponent(tr.dataset.lid)}&db=${db}`; }; }
}

// ---------------------------------------------------------------- famous games
const NICKS = new Set(["Petrov's Immortal", 'Immortal Game', 'Evergreen Game', 'Opera Game', 'Immortal Draw', "Zukertort's Immortal", "Rubinstein's Immortal",
  'Gold Coins Game', 'King hunt to g1', 'Queen offered six times', 'Immortal Zugzwang Game', 'Polish Immortal', 'Peruvian Immortal', 'Uruguayan Immortal',
  'Game of the Century', 'Immortal Losing Game', 'Blue Bird Game', 'Pearl of Wijk aan Zee', "Kasparov's Immortal", "Anand's Immortal", '21st-century Immortal',
  'Steinitz – von Bardeleben', 'Deep Blue beats Kasparov', 'Greco miniature']);
function renderFamous() {
  const all = games.filter(g => g.src === 'famous' || g.src === 'broadcast');
  const fresh = all.filter(g => g.src === 'broadcast').length;
  const q = $('f-search').value.trim(), words = wordsOf(q);
  const list = all.filter(g => !q || finds(words, [g.w, g.b, g.ev, g.y, g.op].join(' ')))
    .sort((a, b) => (a.y || 0) - (b.y || 0));
  $('f-load').hidden = !(me && me.role === 'admin' && all.length - fresh < 700);
  $('f-count').textContent = all.length ? `${all.length.toLocaleString()} famous games${fresh ? ` (${fresh} added automatically from top events)` : ''}${q ? ` · ${list.length} match` : ''}${list.length > 400 ? ' — showing the first 400' : ''}`
    : (me && me.role === 'admin' ? 'Not loaded yet — tap “Load famous games” below.' : 'The site admin has not loaded the famous games yet.');
  $('f-games').innerHTML = list.slice(0, 400).map(g => {
    const parts = (g.ev || '').split(' · ');
    const nick = NICKS.has(parts[0]) ? parts[0] : g.src === 'broadcast' ? '🏆 New' : '';
    const rest = nick && g.src !== 'broadcast' ? parts.slice(1).join(' · ') : (g.ev || '');
    return `<tr data-id="${g.id}"><td>${g.y || ''}</td><td>${nick ? `<span class="nick">${g.src === 'broadcast' ? '' : '⭐ '}${esc(nick)}</span> ` : ''}<span class="muted">${esc(rest)}</span></td><td>${rowButton(playerCell(g.w, g.we))}</td><td>${playerCell(g.b, g.be)}</td><td class="res">${esc(g.r === '1/2-1/2' ? '½–½' : g.r || '*')}</td></tr>`;
  }).join('') || '<tr><td colspan="5" class="muted">No games.</td></tr>';
  bindGameRows($('f-games'));
}
async function loadFamous() {
  const btn = $('f-load-go'), msg = $('f-load-msg');
  btn.disabled = true;
  try {
    const rows = (await (await fetch('/data/famous.json')).json()).map(({ check, ...g }) => g);
    let added = 0;
    for (let i = 0; i < rows.length; i += 50) {
      msg.textContent = `Adding games… ${Math.min(i + 50, rows.length)} / ${rows.length}`;
      const r = await api('/api/db/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ games: rows.slice(i, i + 50) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'import failed');
      added += j.added || 0;
    }
    msg.textContent = `Done — ${added} games added.`;
    await loadGames(true);
  } catch (e) { msg.textContent = 'Something went wrong: ' + e.message + '. Tap the button again to continue (games already added are skipped).'; }
  btn.disabled = false;
}

// ---------------------------------------------------------------- game search
// Réti is found with Reti, and "Magnus Carlsen" with "Carlsen, Magnus" (as in game.js).
const finds = (words, t) => { t = plain(t); return words.every(w => t.includes(w)); };
const wordsOf = q => plain(q).split(/[\s,]+/).filter(Boolean);
function renderSearch() {
  const pl = wordsOf($('s-player').value);
  const y1 = parseInt($('s-from').value, 10), y2 = parseInt($('s-to').value, 10);
  const res = $('s-result').value, op = searchable($('s-opening').value), src = $('s-source').value;
  const list = games.filter(g =>
    (!pl.length || finds(pl, g.w) || finds(pl, g.b)) &&
    (!y1 || (g.y && g.y >= y1)) && (!y2 || (g.y && g.y <= y2)) &&
    (!res || g.r === res) && (!src || g.src === src) &&
    (!op || (g.eco || '').toLowerCase() === op || searchable(g.op).includes(op)));
  $('s-count').textContent = `${list.length.toLocaleString()} games found${list.length > 300 ? ' — showing the first 300' : ''}`;
  $('s-games').innerHTML = gameRows(list.slice(0, 300));
  bindGameRows($('s-games'));
}

// ---------------------------------------------------------------- openings browser
// Every named opening grouped by family (the part of the name before ':'), families grouped by ECO volume.
const VOLUMES = { A: 'A · Flank openings', B: 'B · Semi-open games (1.e4, not 1...e5)', C: 'C · Open games (1.e4 e5) and the French', D: 'D · Closed games (1.d4 d5)', E: 'E · Indian defences (1.d4 Nf6)' };
let families = null, oShown = 0;
function buildFamilies() {
  const list = openingsList();
  if (!list || families) return;
  const m = new Map();
  list.forEach((o, i) => {
    const fam = o[1].split(':')[0];
    let f = m.get(fam);
    if (!f) m.set(fam, f = { name: fam, items: [], letters: {} });
    f.items.push(i);
    f.letters[o[0][0]] = (f.letters[o[0][0]] || 0) + 1;
  });
  families = [...m.values()].map(f => {
    f.items.sort((a, b) => list[a][2].split(' ').length - list[b][2].split(' ').length || list[a][1].localeCompare(list[b][1]));
    f.vol = Object.entries(f.letters).sort((a, b) => b[1] - a[1])[0][0];
    const ecos = f.items.map(i => list[i][0]).sort();
    f.eco = ecos[0] === ecos[ecos.length - 1] ? ecos[0] : ecos[0] + '–' + ecos[ecos.length - 1];
    return f;
  }).sort((a, b) => a.vol.localeCompare(b.vol) || a.name.localeCompare(b.name));
}
function varRow(i) {
  const [eco, name, mv] = openingsList()[i];
  const n = mv.split(' ').length;
  const sub = name.includes(':') ? name.slice(name.indexOf(':') + 1).trim() : 'Main line';
  const depth = sub === 'Main line' ? 0 : sub.split(',').length - 1;
  return `<div class="ovar" style="padding-left:${4 + depth * 14}px"><span class="mono small">${eco}</span><div class="nm"><b>${esc(sub)}</b><div class="mv">${esc(mv)}</div></div>
    <button class="small" data-ex="${i}">Explore</button><a class="btn small" href="/board?practice=${i}&side=${n % 2 ? 'white' : 'black'}">Practise</a></div>`;
}
function bindVarRows(root) {
  for (const b of root.querySelectorAll('button[data-ex]')) b.onclick = () => { line = openingsList()[+b.dataset.ex][2].split(' '); tab('explorer'); renderExplorer(); };
}
function renderOpenings(more) {
  const list = openingsList();
  if (!list) { $('o-list').innerHTML = '<div class="card muted">Loading…</div>'; return; }
  buildFamilies();
  const q = searchable($('o-search').value), byMoves = searchMoves($('o-search').value);
  if (!q) {
    $('o-count').textContent = `${list.length.toLocaleString()} named openings and variations in ${families.length} families`;
    let html = '', vol = '';
    for (const [k, f] of families.entries()) {
      if (f.vol !== vol) { vol = f.vol; html += `<div class="ovol">${VOLUMES[vol] || vol}</div>`; }
      html += `<details class="ofam" data-f="${k}"><summary><b>${esc(f.name)}</b><span class="muted small">${f.eco} · ${f.items.length.toLocaleString()} ${f.items.length === 1 ? 'line' : 'lines'}</span></summary><div class="vars"></div></details>`;
    }
    $('o-list').innerHTML = html; $('o-more').hidden = true;
    for (const d of $('o-list').querySelectorAll('details.ofam')) d.ontoggle = () => {
      const box = d.querySelector('.vars');
      if (d.open && !box.innerHTML) { box.innerHTML = families[+d.dataset.f].items.map(varRow).join(''); bindVarRows(box); }
    };
    return;
  }
  // Search: every match, grouped by family, shown in pages of 400 rows.
  const hits = [];
  for (let i = 0; i < list.length; i++) {
    const [eco, name, mv] = list[i];
    if (searchable(name).includes(q) || eco.toLowerCase() === q || (byMoves && mv.toLowerCase().startsWith(byMoves))) hits.push(i);
  }
  oShown = more ? oShown + 400 : 400;
  const shown = new Set(hits.slice(0, oShown));
  $('o-count').textContent = `${hits.length.toLocaleString()} of ${list.length.toLocaleString()} openings match`;
  let html = '';
  for (const [k, f] of families.entries()) {
    const its = f.items.filter(i => shown.has(i));
    if (its.length) html += `<details class="ofam" open><summary><b>${esc(f.name)}</b><span class="muted small">${its.length.toLocaleString()} ${its.length === 1 ? 'match' : 'matches'}</span></summary><div class="vars">${its.map(varRow).join('')}</div></details>`;
  }
  $('o-list').innerHTML = html || '<div class="card muted">No opening matches that.</div>';
  bindVarRows($('o-list'));
  $('o-more').hidden = hits.length <= oShown;
  $('o-more').textContent = `Show more (${(hits.length - oShown).toLocaleString()} left)`;
}

// ---------------------------------------------------------------- named variations from the explorer position
let namedShown = 0;
const cleanSan = s => s.replace(/[+#!?]/g, '');
function renderNamed(more) {
  const list = openingsList();
  if (!list) { $('ex-named-card').hidden = true; return; }
  $('ex-named-card').hidden = false;
  const here = line.map(cleanSan), n = here.length, pre = here.join(' '), at = reaches(here);
  const hits = [];
  for (let i = 0; i < list.length; i++) {
    const mv = list[i][2];
    if (n === 0 ? true : (mv.length > pre.length && at(mv) && mv.split(' ').length > n)) hits.push(i);
  }
  hits.sort((a, b) => list[a][2].split(' ').length - list[b][2].split(' ').length || list[a][1].localeCompare(list[b][1]));
  namedShown = more ? namedShown + 100 : 40;
  $('ex-named-count').textContent = hits.length ? `${hits.length.toLocaleString()} named ${hits.length === 1 ? 'variation continues' : 'variations continue'} from this position` : 'No named variation goes further from here.';
  fill($('ex-named'), hits.slice(0, namedShown).map(i => {
    const [eco, name, mv] = list[i];
    const rest = mv.split(' ').slice(n);
    const startNo = n;
    const restTxt = rest.map((s, k) => { const ply = startNo + k; return (ply % 2 === 0 ? `${ply / 2 + 1}.` : k === 0 ? `${(ply + 1) / 2}…` : '') + s; }).join(' ');
    return `<tr data-i="${i}" style="cursor:pointer"><td class="mono small">${eco}</td><td>${rowButton(`<b>${esc(name)}</b>`)}<div class="muted small">${esc(restTxt)}</div></td></tr>`;
  }).join(''));
  for (const tr of $('ex-named').querySelectorAll('tr[data-i]')) tr.onclick = () => { line = line.concat(list[+tr.dataset.i][2].split(' ').slice(line.length)); renderExplorer(); window.scrollTo({ top: 0, behavior: glide() }); };
  $('ex-named-more').hidden = hits.length <= namedShown;
  $('ex-named-more').textContent = `Show more (${(hits.length - namedShown).toLocaleString()} left)`;
}

// ---------------------------------------------------------------- human games (opening book of rated games)
let humanBook = null, humanBookLoading = null;
const HUMAN_BANDS = ['under 1000', '1000–1399', '1400–1799', '1800–2199', '2200+'];
function loadHumanBook() {
  if (!humanBookLoading) humanBookLoading = fetch('/data/human-book.json').then(r => r.json()).then(j => (humanBook = j)).catch(() => { humanBookLoading = null; return null; });
  return humanBookLoading;
}
async function renderHuman() {
  drawExplorerHeader();
  $('ex-moves-title').textContent = 'Moves played here — human games';
  $('ex-games-card').hidden = true;
  $('ex-remote-note').hidden = false;
  if (!humanBook) { $('ex-remote-note').innerHTML = '<span class="muted small">Loading…</span>'; await loadHumanBook(); if (exDb !== 'human') return; }
  if (!humanBook) { $('ex-remote-note').innerHTML = '<b>Could not load the human games book.</b>'; return; }
  const key = line.join(' ');
  const entry = line.length < humanBook.maxPly ? humanBook.pos[key] : null;
  const tot = new Map(), byBand = new Map();
  if (entry) entry.split('|').forEach((part, bi) => {
    if (!part) return;
    for (const x of part.split(' ')) {
      const k = x.lastIndexOf(':'), san = x.slice(0, k), c = +x.slice(k + 1);
      tot.set(san, (tot.get(san) || 0) + c);
      if (!byBand.has(san)) byBand.set(san, []);
      byBand.get(san)[bi] = c;
    }
  });
  const sum = [...tot.values()].reduce((a, b) => a + b, 0);
  const bandSum = []; for (const arr of byBand.values()) arr.forEach((c, i) => { bandSum[i] = (bandSum[i] || 0) + (c || 0); });
  $('ex-remote-note').innerHTML = `<span class="muted small">The moves real players chose in about 2.5 million rated games (blitz, rapid and classical), for the first 8 moves of each side${sum ? ` · <b>${sum.toLocaleString()}</b> games counted here` : ''}. “Favourite of” shows the rating group that plays the move most often.</span>`;
  const rows = [...tot.entries()].sort((a, b) => b[1] - a[1]);
  fill($('ex-moves'), rows.map(([san, c]) => {
    const share = (bi) => bandSum[bi] ? (byBand.get(san)[bi] || 0) / bandSum[bi] : 0;
    let fav = 0; for (let i = 1; i < HUMAN_BANDS.length; i++) if (share(i) > share(fav)) fav = i;
    const nm = openingFor(line.concat(san));
    const named = nm && nm.plies === line.length + 1 ? `<div class="muted small">${esc(nm.name)}</div>` : '';
    return `<tr data-san="${esc(san)}"><td>${rowButton(`<b>${esc(san)}</b>`)}${named}</td><td>${c.toLocaleString()}</td><td><div class="wdl"><i class="w" style="width:${(100 * c / sum).toFixed(1)}%">${Math.round(100 * c / sum)}%</i></div><div class="muted small">Favourite of ${HUMAN_BANDS[fav]}</div></td></tr>`;
  }).join('') || `<tr><td colspan="3" class="muted">${line.length >= humanBook.maxPly ? 'The human games book covers the first 8 moves of each side.' : 'Real players almost never reach this position.'}</td></tr>`);
  for (const tr of $('ex-moves').querySelectorAll('tr[data-san]')) tr.onclick = () => { line = line.concat(tr.dataset.san); renderExplorer(); };
}

// ---------------------------------------------------------------- viewer
let opener = 0; // the game whose row it was opened from with the keyboard, to go back to
async function openViewer(id) {
  const from = document.activeElement;
  const r = await api('/api/db/games/' + id);
  if (!r.ok) return;
  const g = (await r.json()).game;
  viewer = { game: g, sans: g.moves.split(' '), idx: g.moves.split(' ').length };
  $('viewer').hidden = false;
  $('v-title').innerHTML = `${playerCell(g.white, g.white_elo)} – ${playerCell(g.black, g.black_elo)}  ${esc(g.result || '')}`;
  $('v-sub').textContent = [g.event, g.site && !/^https?:/.test(g.site) ? g.site : null, g.date, g.eco ? `${g.eco} ${g.opening || ''}` : g.opening].filter(Boolean).join(' · ');
  $('v-review').href = '/board?dbgame=' + g.id;
  $('v-openex').href = '/board?explore=' + g.id;
  $('v-source').hidden = !(g.site && /^https:\/\/(lichess\.org|www\.chess\.com)\//.test(g.site));
  if (!$('v-source').hidden) $('v-source').href = g.site;
  renderViewer();
  opener = from && from.classList.contains('rowgo') ? id : 0;
  if (opener) $('v-prev').focus({ preventScroll: true });
  $('viewer').style.scrollMarginTop = '64px'; // the menu bar stays on top
  $('viewer').scrollIntoView({ behavior: glide(), block: 'start' });
}
function renderViewer() {
  const v = viewer; if (!v) return;
  const sans = v.sans.slice(0, v.idx);
  const vpos = positionFor(sans);
  drawBoard($('v-board'), vpos, lastMove(sans), $('v-flip').dataset.on === '1', sans[sans.length - 1]);
  evaluate('v', vpos, $('v-flip').dataset.on === '1');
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
// The opening explorer is free for everyone: its data comes from Lichess's free API, so it isn't part of Pro.
function tab(name) {
  for (const t of ['explorer', 'famous', 'search', 'openings', 'import']) {
    $(t).hidden = t !== name;
    $('t-' + t).classList.toggle('on', t === name);
  }
  $('ex-lock').hidden = true;
  if (name === 'openings') renderOpenings();
  if (name === 'famous') renderFamous();
}
async function boot() {
  try {
    const st = JSON.parse(localStorage.getItem('rook-replay-settings') || '{}');
    const T = THEME_PAIRS[st.theme];
    if (T) { document.documentElement.style.setProperty('--light', T[0]); document.documentElement.style.setProperty('--dark', T[1]); }
  } catch (e) {}
  for (const t of ['explorer', 'famous', 'search', 'openings', 'import']) $('t-' + t).onclick = () => tab(t);
  $('f-search').oninput = renderFamous;
  $('o-more').onclick = () => renderOpenings(true);
  $('ex-named-more').onclick = () => renderNamed(true);
  $('f-load-go').onclick = loadFamous;
  for (const b of $('ex-src').querySelectorAll('button')) b.onclick = () => {
    exDb = b.dataset.db;
    for (const o of $('ex-src').querySelectorAll('button')) o.classList.toggle('on', o === b);
    renderExplorer();
  };
  $('ex-back').onclick = () => { line.pop(); renderExplorer(); };
  $('ex-reset').onclick = () => { line = []; renderExplorer(); };
  for (const id of ['ex-flip', 'v-flip']) $(id).onclick = () => { $(id).dataset.on = $(id).dataset.on === '1' ? '0' : '1'; id === 'ex-flip' ? renderExplorer() : renderViewer(); };
  for (const cb of document.querySelectorAll('.evon')) {
    cb.checked = evalOn;
    cb.onchange = () => {
      evalOn = cb.checked;
      for (const o of document.querySelectorAll('.evon')) o.checked = evalOn;
      try { localStorage.setItem(EVAL_KEY, evalOn ? 'on' : 'off'); } catch (e) {}
      if (!evalOn && analyzer.w && analyzer.busy) { analyzer.pending = null; analyzer.w.postMessage('stop'); }
      if (viewer) renderViewer(); else renderExplorer();
    };
  }
  for (const id of ['s-player', 's-from', 's-to', 's-opening']) $(id).oninput = renderSearch;
  for (const id of ['s-result', 's-source']) $(id).onchange = renderSearch;
  $('o-search').oninput = () => renderOpenings();
  $('v-first').onclick = () => { viewer.idx = 0; renderViewer(); };
  $('v-prev').onclick = () => { viewer.idx = Math.max(0, viewer.idx - 1); renderViewer(); };
  $('v-next').onclick = () => { viewer.idx = Math.min(viewer.sans.length, viewer.idx + 1); renderViewer(); };
  $('v-last').onclick = () => { viewer.idx = viewer.sans.length; renderViewer(); };
  $('v-close').onclick = () => { $('viewer').hidden = true; viewer = null; renderExplorer();
    const row = opener && [...document.querySelectorAll(`tr[data-id="${opener}"] .rowgo`)].find(b => b.offsetParent); if (row) row.focus(); };
  $('v-explore').onclick = () => { line = viewer.sans.slice(0, viewer.idx); tab('explorer'); renderExplorer(); window.scrollTo({ top: 0, behavior: glide() }); };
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
    const text = await readTextFile(f);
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
  loadPeaks();
  await loadGames();
}
document.addEventListener('DOMContentLoaded', boot);
