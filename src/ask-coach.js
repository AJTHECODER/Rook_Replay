// Ask your coach (/coach/ask): tap a time and a question. The answers are counted in src/ask-coach-core.js. While the page is open, games
// that Stockfish hasn't seen yet are checked here one by one (src/coach-check.js), on the player's own device.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { DEFAULT_COACH, coachSvg, loadCoach, syncCoachFromServer } from './coach-avatar.js';
import { NEED_CHECKED, NEED_OPENING, endgames, howMany, inPeriod, leaves, lineText, openings, period, repeated, results, toCheck } from './ask-coach-core.js';
import { checkGame } from './coach-check.js';
import { coachData, keepCheck, setCoach } from './coach-on.js';
import { loadOpenings, openingFor, openingsList } from './opening-names.js';
import { CHAMPION_EXAMPLES, aboutChampion } from './coach-champions.js';
import { champion, endgame, loadChampions, opening, openForm, player, suggest } from './coach-search.js';
import { EXAMPLES as BASIC, aboutEndgame, aboutMine, aboutOpening, aboutPlayer } from './coach-questions.js';
import { browserEngine } from './puzzle-engine.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const count = (n, one, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
const side = c => (c === 'white' ? 'White' : 'Black');
const review = (id, ply, words = 'See the move') => `<a href="/board?review=${id}${ply === undefined ? '' : '&at=' + (ply + 1)}">${words}</a>`;
const buttons = go => go.map(([href, words], i) => `<a ${i ? '' : 'class="go" '}href="${href}">${words}</a>`).join('');
const notYet = text => `<h2>Not enough games yet</h2><p>${text}</p>`;

let games = [], more = false, when = 'all', asked = null, turn = 0;
const WHEN = [['week', 'This week', 'this week'], ['month', 'This month', 'this month'], ['all', 'All time', ''], ['own', 'My dates', 'on these dates']];
const chosen = () => inPeriod(games, period(when, new Date(), { from: $('own-from').value, to: $('own-to').value }));
const inTime = () => WHEN.find(w => w[0] === when)[2];
const longer = () => (when === 'all' ? '' : ' Or tap “All time”.');

// ------------------------------------------------------------ the moves of a game, as players write them
const sanCache = new Map();
function sans(g) {
  if (sanCache.has(g.id)) return sanCache.get(g.id);
  const pos = Chess.default(), out = [];
  for (const u of g.moves.split(' ')) { const m = normalizeMove(pos, parseUci(u)); if (!m || !pos.isLegal(m)) break; out.push(makeSan(pos, m)); pos.play(m); }
  sanCache.set(g.id, out); return out;
}
const nameOf = g => { const o = openingFor(sans(g)); return o && o.name; };
let book = null;
const loadBook = async () => book || (book = await fetch('/data/human-book.json').then(r => { if (!r.ok) throw new Error(); return r.json(); }));
const needOpenings = async () => { if (!await loadOpenings()) throw new Error('openings'); };

// ------------------------------------------------------------ the answers
const wdl = s => `<div class="bar" role="img" aria-label="${s.win} won, ${s.draw} drawn, ${s.loss} lost">${[['w', s.win], ['d', s.draw], ['l', s.loss]].map(([c, n]) => `<i class="${c}" style="width:${100 * n / s.n}%"></i>`).join('')}</div>`;
const lost = s => `${s.win} won, ${s.draw} drawn, ${s.loss} lost`;
function openingRow(o) {
  return `<div class="item"><p><b class="big">${esc(o.name)}</b> with ${side(o.color)}</p>${wdl(o)}<p>${count(o.n, 'game')}: ${lost(o)}.</p><p class="small famous" data-game="${o.games[0].id}" hidden></p></div>`;
}
const openingsNeed = o => notYet(`The coach judges an opening after ${NEED_OPENING} games with it. ${o.most ? `Your most played one has ${count(o.most, 'game')} so far.` : 'Games of normal chess with at least 5 moves each count.'}${longer()}`);
const checkedNeed = n => {
  const can = chosen().filter(g => g.can).length;
  return notYet(can >= NEED_CHECKED ? `You have played enough, but Stockfish has checked only ${n} of the ${NEED_CHECKED} games it needs. It goes on while this page is open.`
    : `To find mistakes you repeat, the coach needs ${NEED_CHECKED} games of normal chess${when === 'all' ? '' : ' ' + inTime()}. You have ${can}.${longer()}`);
};
const mistake = x => `<div class="item"><p><b class="big">${x.title}</b></p><p>In <b>${x.n} of ${x.of} games</b>. ${x.text}</p><p class="muted">${x.tip}</p><div class="do">${buttons(x.go)}${review(x.latest.id, x.latest.ply, 'See the latest one')}</div></div>`;

const ASKS = [
  ['many', 'How many games did I play?', list => {
    const h = howMany(list);
    return `<h2>${count(h.n, 'game')}</h2><p>You played on ${count(h.days, 'day')}${h.busy ? `. Your busiest day was ${date(h.busy.t)}, with ${count(h.busy.n, 'game')}` : ''}.</p>
      <p>${h.friends ? `${count(h.friends, 'game')} against friends and ${h.n - h.friends} against bots` : 'All of them were against bots'}. ${h.normal === h.n ? 'All were normal chess.' : `${count(h.normal, 'game')} of normal chess, ${h.n - h.normal} of other kinds.`}</p>`;
  }],
  ['results', 'How did I do?', list => {
    const r = results(list), row = (s, c) => (s.n ? `<h3>With ${c}</h3>${wdl(s)}<p>${count(s.n, 'game')}: ${lost(s)}.</p>` : '');
    return `<h2>${lost(r.all)}</h2>${wdl(r.all)}<p>That is a score of ${r.all.pct}% from ${count(r.all.n, 'game')}. A draw counts as half a win.</p>${row(r.white, 'White')}${row(r.black, 'Black')}
      ${r.better ? `<p>You do better with ${side(r.better)}.</p>` : ''}${r.time ? `<p>You lost ${count(r.time, 'game')} because your time ran out.</p>` : ''}
      ${r.beaten ? `<p>Your strongest win without help: ${esc(r.beaten.against)}, on ${date(r.beaten.t)}. ${review(r.beaten.id, undefined, 'See the game')}</p>` : ''}`;
  }],
  ['best', 'What are my best openings?', async list => {
    await needOpenings(); const o = openings(list, nameOf);
    if (!o.judged.length) return openingsNeed(o);
    return o.best.length ? `<h2>Your best openings</h2>${o.best.map(openingRow).join('')}<p class="muted small">Only openings with at least ${NEED_OPENING} games. Who you played matters too: a weak bot is easier to beat.</p>`
      : `<h2>No strong one yet</h2><p>With every opening you played ${NEED_OPENING} times or more, you lost more than you won.</p><div class="do">${buttons([['/opening-study', 'Learn an opening']])}</div>`;
  }],
  ['worst', 'What are my worst openings?', async list => {
    await needOpenings(); const o = openings(list, nameOf);
    if (!o.judged.length) return openingsNeed(o);
    return o.worst.length ? `<h2>Openings that cost you points</h2>${o.worst.map(openingRow).join('')}<div class="do">${buttons([['/opening-study', 'Learn an opening']])}</div>`
      : '<h2>None of them is bad</h2><p>You score at least half the points with every opening you played often enough to judge.</p>';
  }],
  ['book', 'Where do I leave the usual moves?', async list => {
    const l = leaves(list, sans, await loadBook());
    if (l.looked < NEED_OPENING) return notYet(`The coach needs ${NEED_OPENING} games of normal chess for this. You have ${l.looked}.${longer()}`);
    if (!l.found.length) return `<h2>Nowhere twice</h2><p>In ${count(l.looked, 'game')}, you never left the usual moves in the same place twice. That is fine.</p>`;
    const pct = m => `${esc(m.san)} (${Math.round(100 * m.share)}%)`;
    return `<h2>Where you play something else</h2>${l.found.map(x => `<div class="item"><p>${x.line.length ? `After <b>${esc(lineText(x.line))}</b>` : 'On the first move'} you played <b>${esc(x.played)}</b> in ${count(x.games.length, 'game')}.</p><p>Most players choose ${x.usual.map(pct).join(' or ')}.</p><div class="do">${review(x.games[0].id, x.line.length)}</div></div>`).join('')}
      <p class="muted small">From about 2.5 million real games, for the first 8 moves of each side. An unusual move isn’t always a bad one.</p>`;
  }],
  ['mistakes', 'What mistakes do I repeat?', list => {
    const r = repeated(list);
    if (!r.enough) return checkedNeed(r.checked);
    return r.found.length ? `<h2>Mistakes you repeat</h2>${r.found.map(x => mistake({ ...x, of: r.checked })).join('')}` : `<h2>No repeated mistake</h2><p>In ${count(r.checked, 'checked game')}, no kind of mistake came back often enough to call it a habit.</p>`;
  }],
  ['endgames', 'Did I miss a won endgame?', list => {
    const e = endgames(list), later = e.later ? `<p class="muted small">${count(e.later, 'more endgame')} could not be looked up yet. The coach tries again when you open this page next time.</p>` : '';
    if (!e.checked) return notYet('No game from this time has been checked yet.' + longer());
    if (!e.reached) return notYet(`None of your ${count(e.checked, 'checked game')} got down to 7 pieces, kings included.${longer()}`) + later;
    if (!e.missed.length) return `<h2>No, well done</h2><p>${count(e.reached, 'checked game')} got down to 7 pieces or fewer. You never gave away the win or the draw you had.</p>${later}`;
    const said = m => (m.had === 'win' ? `You had a win. After your move it was ${m.got === 'draw' ? 'only a draw' : 'lost'}.` : 'You had a draw. After your move it was lost.');
    return `<h2>${count(e.missed.length, 'endgame')} you gave away</h2>${e.missed.slice(0, 5).map(m => `<div class="item"><p><b>${date(m.game.t)}</b>${m.game.against ? `, against ${esc(m.game.against)}` : ''}</p><p>${said(m)}</p><div class="do"><a class="go" href="/endgames/tablebase?fen=${m.fen.replace(/ /g, '_')}">Find the right move</a>${review(m.game.id, m.at)}</div></div>`).join('')}
      <p class="muted small">From the tablebase, which knows the perfect result with 7 pieces or fewer.</p>${later}`;
  }],
  ['practise', 'What should I practise?', async list => {
    const r = repeated(list);
    if (r.found.length) return `<h2>Start with this</h2>${mistake({ ...r.found[0], of: r.checked })}`;
    let worst = null; try { await needOpenings(); worst = openings(list, nameOf).worst[0]; } catch (e) { /* no names: say the rest */ }
    const opening = worst ? `<div class="item"><p>One thing is clear already: you score ${worst.pct}% with the <b>${esc(worst.name)}</b> as ${side(worst.color)}.</p><div class="do">${buttons([['/opening-study', 'Learn an opening']])}</div></div>` : '';
    if (!r.enough) return checkedNeed(r.checked) + (opening || `<div class="do">${buttons([['/training', 'Do today’s practice']])}</div>`);
    return `<h2>${worst ? 'Work on an opening' : 'A bit of everything'}</h2>${opening || `<p>You don’t repeat one kind of mistake, so mixed practice helps most.</p><div class="do">${buttons([['/training', 'Do today’s practice']])}</div>`}`;
  }],
];
async function answer(byTap) {
  const box = $('answer'), n = ++turn, list = chosen(), ask = ASKS.find(a => a[0] === asked);
  for (const b of $('asks').children) b.setAttribute('aria-pressed', b.dataset.ask === asked);
  for (const b of $('when').children) b.setAttribute('aria-pressed', b.dataset.when === when);
  $('own').hidden = when !== 'own';
  let html;
  if (!ask) html = `<p>You have ${count(games.length, 'saved game')}${more ? ' (only the latest ones are counted)' : ''}. Tap a question.</p>`;
  else if (!list.length) html = notYet(games.length ? `You have no saved games ${inTime()}.${longer()}` : 'You have no saved games. Play one, and ask again.') + (games.length ? '' : `<div class="do">${buttons([['/board', 'Play a bot']])}</div>`);
  else {
    const slow = setTimeout(() => { if (n === turn) box.innerHTML = '<p class="muted">Looking through your games…</p>'; }, 200);
    try { html = await ask[2](list); } catch (e) { html = '<p>That didn’t load. Check your internet connection and tap the question again.</p>'; }
    clearTimeout(slow);
  }
  if (n !== turn) return;
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; famous(box); }
  if (byTap && box.getBoundingClientRect().top > innerHeight * 0.6) box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
// A famous game that begins like the player's, from the games database.
async function famous(box) {
  for (const p of box.querySelectorAll('.famous')) try {
    const line = sans(games.find(g => g.id === +p.dataset.game)), r = await fetch('/api/ask-coach/famous?line=' + encodeURIComponent(line.join(' ')), { credentials: 'same-origin' }), { game } = r.ok ? await r.json() : {};
    if (!game) continue;
    const name = n => String(n || '').replace(/^([^,]+),\s*(.+)$/, '$2 $1');
    p.innerHTML = `A famous game that begins like yours: <a href="/board?dbgame=${game.id}">${esc(name(game.white))} against ${esc(name(game.black))}${game.year ? `, ${game.year}` : ''}</a>`;
    p.hidden = false;
  } catch (e) { /* only an extra */ }
}

// ------------------------------------------------------------ checking games
const PAUSED = 'cb-coach-paused';
let paused = false; try { paused = localStorage.getItem(PAUSED) === '1'; } catch (e) {}
let busy = false, broken = false, part = 0;
const tried = new Set(), engine = browserEngine();
const left = () => toCheck(games).filter(g => !tried.has(g.id));
function work() {
  const todo = left().length, done = games.filter(g => g.check).length;
  $('work').hidden = !todo && !busy;
  if ($('work').hidden) return;
  if (!$('work').children.length) {
    $('work').innerHTML = `<p id="w-text"></p><div class="bar" aria-hidden="true"><i id="w-bar"></i></div><p class="muted small">Stockfish looks at your finished games here on your device, about a minute for each. You can keep asking questions.</p><button type="button" id="w-stop"></button>`;
    $('w-stop').onclick = () => { paused = !paused; broken = false; try { localStorage.setItem(PAUSED, paused ? '1' : '0'); } catch (e) {} if (paused) engine.stop(); work(); run(); };
  }
  $('w-text').innerHTML = `<b>${broken ? 'The check stopped.' : paused ? 'Paused.' : 'Checking your games.'}</b> ${count(done, 'game')} checked, ${todo} to go.`;
  $('w-stop').textContent = broken ? 'Try again' : paused ? 'Go on' : 'Pause';
  if (broken) paused = true;
  $('w-bar').style.width = 100 * (done + part) / Math.max(1, done + todo) + '%';
}
async function run() {
  if (busy) return;
  busy = true;
  while (!paused && !document.hidden) {
    const g = left()[0]; if (!g) break;
    try {
      const r = await fetch('/api/games/' + g.id, { credentials: 'same-origin' }); if (!r.ok) throw new Error('game');
      const { game } = await r.json(); let extra = {}; try { extra = JSON.parse(game.extra || '{}') || {}; } catch (e) {}
      const moves = Array.isArray(game.moves) ? game.moves : game.moves.split(' ');
      const check = await checkGame({ start_fen: game.start_fen, moves, player_color: game.player_color, from: extra.resumedAt | 0 }, engine, { go: p => { part = p; work(); return !paused && !document.hidden; } });
      if (!check) break; // stopped: this game starts again later
      tried.add(g.id);
      if (!await keepCheck(g.id, check)) throw new Error('not saved');
      g.check = check; part = 0;
      if (['mistakes', 'endgames', 'practise'].includes(asked)) answer();
    } catch (e) { if (!paused && !document.hidden) { broken = true; paused = true; tried.delete(g.id); } break; }
  }
  busy = false; part = 0; if (document.hidden || !left().length) engine.stop();
  work();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });

// ------------------------------------------------------------ start
function face() { const c = loadCoach() || DEFAULT_COACH; $('face').innerHTML = coachSvg(c.look, 76); $('hello').textContent = `${c.name} looks at your own games, and looks things up for you.`; }
// ------------------------------------------------------------ categories and typed questions
const VIEWS = ['mine', 'opening', 'player', 'endgame', 'champion'], NAMES = { mine: 'My games', opening: 'Openings', endgame: 'Endgames', champion: 'Champions' }, EXAMPLES = { ...BASIC, champion: CHAMPION_EXAMPLES };
let at = null;
function view(id) {
  if (id === at) return;
  at = id;
  for (const b of $('views').children) b.setAttribute('aria-pressed', b.dataset.view === id);
  $('ready').hidden = id !== 'mine'; $('look').hidden = id === 'mine'; $('q-no').hidden = true;
  $('q').value = ''; $('q').placeholder = 'For example: ' + EXAMPLES[id][0];
  history.replaceState(null, '', id === 'mine' ? location.pathname : '#' + id);
  if (id !== 'mine') openForm(id);
}
const understand = async (id, text) => {
  if (id === 'mine') return aboutMine(text);
  if (id === 'champion') return aboutChampion(text, await loadChampions());
  if (id === 'player') return aboutPlayer(text);
  if (id === 'endgame') return aboutEndgame(text);
  if (!await loadOpenings()) throw new Error('openings');
  return aboutOpening(text, openingsList());
};
function follow(q) {
  if (q.ask) {
    asked = q.ask; when = q.when || 'all';
    if (when === 'own') { $('own-from').value = q.from; $('own-to').value = q.to; }
    answer(true);
  } else if (q.line) opening(q.line); else if (q.player) player(q.player); else if (q.series || q.events || q.latest) champion(q); else endgame(q.ending);
}
let typedAt = 0;
async function askTyped(text) {
  const id = at, n = ++typedAt, no = $('q-no'); no.hidden = true;
  if (!text.trim()) return;
  let q = null, other = null;
  try {
    q = await understand(id, text);
    // The right question in the wrong category. (Any word could be a player's name, so not that one.)
    if (!q) for (const v of ['mine', 'endgame', 'opening', 'champion']) if (v !== id && !other) { const x = await understand(v, text); if (x && !x.board) other = v; }
  } catch (e) { if (n !== typedAt || at !== id) return; no.innerHTML = '<p>That didn’t load. Check your internet connection and ask again.</p>'; no.hidden = false; return; }
  if (n !== typedAt || at !== id) return;
  if (q) return follow(q);
  no.innerHTML = `<h2>Invalid question, cannot answer</h2>${other ? `<p>That is a question for “${NAMES[other]}”.</p><div class="picks"><button type="button" data-go="${other}">Ask it there</button></div>` : `<p>Here the coach can answer questions like these:</p><div class="picks">${EXAMPLES[id].map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>`}`;
  no.hidden = false;
  no.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.go) view(b.dataset.go); $('q').value = b.dataset.q || text; askTyped($('q').value); };
}
async function start() {
  face();
  let r; try { r = await coachData(); } catch (e) { r = null; }
  if (!r) {
    const member = await fetch('/api/me', { credentials: 'same-origin' }).then(x => x.ok || x.status !== 401, () => true);
    $('note').innerHTML = member ? 'Your games could not be loaded. Check your internet connection and <a href="/coach/ask">try again</a>.'
      : '<p>Your coach answers from your saved games, so you need an account first.</p><div class="do"><a class="go" href="/login?signup=1&next=/coach/ask">Make a free account</a><a href="/login?login=1&next=/coach/ask">Log in</a></div>';
    return;
  }
  ({ games, more } = r); setCoach(true);
  $('when').innerHTML = WHEN.map(([id, name]) => `<button type="button" data-when="${id}">${name}</button>`).join('');
  $('asks').innerHTML = ASKS.map(([id, name]) => `<button type="button" data-ask="${id}">${name}</button>`).join('');
  $('when').onclick = e => { const b = e.target.closest('[data-when]'); if (b) { when = b.dataset.when; answer(); } };
  $('asks').onclick = e => { const b = e.target.closest('[data-ask]'); if (b) { asked = b.dataset.ask; answer(true); } };
  $('own-from').onchange = $('own-to').onchange = () => answer();
  $('note').hidden = true; $('views').hidden = $('q-form').hidden = false;
  $('views').onclick = e => { const b = e.target.closest('[data-view]'); if (b) view(b.dataset.view); };
  $('q-form').onsubmit = e => { e.preventDefault(); $('q').blur(); askTyped($('q').value); };
  $('q').oninput = () => { typedAt++; $('q-no').hidden = true; const text = $('q').value; if (at === 'opening') suggest(text, () => at === 'opening' && $('q').value === text); };
  view(VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'mine');
  answer(); work();
  syncCoachFromServer().then(c => { if (c) face(); });
  setTimeout(run, 1500); // the page first, then the engine
}
start();
