// "Look something up" on /coach/ask: what is played in an opening, a player's games (both from the games database) and who wins an endgame
// (the tablebase). No language model: the player picks or types a name, or puts the pieces on a board. Not during a friend game or a rated game.
import { Chess } from 'chessops/chess';
import { EMPTY_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { bookMoves, lineText } from './ask-coach-core.js';
import { boardImage, boardKeys, squareName } from './board-keys.js';
import { champions, checked } from './coach-champions.js';
import { BOOK_GAMES, dayOf, moveShare, pgnOf, sayDay } from './coach-facts.js';
import { LIBRARY, byTitle } from './coach-know.js';
import { ENDINGS, openingWords, openingsNamed } from './coach-questions.js';
import { ratedGoing } from './board-tabs.js';
import { askTable, tableFen } from './coach-check.js';
import { loadOpenings, openingFor, openingsList } from './opening-names.js';
import { applyBoardTheme, pieceImg, readSettings } from './style.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const count = (n, one) => `${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`;
const FIRST = [['Italian Game', 'e4 e5 Nf3 Nc6 Bc4'], ['Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'], ['Sicilian Defense', 'e4 c5'], ['French Defense', 'e4 e6'], ['Caro-Kann Defense', 'e4 c6'], ['Queen’s Gambit', 'd4 d5 c4'], ['London System', 'd4 d5 Bf4']];
const PLAYERS = ['Magnus Carlsen', 'Garry Kasparov', 'Bobby Fischer', 'Mikhail Tal', 'Paul Morphy', 'José Raúl Capablanca'];
const ROLES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };

let turn = 0, line = [];
// The position that was shown last, for "What is the best move here?": { line } or { fen }.
let spot = null;
export const lastSpot = () => spot, setSpot = s => { spot = s; };
const curl = s => esc(String(s).replace(/(\w)'(\w)/g, '$1’$2'));
const say = html => { $('l-answer').hidden = !html; $('l-answer').innerHTML = html; };
let gameTurn = -1; // when it was shown
export const gameUp = () => !!lastGame && gameTurn === turn;
// "Who won?" right after a game.
export const whoWon = () => show(async () => { gameTurn = turn; const g = lastGame; return `<h2>${g.result === '1-0' ? esc(g.white) + ' won' : g.result === '0-1' ? esc(g.black) + ' won' : g.result === '1/2-1/2' ? 'It was a draw' : 'The result isn’t known'}</h2><p>${title(g)}${g.year ? `, ${g.year}` : ''}.</p>`; }, true);
let lastGame = null; // the game that was shown last: "When was this game played?" 
// Why there is no answer, in words.
export const failed = e => (e && e.message) === 'login' ? '<p>You are logged out.</p><div class="do"><a class="go" href="/login?login=1&next=/coach/ask">Log in again</a></div>' : e.message === 'rest' ? '<h2>That’s enough counting for today</h2><p>I’ve been through the whole games database so often that my rooks are dizzy. Ask me something else, and try this one again tomorrow.</p>' : '<p>That didn’t load. Check your internet connection and try again.</p>';
// Shows what work() gives, unless something else was asked meanwhile.
export async function show(work, always, wait = 'Looking it up…') { // always: also during a game, because it is no help in one
  const n = ++turn; say(`<p class="muted wait">${wait}</p>`);
  let html, after;
  try { [html, after] = [].concat(!always && ratedGoing() ? going('/board') : await work()); } catch (e) { html = failed(e); }
  if (n !== turn || html === null) return;
  say(html); if (after) after();
  if (html && $('l-answer').getBoundingClientRect().top > innerHeight * 0.6) $('l-answer').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
export const going = href => `<h2>Finish your game first</h2><p>Blitz Echo doesn’t look anything up while you are in a game that counts.</p><div class="do"><a class="go" href="${href}">Go to your game</a></div>`;
// From the server, and why not: 'login', 'rest' (enough for today) or ''. A connection that has gone silent is given up after a while.
export async function getJson(url) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
  try {
    const r = await fetch(url, { credentials: 'same-origin', signal: stop.signal });
    if (!r.ok) throw new Error(r.status === 401 ? 'login' : r.status === 429 ? 'rest' : '');
    return await r.json();
  } finally { clearTimeout(timer); }
}
export const search = q => getJson('/api/ask-coach/search?' + new URLSearchParams(q));
const RESULT = { '1-0': 'White won', '0-1': 'Black won', '1/2-1/2': 'Draw' };
export const gameList = list => `<ul class="games">${list.map(g => `<li><a href="/board?dbgame=${g.id}">${esc(g.white)} against ${esc(g.black)}${g.year ? `, ${g.year}` : ''} <span>${RESULT[g.result] || ''}</span></a></li>`).join('')}</ul>`;
export const bar = (a, b, c) => `<div class="bar" aria-hidden="true">${[['w', a], ['d', b], ['l', c]].map(([k, n]) => `<i class="${k}" style="width:${100 * n / Math.max(1, a + b + c)}%"></i>`).join('')}</div>`;

export function squares(board) {
  const all = document.createDocumentFragment();
  for (let i = 0; i < 64; i++) {
    const sq = (7 - (i >> 3)) * 8 + (i & 7), p = board.get(sq), d = document.createElement('div');
    d.className = 'sq ' + (((sq >> 3) + sq) % 2 ? 'light' : 'dark'); d.dataset.n = sq;
    if (p) d.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`;
    all.append(d);
  }
  return all;
}

// ------------------------------------------------------------ openings
let book = null;
export const loadBook = async () => book || (book = await fetch('/data/human-book.json').then(r => { if (!r.ok) throw new Error(); return r.json(); }));
const draw1 = list => { $('l-picks').innerHTML = list.map(([name, moves]) => `<button type="button" data-line="${esc(moves)}">${esc(name)}</button>`).join(''); };
function openingForm() {
  $('l-form').innerHTML = '<p>Pick an opening, or type its name or its moves.</p><div class="picks" id="l-picks"></div>';
  draw1(FIRST);
  $('l-picks').onclick = e => { const b = e.target.closest('[data-line]'); if (b) opening(b.dataset.line.split(' ')); };
}
// While a name is being typed.
export async function suggest(typed, still) {
  const words = openingWords(typed);
  if (!words.length || !await loadOpenings()) { if (still()) draw1(FIRST); return; }
  if (still()) { const list = openingsNamed(words, openingsList(), true).slice(0, 8); draw1(list.length ? list : FIRST); }
}
export function opening(moves, note) { // note: what the library says about it, when its name was typed
  line = moves;
  spot = { line: [...moves] };
  show(async () => {
    const text = line.join(' '), [d, b] = await Promise.all([search({ line: text }), loadBook(), loadOpenings()]);
    if (d.playing) return going(d.playing);
    const pos = Chess.default(); for (const s of line) pos.play(parseSan(pos, s));
    const at = openingFor(line), short = line.map(s => s.replace(/[+#]/g, '')), next = line.length < b.maxPly ? bookMoves(b, short) : { total: 0, moves: [] };
    const moves = next.total >= 50 ? next.moves.filter(m => m.share >= 0.02).slice(0, 5) : [];
    return [`<h2>${esc(at ? at.name : 'These moves')}</h2><p>${esc(lineText(line))}</p>${note ? `<p>${curl(note.text)}</p>` : ''}<div class="board" id="l-board"></div>
      ${moves.length ? `<h3>What people play next</h3><div class="picks">${moves.map(m => `<button type="button" data-next="${esc(m.san)}"><b>${esc(m.san)}</b> ${Math.round(100 * m.share)}%</button>`).join('')}</div>` : '<p>Too few people played on from here to say what is usual.</p>'}
      <div class="do">${line.length > 1 ? '<button type="button" id="l-back">One move back</button>' : ''}</div>
      <h3>In the games database</h3>${d.n ? `${bar(d.white, d.draw, d.black)}<p>${count(d.n, 'game')}: White won ${d.white}, Black won ${d.black}, and ${d.draw} ended in a draw.</p>${gameList(d.games)}` : '<p>No game in it begins like this.</p>'}
      <p class="muted small">The percentages come from about 2.5 million games of players of all levels. The database has famous games and top events.</p>`, () => {
      $('l-board').append(squares(pos.board)); boardImage($('l-board'), pos.board);
      for (const x of $('l-answer').querySelectorAll('[data-next]')) x.onclick = () => { const m = parseSan(pos, x.dataset.next); if (m) opening([...line, makeSan(pos, m)]); };
      if ($('l-back')) $('l-back').onclick = () => opening(line.slice(0, -1));
    }];
  });
}

// ------------------------------------------------------------ players
function playerForm() {
  $('l-form').innerHTML = `<p>Pick a player, or type a name.</p><div class="picks" id="l-picks">${PLAYERS.map(n => `<button type="button" data-player="${esc(n)}">${esc(n)}</button>`).join('')}</div>`;
  $('l-picks').onclick = pick;
}
const pick = e => { const b = e.target.closest('[data-player]'); if (b) player(b.dataset.player); };
// Whether the database has somebody with exactly this last or first name: any word could be a name.
export async function isPlayer(name) { const d = await search({ who: name }); return !!d.playing || !!d.yes; }
export function player(name) {
  show(async () => {
    const d = await search({ player: name });
    if (d.playing) return going(d.playing);
    if (d.names && !d.names.length) return `<h2>Nobody found</h2><p>The database has no games of “${esc(name.trim())}”. Try only the last name.</p>`;
    if (d.names) return [`<h2>Which player?</h2><div class="picks">${d.names.map(p => `<button type="button" data-player="${esc(p.name)}">${esc(p.name)} (${p.n})</button>`).join('')}</div>`, () => { $('l-answer').querySelector('.picks').onclick = pick; }];
    return `<h2>${esc(d.name)}</h2>${bar(d.win, d.draw, d.loss)}<p>${count(d.n, 'game')} in the database: ${d.win} won, ${d.draw} drawn, ${d.loss} lost.</p>${gameList(d.games)}${d.n > d.games.length ? '<div class="do"><a href="/database">See more in the games database</a></div>' : ''}`;
  });
}

// ------------------------------------------------------------ endgames
let setup = null, hold = 'wk', keys = null;
const example = i => { setup = parseFen(ENDINGS[i][1]).unwrap(); };
function endgameForm() {
  if (!setup) example(0);
  $('l-form').innerHTML = `<label class="t" for="l-end">Start from an example, or put the pieces yourself</label><select id="l-end">${ENDINGS.map(([n], i) => `<option value="${i}">${n}</option>`).join('')}<option value="x">Empty board</option><option value="own" hidden>My position</option></select>
    <div class="board set" id="l-set"></div>
    <div class="palette" id="l-pal" role="group" aria-label="Piece to put on the board">${['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'x', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'].map(k => k === 'x' ? '<button type="button" data-k="x" aria-label="Take pieces off">✕</button>' : `<button type="button" data-k="${k}" aria-label="${k[0] === 'w' ? 'White' : 'Black'} ${ROLES[k[1]]}" style="background-image:url('${pieceImg(k[0] === 'w' ? 'white' : 'black', ROLES[k[1]])}')"></button>`).join('')}</div>
    <p class="muted small" style="margin-top:8px">Tap a piece, then a square. Up to 7 pieces, kings included.</p>
    <label class="t" for="l-turn">Whose move is it?</label><select id="l-turn"><option value="white">White</option><option value="black">Black</option></select>
    <div class="do"><button type="button" class="go" id="l-ask">Who wins?</button></div>`;
  keys = boardKeys($('l-set'), put, 'Enter puts the chosen piece there.');
  const held = () => { for (const b of $('l-pal').children) b.setAttribute('aria-pressed', b.dataset.k === hold); };
  $('l-pal').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { hold = b.dataset.k; held(); } };
  $('l-set').addEventListener('click', e => { const s = e.target.closest('.sq'); if (s) put(+s.dataset.n); });
  $('l-end').onchange = () => { const v = $('l-end').value; if (v === 'own') return; setup = parseFen(v === 'x' ? EMPTY_FEN : ENDINGS[v][1]).unwrap(); $('l-turn').value = setup.turn; say(''); draw(); };
  $('l-turn').onchange = () => { setup.turn = $('l-turn').value; turn++; say(''); };
  $('l-ask').onclick = () => endgame();
  held(); draw();
}
const draw = () => keys.draw(squares(setup.board), false, sq => squareName(sq, setup.board.get(sq)));
function put(sq) {
  const now = setup.board.get(sq), piece = hold === 'x' ? null : { color: hold[0] === 'w' ? 'white' : 'black', role: ROLES[hold[1]] };
  setup.board.take(sq);
  if (piece && !(now && now.color === piece.color && now.role === piece.role)) {
    if (piece.role === 'king') { const old = setup.board.kingOf(piece.color); if (old !== undefined) setup.board.take(old); } // one king each
    setup.board.set(sq, piece);
  }
  setup.turn = $('l-turn').value; $('l-end').value = 'own'; turn++; say(''); draw();
}
const ILLEGAL = { ERR_KINGS: 'Each side needs one king.', ERR_EMPTY: 'Put the pieces on the board first.', ERR_OPPOSITE_CHECK: 'The side that isn’t to move is in check. That can’t happen.', ERR_PAWNS_ON_BACKRANK: 'A pawn can’t stand on the first or the last row.' };
const other = c => (c === 'white' ? 'black' : 'white'), Side = c => (c === 'white' ? 'White' : 'Black');
const worth = cat => /^(syzygy-|maybe-)?win$/.test(cat) ? 1 : /^(syzygy-|maybe-)?loss$/.test(cat) ? -1 : 0;
// i: one of the examples, or nothing for the position on the board.
export function endgame(i) {
  if (Number.isInteger(i)) { example(i); $('l-end').value = String(i); $('l-turn').value = setup.turn; draw(); }
  show(async () => {
    const fen0 = makeFen(setup), at = Chess.fromSetup(parseFen(fen0).unwrap());
    if (at.isErr) return `<p>${ILLEGAL[at.error.message] || 'That position can’t happen in a game.'}</p>`;
    const pos = at.value;
    if (pos.board.occupied.size() > 7) return `<p>That is ${pos.board.occupied.size()} pieces. The tablebase knows positions with up to 7.</p>`;
    if (pos.isCheckmate()) return `<h2>${Side(other(pos.turn))} has won</h2><p>It is checkmate already.</p>`;
    if (pos.isStalemate()) return `<h2>A draw</h2><p>It is stalemate: ${Side(pos.turn)} has no move.</p>`;
    const d = await search({}); if (d.playing) return going(d.playing);
    const j = await askTable(tableFen(pos)), v = worth(j.category), winner = v ? (v > 0 ? pos.turn : other(pos.turn)) : null;
    const mate = v && j.dtm ? ` With perfect play it is checkmate in ${count(Math.ceil(Math.abs(j.dtm) / 2), 'move')}.` : '';
    const good = (j.moves || []).filter(m => -worth(m.category) === v), san = m => makeSan(pos, parseUci(m.uci));
    const all = (j.moves || []).length, names = good.slice(0, 3).map(san), rest = good.length - names.length;
    const how = v < 0 ? `Every move loses for ${Side(pos.turn)}. ${names[0]} holds out longest.`
      : good.length === all ? `Every move keeps the ${v ? 'win' : 'draw'}. The best one is ${names[0]}.`
      : good.length === 1 ? `Only one move ${v ? 'wins' : 'keeps the draw'}: ${names[0]}.` : `The best move is ${names[0]}. ${rest || names.length > 1 ? `Also good: ${names.slice(1).join(', ')}${rest ? ` and ${rest} more` : ''}.` : ''}`;
    const said = Number.isInteger(i) ? '<p class="muted">For the position on the board below. Another square can change the result.</p>' : '';
    return `<h2>${winner ? Side(winner) + ' wins' : 'It is a draw'}</h2><p>${winner ? `${Side(pos.turn)} is to move, and ${Side(winner)} can force a win.${mate}` : 'With perfect play from both sides, nobody can win.'}</p><p>${esc(how)}</p>${said}
      <div class="do"><a class="go" href="/endgames/tablebase?fen=${tableFen(pos).replace(/ /g, '_')}">Play it out move by move</a></div>`;
  });
}

// ------------------------------------------------------------ champions
let known = null;
export const loadChampions = async () => known || (known = await getJson('/api/ask-coach/events').then(j => champions(j.events)));
const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const half = s => s.replace(/\b0\.5\b/g, '½').replace(/(\d)\.5\b/g, '$1½');
const from = e => `<p class="muted small">From <a href="${/^https:\/\/lichess\.org\//.test(e.url) ? esc(e.url) : 'https://lichess.org/broadcast'}" target="_blank" rel="noopener">Lichess’s broadcast</a>, read on ${day(e.fetched)}.</p>`;
const told = e => (e.tied ? `<b>${e.tied.map(esc).join(', ').replace(/, ([^,]*)$/, ' and $1')}</b> were level at the top with ${half(e.score)} points. Blitz Echo doesn’t know if a tiebreak decided it.`
  : e.how === 'points' ? `<b>${esc(e.win)}</b> came first, with ${half(e.score).replace('/', ' points from ')} games.` : `<b>${esc(e.win)}</b> beat ${esc(e.second)} ${half(e.score)}${e.how === 'final' ? ' in the final' : ''}.`);
const eventRow = e => `<div class="item"><p><b class="big">${esc(e.name.replace(/ \| /g, ', '))}</b></p><p>${told(e)}</p><p class="muted small">It ended on ${day(e.ended)}.</p>${from(e)}</div>`;
function championForm() {
  $('l-form').innerHTML = `<p>Pick a title, or type your question.</p><div class="picks" id="l-picks"><button type="button" data-title="">Latest results</button></div>`;
  loadChampions().then(k => { if ($('l-picks') && $('l-picks').querySelector('[data-title]')) $('l-picks').insertAdjacentHTML('beforeend', k.series.map(s => `<button type="button" data-title="${s.id}">${esc(s.name)}</button>`).join('')); }).catch(() => {});
  $('l-picks').onclick = e => { const b = e.target.closest('[data-title]'); if (b) champion(b.dataset.title ? { series: known.series.find(s => s.id === b.dataset.title) } : { latest: true }); };
}
export function champion(q) {
  show(async () => {
    const k = await loadChampions();
    if (q.latest) return `<h2>Latest results</h2>${k.events.slice(0, 6).map(eventRow).join('')}`;
    if (q.events) return `<h2>${q.events.length > 1 ? 'These events fit' : 'Here is the result'}</h2>${q.events.map(eventRow).join('')}`;
    const s = q.series, w = q.year ? s.wins.find(x => x.year === q.year) : s.wins[0];
    const past = `<details><summary>All winners Blitz Echo knows</summary><ul class="wins">${s.wins.map(x => `<li><b>${x.year}</b> ${esc(x.who)}${x.note ? ` <span class="muted">(${esc(x.note)})</span>` : ''}</li>`).join('')}</ul>${s.note ? `<p class="muted small">${esc(s.note)}</p>` : ''}</details>`;
    // A world champion keeps the title until the next match. Nobody had it in 1946 and 1947, after Alekhine died, and from 1993 to 2006 there were two titles.
    const holder = !w && s.id === 'world' && q.year !== 1946 && q.year !== 1947 && !(q.year >= 1993 && q.year <= 2006) && q.year <= new Date().getFullYear() && s.wins.find(x => x.year < q.year);
    if (holder && q.year === new Date().getFullYear()) return `<h2>${esc(holder.who)}</h2><p>Blitz Echo knows of no match for the title in ${q.year} so far. ${esc(holder.who)} has been the champion since the one in ${holder.year}.</p>${past}`;
    if (holder) return `<h2>${esc(holder.who)}</h2><p>There was no match for the title in ${q.year}. ${esc(holder.who)} was the champion since the one in ${holder.year}.</p>${past}`;
    if (!w) return `<h2>Blitz Echo doesn’t know</h2><p>There is no winner of the ${esc(s.name)} for ${q.year} in its list.</p>${past}`;
    return `<h2>${esc(w.who)}</h2><p>${w.note ? `${esc(w.who)} ${esc(w.note)}` : `Won the ${esc(s.name)}`}${w.note ? ` (${esc(s.name)} ${w.year})` : ` ${w.year}`}.</p>${w.event ? `<p>${told(w.event)}</p>${from(w.event)}` : `<p class="muted small">From <a href="${s.source}" target="_blank" rel="noopener">Wikipedia and chess news</a>, checked on ${day(checked + 'T12:00')}.</p>`}${q.year ? '' : '<p class="muted small">This is the latest one Blitz Echo knows.</p>'}${past}`;
  }, true);
}

// ------------------------------------------------------------ when a game was played, and its moves
const title = g => `${esc(g.white)} against ${esc(g.black)}`;
const where = g => [String(g.event || '').split(' · ').pop().replace(/\s*\((.*)\)$/, ''), String(g.site || '').replace(/ [A-Z]{3}$/, '')].filter((x, i, a) => x && !a[0].includes(x) || (x && !i)).map(esc).join(', ');
const one = (g, pgn) => { lastGame = g; gameTurn = turn; const day = sayDay(dayOf(g)), n = Math.ceil(g.moves.split(' ').length / 2); return [`<h2>${day || 'Nobody wrote down when'}</h2><p><b>${title(g)}</b>${where(g) ? `, ${where(g)}` : ''}.</p><p>${RESULT[g.result] || 'The result isn’t known'}${n ? `, after ${count(n, 'move')}` : ''}.${day && /^\d{4}$/.test(day) ? ' The database has only the year of this game.' : ''}</p>
  <div class="do"><a class="go" href="/board?dbgame=${g.id}">Watch the game</a><button type="button" id="l-copy">Copy the PGN</button></div><details ${pgn ? 'open' : ''}><summary>All the moves (PGN)</summary><pre id="l-pgn">${esc(pgnOf(g))}</pre></details>`, () => {
    $('l-copy').onclick = async () => { const b = $('l-copy'); try { await navigator.clipboard.writeText(pgnOf(g)); b.textContent = 'Copied'; } catch (e) { $('l-pgn').parentNode.open = true; getSelection().selectAllChildren($('l-pgn')); b.textContent = 'Press copy now'; } };
  }]; };
const several = (d, text) => [`<h2>${count(d.n, 'game')}</h2><p>${text}</p><ul class="games">${d.games.map((g, i) => `<li><button type="button" data-game="${i}"><b>${title(g)}</b> <span>${sayDay(dayOf(g)) || 'no date'}</span></button></li>`).join('')}</ul>${d.n > d.games.length ? `<p class="muted small">These are the first ${d.games.length}.</p>` : ''}`, () => {
  $('l-answer').querySelector('.games').onclick = e => { const b = e.target.closest('[data-game]'); if (b) show(async () => one(d.games[+b.dataset.game])); };
}];
const ASK_WHICH = '<h2>Which game do you mean?</h2><p>Type the two players, like “When did Fischer play Spassky?”, or paste the moves of the game.</p>';
// q: from aboutGame in src/coach-facts.js. Gives false when it is no game after all ("Sicilian vs French").
export async function whichGame(q) {
  if (q.this) { show(async () => (lastGame ? one(lastGame, q.pgn) : ASK_WHICH)); return true; }
  const ask = q.game ? { a: q.game.a, b: q.game.b, year: q.game.year } : q.whole ? { whole: q.whole.map(s => s.replace(/[+#]/g, '')).join(' ') } : { a: q.a, b: q.b, ...(q.year ? { year: q.year } : {}) };
  let d, wrong; try { d = ratedGoing() ? { playing: '/board' } : await search(ask); } catch (e) { d = null; wrong = e; }
  if (d && !d.playing && !d.n && q.a && !d.people) return false; // these two aren’t players at all
  show(async () => {
    if (!d) throw wrong;
    if (d.playing) return going(d.playing);
    if (q.game && d.games.length) { const best = d.games.find(g => /immortal|century|opera|evergreen|zugzwang|gold|blue beats/i.test(g.event)) || d.games[0]; return one(best, q.pgn); }
    if (d.n === 1) return one(d.games[0], q.pgn);
    if (d.n) return several(d, q.whole ? 'These games begin like that. Tap one to see when it was played.' : 'Between these two in the database, the oldest first. Tap one for the exact day and the moves.');
    return `<h2>Not in the database</h2><p>${q.whole ? 'No game in it goes like this.' : `It has no game between these two${q.year ? ` from ${q.year}` : ''}.`} It holds famous games and top events, not every game ever played.</p><div class="do"><a href="/database">Look through the games database</a></div>`;
  });
  return true;
}

// ------------------------------------------------------------ how often a move is played
const pc = x => (x >= 0.995 ? '100%' : x >= 0.1 ? Math.round(100 * x) + '%' : x >= 0.001 ? (100 * x).toFixed(1) + '%' : 'less than 0.1%');
const EVERYONE = 'players of all levels, on the internet';
const big = n => n.toLocaleString('en');
// q: from aboutOften, or { start } for an opening. mine(san): in how many of the player's own games: { n, of }.
export function often(q, mine) {
  if (q.last) { if (!line.length) { show(async () => '<h2>Which move do you mean?</h2><p>Type it, like “How often is Nf3 played after e4 e5?”.</p>', true); return; } q = { move: line[line.length - 1], line: line.slice(0, -1), mine: q.mine }; }
  show(async () => {
    if (q.mine) {
      const m = await mine(q.move || q.start[q.start.length - 1]), san = esc(q.move || q.start[q.start.length - 1]);
      return m.of ? `<h2>In ${big(m.n)} of your ${count(m.of, 'game')}</h2><p>That is how many of your games had <b>${san}</b> played by you at least once${m.of > 1 ? `, or ${pc(m.n / m.of)}` : ''}. Only normal chess counts, and only your latest 1,000 games.</p>` : '<h2>No games yet</h2><p>Blitz Echo counts this in your saved games of normal chess. Play one and ask again.</p>';
    }
    const b = await loadBook(), source = `<p class="muted small">${q.line && q.line.length ? 'From' : 'The first number is from'} about ${big(BOOK_GAMES)} games of ${EVERYONE}.${q.line && q.line.length ? '' : ' The database has famous games and top events.'}</p>`;
    if (q.castle) {
      const [k, l] = await Promise.all([search({ move: 'O-O' }), search({ move: 'O-O-O' })]); if (k.playing) return going(k.playing);
      return `<h2>Short castling in ${pc(k.n / k.all)} of games</h2><p>In the ${big(k.all)} games of the database, somebody castled on the king’s side in ${big(k.n)}, and on the queen’s side in ${big(l.n)} (${pc(l.n / l.all)}).</p><p class="muted small">Castling is written O-O, or O-O-O on the queen’s side.</p>`;
    }
    if (q.start) {
      const x = moveShare(b, q.start.slice(0, -1), q.start[q.start.length - 1]), d = await search({ line: q.start.join(' ') }), exact = x && x.exact;
      if (d.playing) return going(d.playing);
      return `<h2>${exact ? `In ${pc(x.n / BOOK_GAMES)} of games` : 'Quite rare'}</h2><p>${q.name ? `<b>${curl(q.name)}</b>: ` : ''}${esc(lineText(q.start))}</p><p>${exact ? `About ${big(x.n)} of ${big(BOOK_GAMES)} games began like this.` : 'Too few games began like this to give a good number.'}</p>${d.n ? `${bar(d.white, d.draw, d.black)}<p>In the games database it is ${count(d.n, 'game')}: White won ${d.white}, Black won ${d.black}, and ${d.draw} ended in a draw.</p>` : ''}${source}`;
    }
    const pos = Chess.default(); for (const s of q.line) pos.play(parseSan(pos, s));
    const legal = parseSan(pos, q.move), san = legal ? makeSan(pos, legal) : q.move, here = legal ? moveShare(b, q.line, san) : null, d = await search(q.line.length && here ? {} : { move: q.move.replace(/[+#]/g, '') }); // counting reads every game: only where the answer tells it
    if (d.playing) return going(d.playing);
    const after = q.line.length ? `after ${esc(lineText(q.line))}` : 'on move 1', first = q.line.length ? after : 'as the first move';
    const anywhere = d.n ? `In ${pc(d.n / d.all)} of the games` : 'Never, in this database';
    const head = here ? `${here.exact ? pc(here.share) : `Less than ${Math.max(1, Math.ceil(100 * here.most))}%`} of the time ${after}` : anywhere;
    const turn1 = q.line.length && !legal ? `<p>Right after ${esc(lineText(q.line))} it is ${Side(pos.turn)}’s turn, and ${esc(q.move)} can’t be played there. So here is how often it comes at any time.</p>` : '';
    return `<h2>${head}</h2>${turn1}${here ? `<p>${here.exact ? `<b>${esc(san)}</b> was played ${first} in about ${big(here.n)} of ${big(here.of)} games.${here.moves[0] && here.moves[0].san === san.replace(/[+#]/g, '') ? ' No move is more popular there.' : ''}` : `<b>${esc(san)}</b> is rare ${first}. Most people play something else.`}</p><div class="shares">${here.moves.slice(0, 5).map(m => `<div${m.san === san.replace(/[+#]/g, '') ? ' class="on"' : ''}><b>${esc(m.san)}</b><span class="bar" aria-hidden="true"><i class="w" style="width:${100 * m.share}%"></i></span><span>${pc(m.share)}</span></div>`).join('')}</div>` : ''}
      ${q.line.length && legal ? '' : `<p>${here ? 'At any point in the game, by either side: ' : ''}<b>${esc(q.move)}</b> was played in ${big(d.n)} of the ${big(d.all)} games in the database${d.n ? `, or ${pc(d.n / d.all)}` : ''}.</p>`}${here ? source : '<p class="muted small">The database has famous games and top events.</p>'}`;
  });
}

// ------------------------------------------------------------ learn: the coach's library
const POPULAR = ['Why e4 is so popular', 'The fork', 'Why castle early', 'What Elo is', 'Blunder less', 'London System', 'En passant', 'How to find a good move', 'Where chess comes from', 'Every possibility in chess'];
export function tell(e) {
  if (e.moves) spot = { line: e.moves.split(' ') };
  const pos = e.moves && Chess.default(); if (pos) for (const s of e.moves.split(' ')) pos.play(parseSan(pos, s));
  show(async () => {
    if (e.opening) { const d = await search({}); if (d.playing) return going(d.playing); } // no help with openings during a friend game either
    return [`<h2>${curl(e.title)}</h2><p>${curl(e.text)}</p>${pos ? `<p class="muted">${esc(lineText(e.moves.split(' ')))}</p><div class="board" id="l-board"></div>` : ''}${e.go ? `<div class="do"><a class="go" href="${e.go[0]}">${esc(e.go[1])}</a></div>` : ''}`, () => { if (pos) { $('l-board').append(squares(pos.board)); boardImage($('l-board'), pos.board); } }];
  }, !e.opening);
}
function learnForm() {
  $('l-form').innerHTML = `<p>Rules, ideas, openings, players and history: ${LIBRARY.length} answers, and more to come. Tap one, or type your question.</p><div class="picks" id="l-picks">${POPULAR.map(t => `<button type="button" data-id="${byTitle(t).id}">${curl(t)}</button>`).join('')}<button type="button" data-id="any">🎲 Surprise me</button></div>`;
  $('l-picks').onclick = e => { const b = e.target.closest('[data-id]'); if (b) tell(b.dataset.id === 'any' ? LIBRARY[Math.floor(Math.random() * LIBRARY.length)] : LIBRARY[+b.dataset.id]); };
}

const FORMS = { learn: learnForm, opening: openingForm, player: playerForm, endgame: endgameForm, champion: championForm };
export const hush = () => { turn++; say(''); };
export function openForm(id) { applyBoardTheme(readSettings().theme); turn++; say(''); FORMS[id](); }
