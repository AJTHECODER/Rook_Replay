// Ask your coach (/coach/ask): tap a time and a question. The answers are counted in src/ask-coach-core.js. While the page is open, games
// that Stockfish hasn't seen yet are checked here one by one (src/coach-check.js), on the player's own device.
import { secondTap } from './second-tap.js';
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
import { LABELS, addFacts, all, endings, facts, firstMoves, groups, labelWords, labelled, only, pieceName, speed, streaks } from './coach-moves.js';
import { CLASSES, CLASS_ORDER } from './review.js';
import { browserEngine } from './puzzle-engine.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const count = (n, one, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
const side = c => (c === 'white' ? 'White' : 'Black');
const review = (id, ply, words = 'See the move') => `<a href="/board?review=${id}${ply === undefined ? '' : '&at=' + (ply + 1)}">${words}</a>`;
const buttons = go => go.map(([href, words], i) => `<a ${i ? '' : 'class="go" '}href="${href}">${words}</a>`).join('');
const notYet = text => `<h2>Not enough games yet</h2><p>${text}</p>`;

let games = [], more = false, locked = false, when = 'all', asked = null, turn = 0;
let part = {}; // of a typed question: { only: which games, called: an opening, kinds: labels, act, man }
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

// ---- the player's own moves
const unreviewed = (list, kinds) => {
  if (locked && kinds.some(k => k === 'brilliant' || k === 'speculative')) return `<h2>This is part of Pro</h2><p>Your ${kinds.map(k => labelWords(k, 2)).join(' and ')} are counted with Pro, here and on Stats.</p><div class="do">${buttons([['/pro', 'See what Pro has']])}</div>`;
  const g = list.find(x => x.plies >= 2);
  return `<h2>Review your games first</h2><p>None of ${list.length === 1 ? 'this 1 game' : `these ${list.length} games`} has been reviewed yet, so the coach doesn’t know which moves were good or bad. The board also reviews your saved games by itself, one after another, while it is open and you are not playing.</p>${g ? `<div class="do"><a class="go" href="/board?review=${g.id}">Review your latest game</a></div>` : ''}`;
};
const based = (of, list) => `From ${of === list.length ? count(of, 'reviewed game') : `${of} reviewed ${of === 1 ? 'game' : 'games'} of ${list.length}`}.${of < list.length ? ' The others haven’t been reviewed yet, so there may be more.' : ''}`;
const tag = k => `<i class="tag" style="background:${CLASSES[k].color}" aria-hidden="true">${CLASSES[k].sym}</i>`;
const RESULT = { win: 'Won', loss: 'Lost', draw: 'Draw' };
const gameRow = (g, right = '', q = '') => `<li><a href="/board?review=${g.id}${q}"><b>${RESULT[g.result] || 'Played'}${g.against ? ` against ${esc(g.against)}` : ''}, ${date(g.t)}</b><span>${right}</span></a></li>`;
const gameList = (rows, first = 5) => `<ul class="games">${rows.slice(0, first).join('')}</ul>${rows.length > first ? `<details><summary>Show ${rows.length - first} more</summary><ul class="games">${rows.slice(first, 100).join('')}</ul></details>` : ''}`;
const known = new Map(); // game id: what happened in it
let moveLists = null;
async function countActs(list) {
  moveLists = moveLists || fetch('/api/ask-coach/moves', { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(j => new Map(j.games.map(g => [g.id, g])));
  let by; try { by = await moveLists; } catch (e) { moveLists = null; throw e; }
  const out = []; let t = performance.now();
  for (const g of list) {
    const m = by.get(g.id); if (!m) continue;
    if (!known.has(g.id)) known.set(g.id, facts(m));
    out.push({ g, f: known.get(g.id) });
    if (performance.now() - t > 40) { await new Promise(r => setTimeout(r)); t = performance.now(); } // the page stays quick
  }
  return out;
}
const often = (n, of) => (!n || of < 2 ? '' : ` That is about ${n >= of ? (n / of).toFixed(1).replace(/\.0$/, '') + ' in each game' : of / n < 1.5 ? 'one in each game' : `one in every ${Math.round(of / n)} games`}.`);
const MOVE_ASKS = [
  ['moves', 'How good were my moves?', list => {
    const show = CLASS_ORDER.filter(k => !(locked && (k === 'brilliant' || k === 'speculative'))), l = labelled(list, show);
    if (!l.of) return unreviewed(list, []);
    const good = ['brilliant', 'great', 'best', 'excellent', 'good', 'book'].reduce((a, k) => a + (l.each[k] || 0), 0), bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].reduce((a, k) => a + l.each[k], 0);
    return `<h2>${count(good, 'good move')}, ${bad.toLocaleString('en')} bad</h2><p>${based(l.of, list)} Tap a kind of move to see the games.</p>
      <ul class="kinds">${show.map(k => `<li><button type="button" data-kind="${k}">${tag(k)}<b>${CLASSES[k].label}</b><span>${l.each[k].toLocaleString('en')}</span></button></li>`).join('')}</ul>${locked ? '<p class="muted small">Brilliant and speculative moves are counted with <a href="/pro">Pro</a>.</p>' : ''}`;
  }],
  ['did', 'How often did I castle, capture or check?', async list => {
    const rows = await countActs(list), s = addFacts(rows.map(x => x.f)), { act, man } = part, per = n => often(n, s.games);
    if (!s.games) return notYet(`The coach counts this in games of normal chess, and there are none here.${longer()}`);
    const LINES = {
      moves: [`You made ${count(s.moves, 'move')}`, `About ${Math.round(s.moves / s.games)} in each game.`],
      castle: [`You castled ${count(s.castle, 'time')}`, `In ${s.castle} of ${count(s.games, 'game')}: ${s.castle - s.long} on the king’s side and ${s.long} on the queen’s side.`],
      take: man ? [`You took ${count(s.takes[man], pieceName(man, 1))}`, per(s.takes[man])] : [`You made ${count(all(s.takes), 'capture')}`, ['p', 'n', 'b', 'r', 'q'].map(p => count(s.takes[p], pieceName(p, 1))).join(', ') + '.'],
      lost: man ? [`You lost ${count(s.lost[man], pieceName(man, 1))}`, `Trades count too: you took ${s.takes[man]} yourself.`] : [`You lost ${count(all(s.lost), 'piece')}, pawns included`, ['p', 'n', 'b', 'r', 'q'].map(p => count(s.lost[p], pieceName(p, 1))).join(', ') + '. Trades count too.'],
      check: [`You gave ${count(s.check, 'check')}`, per(s.check)],
      promote: [`You promoted ${count(s.promote, 'pawn')}`, per(s.promote)],
      passant: [`You captured en passant ${count(s.passant, 'time')}`, per(s.passant)],
      moved: man ? [`You moved your ${/[qk]/.test(man) ? pieceName(man, 1) : pieceName(man, 2)} ${count(s.moved[man], 'time')}`, `That is ${Math.round(100 * s.moved[man] / Math.max(1, s.moves))}% of your ${count(s.moves, 'move')}. Castling counts as a king move.`]
        : [`You move your ${pieceName(Object.keys(s.moved).reduce((a, b) => (s.moved[b] > s.moved[a] ? b : a)), 2).replace(/^(queen|king)s$/, '$1')} the most`, Object.entries(s.moved).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${pieceName(p, 2).replace(/^(queen|king)s$/, '$1')} ${n.toLocaleString('en')}`).join(', ') + '. Castling counts as a king move.'],
    };
    const first = act && LINES[act], HAS = { castle: f => f.castle, promote: f => f.promote, passant: f => f.passant }[act], seen = HAS ? rows.filter(x => !x.f.bad && HAS(x.f)).sort((a, b) => b.g.t - a.g.t) : [];
    const other = ['castle', 'take', 'check', 'promote', 'passant'].filter(k => k !== act).map(k => `<li>${k === 'take' ? `You made ${count(all(s.takes), 'capture')}` : LINES[k][0]}</li>`).join('');
    return `<h2>${first ? first[0] : 'What you did in your games'}</h2>${first ? `<p>${first[1].trim()}</p>` : ''}${seen.length && act !== 'castle' ? gameList(seen.map(x => gameRow(x.g))) : ''}<ul class="wins">${other}</ul>
      <p class="muted small">From ${count(s.games, 'game')} of normal chess${s.games < list.length ? `, of ${list.length}` : ''}. The coach looks at your latest 1,000 games for this.</p>`;
  }],
  ['last', 'What happened in my last games?', list => {
    const latest = [...list].sort((a, b) => b.t - a.t || b.id - a.id), g = latest[0], bad = g.lab && g.lab.all && ['mistake', 'miss', 'blunder'].map(k => [k, g.lab[k] | 0]).filter(x => x[1]);
    const text = `<h2>${RESULT[g.result] || 'Played'}${g.against ? ` against ${esc(g.against)}` : ''}</h2><p>You had ${side(g.color)}, on ${date(g.t)}. ${g.end ? `It ended with: ${esc(/^time( out)?$/i.test(g.end) ? 'time ran out' : g.end.toLowerCase())}.` : ''}${bad ? (bad.length ? ` You made ${bad.map(([k, n]) => count(n, labelWords(k, 1), labelWords(k, 2))).join(', ')}.` : ' No mistakes or blunders, well done.') : ''}</p><div class="do"><a class="go" href="/board?review=${g.id}">${g.lab ? 'See the review' : 'Review this game'}</a></div>`;
    return text + (latest.length > 1 ? `<h3>Before that</h3>${gameList(latest.slice(1, 11).map(x => gameRow(x)), 4)}` : '');
  }],
];
const nothing = what => `<h2>None yet</h2><p>${what}</p>`;
const table = rows => `<div>${rows.map(r => `<div class="item"><p><b class="big">${esc(r.name)}</b></p>${wdl(r)}<p>${count(r.n, 'game')}: ${lost(r)}.</p></div>`).join('')}</div>`;
// Only typed: these have no button.
const TYPED = [
  ['label', '', list => {
    const { kinds } = part, l = labelled(list, kinds), words = kinds.map(k => count(l.each[k], labelWords(k, 1), labelWords(k, 2)));
    if (!l.of || (locked && kinds.some(k => k === 'brilliant' || k === 'speculative'))) return unreviewed(list, kinds);
    const tell = kinds.length === 1 ? `<p>${tag(kinds[0])} ${LABELS[kinds[0]][1]}</p>` : '', clean = l.of - l.games.length;
    return `<h2>${words.join(', ').replace(/, ([^,]*)$/, ' and $1')}</h2>${tell}<p>${based(l.of, list)}${often(l.n, l.of)}${l.of > 1 && l.n ? ` ${count(clean, 'game')} had none.` : ''}</p>${l.games.length ? `<h3>${l.games.length > 1 ? 'The games, latest first' : 'The game'}</h3>${gameList(l.games.map(x => gameRow(x.game, x.n, `&show=${kinds.find(k => x.game.lab[k])}`)))}${l.games.length > 5 ? `<p>The most in one game: ${Math.max(...l.games.map(x => x.n))}. ${review(l.games.reduce((a, b) => (b.n > a.n ? b : a)).game.id, undefined, 'See that game')}</p>` : ''}` : ''}
      <div class="do"><button type="button" data-ask-now="moves">All kinds of moves</button></div>`;
  }],
  ['ends', '', list => `<h2>How your games ended</h2>${table(endings(list))}`],
  ['streak', '', list => {
    const s = streaks(list), last = x => (x.end && x.best > 1 ? ` It ended up on ${date(x.end.t)}.` : '');
    return `<h2>${s.win.best > 1 ? `${s.win.best} wins in a row` : s.win.best ? 'One win at a time so far' : 'No win yet'}</h2>${s.win.best > 1 ? `<p>That is your longest winning streak.${last(s.win).replace('It ended up on', 'The last of them was on')}</p>` : ''}<p>${s.win.now > 1 ? `Right now you have won ${s.win.now} in a row.` : s.loss.now > 1 ? `Your last ${s.loss.now} games were losses. A short break or an easier bot can help.` : ''} Your longest run without a loss is ${count(s.safe.best, 'game')}.</p>`;
  }],
  ['long', '', list => {
    const by = list.filter(g => g.plies > 1).sort((a, b) => a.plies - b.plies), mv = g => count(Math.ceil(g.plies / 2), 'move'), wins = by.filter(g => g.result === 'win');
    if (!by.length) return notYet('There is no game here with moves in it.');
    const row = (title, g) => `<div class="item"><p><b class="big">${title}: ${mv(g)}</b></p><ul class="games">${gameRow(g)}</ul></div>`;
    return `<h2>How long your games are</h2><p>A game of yours has ${count(Math.round(by.reduce((a, g) => a + g.plies / 2, 0) / by.length), 'move')} on average.</p>${row('Longest', by[by.length - 1])}${row('Shortest', by[0])}${wins.length ? row('Quickest win', wins[0]) : ''}`;
  }],
  ['bestwin', '', list => {
    const b = results(list).beaten; if (b) return `<h2>Your strongest win: ${esc(b.against)}</h2><p>On ${date(b.t)}, with ${side(b.color)} and without hints or take-backs.</p><div class="do"><a class="go" href="/board?review=${b.id}">See the game</a></div>`;
    return nothing('The coach looks for a win against a bot, without hints or take-backs.');
  }],
  ['who', '', list => {
    const by = groups(list, g => g.against);
    return by.length ? `<h2>You played ${esc(by[0].name)} the most</h2><p>${count(by.length, 'different opponent')}.</p>${table(by.slice(0, 6))}` : nothing('No opponents were saved with these games.');
  }],
  ['speeds', '', list => {
    const by = groups(list, g => g.tc || 'No clock');
    return `<h2>${by[0].name === 'No clock' ? 'Mostly without a clock' : `You play ${esc(by[0].name)} the most`}</h2>${table(by.slice(0, 6).map(x => ({ ...x, name: x.name + (speed(x.name) ? ` (${speed(x.name)})` : '') })))}`;
  }],
  ['first', '', list => {
    const f = firstMoves(list, sans), say = x => x.moves.map(m => `<b>${esc(m.san)}</b> (${m.n} of ${x.n})`).join(', ');
    if (!f.white.n && !f.black.length) return notYet(`The coach needs a game of normal chess with at least 5 moves for this.${longer()}`);
    return `<h2>${f.white.n ? `You mostly start with ${esc(f.white.moves[0].san)}` : 'Your first moves'}</h2>${f.white.n ? `<p>With White: ${say(f.white)}.</p>` : ''}${f.black.map(x => `<p>With Black, against 1. ${esc(x.after)}: ${say(x)}.</p>`).join('')}`;
  }],
  ['openings', '', async list => {
    await needOpenings(); const by = groups(list, g => { const n = g.opens && nameOf(g); return n && `${n.split(/[:,]/)[0].trim()} with ${side(g.color)}`; });
    return by.length ? `<h2>The openings you play most</h2>${table(by.slice(0, 6))}` : notYet(`The coach needs a game of normal chess with at least 5 moves for this.${longer()}`);
  }],
  ['started', '', list => { const g = [...list].sort((a, b) => a.t - b.t || a.id - b.id)[0]; return `<h2>${date(g.t)}</h2><p>That is ${more ? 'the oldest game the coach can see' : 'your first saved game here'}.</p><ul class="games">${gameRow(g)}</ul>`; }],
  ['rating', '', () => `<h2>Your rating is on Stats</h2><p>There you see your rating now and how it changed over time.</p><div class="do">${buttons([['/stats', 'Open Stats']])}</div>`],
  ['puzzles', '', () => `<h2>Your puzzles are on Stats</h2><p>The coach here looks at games. Stats shows the puzzles you solved.</p><div class="do">${buttons([['/stats', 'Open Stats']])}</div>`],
];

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
const EVERY = [...ASKS, ...MOVE_ASKS, ...TYPED];
// "Only your last 10 games, with White."
function onlyText() {
  const o = part.only; if (!o) return '';
  const VAR = { standard: 'normal chess', chess960: 'Chess960', crazyhouse: 'Crazyhouse', kingofthehill: 'King of the Hill', threecheck: 'Three-check', atomic: 'Atomic', antichess: 'Antichess', horde: 'Horde', racingkings: 'Racing Kings' };
  const bits = [o.last && (o.last === 1 ? 'your last game' : `your last ${o.last} games`), o.color && `with ${side(o.color)}`, o.vs && `against ${o.vs}`, o.against && `against ${esc(o.against.map(w => w[0].toUpperCase() + w.slice(1)).join(' '))}`, o.called && `with the ${esc(o.called)}`, o.speed && `${o.speed} games`, o.variant && VAR[o.variant]].filter(Boolean);
  return `<p class="muted small">Only ${bits.join(', ')}.</p>`;
}
async function answer(byTap) {
  const box = $('answer'), n = ++turn, ask = EVERY.find(a => a[0] === asked), o = part.only;
  let list = chosen();
  if (o && list.length) { if (o.open) await loadOpenings(); if (n !== turn) return; list = only(list, o, nameOf); }
  for (const b of $('asks').children) b.setAttribute('aria-pressed', b.dataset.ask === asked);
  for (const b of $('when').children) b.setAttribute('aria-pressed', b.dataset.when === when);
  $('own').hidden = when !== 'own';
  let html;
  if (!ask) html = `<p>You have ${count(games.length, 'saved game')}${more ? ' (only the latest ones are counted)' : ''}. Tap a question.</p>`;
  else if (asked === 'rating' || asked === 'puzzles') html = ask[2]();
  else if (!list.length && o) html = `<h2>No games like that</h2><p>You have no saved games ${inTime()} that fit.${longer()}</p>${onlyText()}`;
  else if (!list.length) html = notYet(games.length ? `You have no saved games ${inTime()}.${longer()}` : 'You have no saved games. Play one, and ask again.') + (games.length ? '' : `<div class="do">${buttons([['/board', 'Play a bot']])}</div>`);
  else {
    const slow = setTimeout(() => { if (n === turn) box.innerHTML = '<p class="muted">Looking through your games…</p>'; }, 200);
    try { html = await ask[2](list) + (asked === 'last' && o && o.last ? '' : onlyText()); } catch (e) { html = '<p>That didn’t load. Check your internet connection and tap the question again.</p>'; }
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
let busy = false, broken = false, share = 0;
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
  $('w-bar').style.width = 100 * (done + share) / Math.max(1, done + todo) + '%';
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
      const check = await checkGame({ start_fen: game.start_fen, moves, player_color: game.player_color, from: extra.resumedAt | 0 }, engine, { go: p => { share = p; work(); return !paused && !document.hidden; } });
      if (!check) break; // stopped: this game starts again later
      tried.add(g.id);
      if (!await keepCheck(g.id, check)) throw new Error('not saved');
      g.check = check; share = 0;
      if (['mistakes', 'endgames', 'practise'].includes(asked)) answer();
    } catch (e) { if (!paused && !document.hidden) { broken = true; paused = true; tried.delete(g.id); } break; }
  }
  busy = false; share = 0; if (document.hidden || !left().length) engine.stop();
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
  if (id === 'mine') {
    const opponents = [...new Set(games.map(g => g.against).filter(Boolean))], q = aboutMine(text, undefined, { opponents });
    return q || (await loadOpenings() ? aboutMine(text, undefined, { opponents, openings: openingsList() }) : null);
  }
  if (id === 'champion') return aboutChampion(text, await loadChampions());
  if (id === 'player') return aboutPlayer(text);
  if (id === 'endgame') return aboutEndgame(text);
  if (!await loadOpenings()) throw new Error('openings');
  return aboutOpening(text, openingsList());
};
function follow(q) {
  if (q.ask) {
    asked = q.ask; when = q.when || 'all'; part = { only: q.only, kinds: q.kinds, act: q.act, man: q.man };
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
  ({ games, more, locked = false } = r); setCoach(true);
  $('when').innerHTML = WHEN.map(([id, name]) => `<button type="button" data-when="${id}">${name}</button>`).join('');
  $('asks').innerHTML = [...ASKS.slice(0, 2), ...MOVE_ASKS, ...ASKS.slice(2)].map(([id, name]) => `<button type="button" data-ask="${id}">${name}</button>`).join('');
  // The second tap of a double tap must not open a link that the first one has just brought under the finger, often one to a game.
  let tapped = null;
  document.addEventListener('click', e => { const on = e.target.closest('a, button'), twice = secondTap(e); if (twice && on !== tapped && on && on.matches('a')) { e.preventDefault(); e.stopPropagation(); } if (!twice) tapped = on; }, true);
  $('when').onclick = e => { const b = e.target.closest('[data-when]'); if (b) { when = b.dataset.when; answer(); } };
  $('asks').onclick = e => { const b = e.target.closest('[data-ask]'); if (b) { asked = b.dataset.ask; part = {}; answer(true); } };
  $('answer').onclick = e => { const b = e.target.closest('[data-kind], [data-ask-now]'); if (!b) return; asked = b.dataset.askNow || 'label'; part = { only: part.only, kinds: b.dataset.kind && [b.dataset.kind] }; answer(); $('answer').scrollIntoView({ block: 'nearest' }); };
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
