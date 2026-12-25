// Guess the move (/games/guess): the player sits in the winner's chair of a famous game and finds the big moves.
// The games are in guess-data.json, written by tools/check-guess.mjs, which gives every legal move a mark with Stockfish.
import { Chess } from 'chessops/chess';
import { parseUci } from 'chessops/util';
import { makeSan } from 'chessops/san';
import { Board, sameMove } from './school-board.js';
import { esc, secondTap } from './school-drill.js';
import { pax } from './school-art.js';
import { FULL, GOOD, HELPED, cleanBest, maxPoints } from './guess-core.js';
import GAMES from './guess-data.json';

const $ = id => document.getElementById(id), main = $('main');
const byId = id => GAMES.find(g => g.id === id), uci = g => g.moves.split(' ');
const phone = () => window.innerWidth <= 760;

// ---------------------------------------------------------------- the best result in each game
// The browser keeps a copy. What it has and the server doesn't (a visitor who made an account, or a time without
// internet) is sent the next time the page opens.
const LOCAL = 'cb-guess';
let guest = true, best = {};
const kept = () => { try { return cleanBest(JSON.parse(localStorage.getItem(LOCAL) || '{}')); } catch (e) { return {}; } };
const keep = () => { try { localStorage.setItem(LOCAL, JSON.stringify(best)); } catch (e) {} };
async function api(send) {
  const r = await fetch('/api/guess', { credentials: 'same-origin', ...(send ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ best: send }) } : {}) });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('not saved');
  return (await r.json()).best;
}
async function start() {
  best = kept();
  try {
    let there = await api();
    if (!there) return;
    guest = false;
    const more = Object.fromEntries(Object.entries(best).filter(([id, n]) => !(there[id] >= n)));
    if (Object.keys(more).length) there = await api(more) || there;
    best = there;
    try { localStorage.removeItem(LOCAL); } catch (e) {}
  } catch (e) { /* no internet: go on with what the browser knows */ }
}
let saving = null;
function finished(id, points) {
  if (best[id] >= points) return;
  best[id] = points;
  if (guest) { keep(); return; }
  saving = api({ [id]: points }).then(ok => { if (!ok) keep(); }, keep).finally(() => { saving = null; });
}

// ---------------------------------------------------------------- the place in a game that isn't finished
// Kept in this browser: { opera: { got: [3, 0], helped: true } }, the points so far and whether the next move had help.
const PLACE = 'cb-guess-open';
const places = () => { try { return JSON.parse(localStorage.getItem(PLACE) || '{}') || {}; } catch (e) { return {}; } };
function placeOf(g) {
  const p = places()[g.id];
  return p && Array.isArray(p.got) && p.got.length <= g.moments.length && p.got.every(x => [0, HELPED, GOOD, FULL].includes(x)) && (p.got.length || p.helped) ? p : null;
}
function keepPlace(p) { // null: the game is finished, or starts again
  const all = places(); if (p) all[G.id] = p; else delete all[G.id];
  try { localStorage.setItem(PLACE, JSON.stringify(all)); } catch (e) {}
}

// ---------------------------------------------------------------- the list
const nextGame = () => GAMES.find(g => !(g.id in best)) || GAMES[0];
const score = id => `${best[id]} of ${maxPoints(id)} points`;
let picked = null;
function list() {
  const g = picked || GAMES.find(placeOf) || nextGame(), go = `<button class="primary" data-go="${g.id}">${placeOf(g) ? 'Go on' : g.id in best ? 'Play it again' : 'Take the chair'}</button>`;
  main.innerHTML = `<div class="top"><h1>Guess the move</h1><p class="muted">Sit in the winner’s chair of a famous game. Can you find the big moves?</p></div>
    <section class="next"><div id="peek" aria-hidden="true"></div><div class="about"><h2>${esc(g.title)}</h2><p class="when">${esc(g.place)}. You are ${esc(g.hero)}, with ${g.side === 'white' ? 'White' : 'Black'}.</p><p>${esc(g.story)}</p>${phone() ? '' : go}</div>${phone() ? go : ''}</section>
    <section class="tiles">${GAMES.map((x, i) => `<button data-pick="${x.id}" class="${x === g ? 'on' : ''}" aria-pressed="${x === g}"><b>${x.year}</b><span>${esc(x.hero)}</span><small>${placeOf(x) ? `Move ${Math.min(placeOf(x).got.length + 1, x.moments.length)} of ${x.moments.length}` : x.id in best ? '✓ ' + score(x.id) : '&nbsp;'}</small></button>`).join('')}</section>`;
  const pos = Chess.default(); uci(g).slice(0, g.moments[0].at).forEach(u => pos.play(parseUci(u)));
  Board($('peek')).set(pos, g.side === 'black');
}

// ---------------------------------------------------------------- one game
// now: the moment (n), whether the player had help or a wrong try (helped), and what the page waits for (wait):
// 'guess' the player's move, 'back' a wrong move is on the board, 'why' the answer is there, 'end' the game is over.
let G, bd, pos, now, turn = 0; // turn: anything that starts drops whatever was still about to happen on the board
const later = (f, ms) => { const my = turn; setTimeout(() => { if (my === turn) f(); }, ms); };
const status = (text, kind = '') => { $('st').textContent = text; $('st').className = kind; };
const say = (...lines) => { $('say').innerHTML = lines.filter(Boolean).map(t => `<p>${esc(t)}</p>`).join(''); };
const buttons = list => { $('btns').innerHTML = list.filter(Boolean).map(([k, name, first]) => `<button data-a="${k}" class="${first ? 'primary' : ''}">${name}</button>`).join(''); };
const mark = u => { bd.S.last = u ? [u.slice(0, 2), u.slice(2, 4)] : []; };
const play = u => { pos.play(parseUci(u)); bd.S.sel = bd.S.hint = null; mark(u); bd.draw(); };
const ply = (i, san) => `${(i >> 1) + 1}${i % 2 ? '...' : '.'}${san}`;
const san = u => makeSan(pos, parseUci(u));
function setAt(i) { // the position before move i of the game
  const all = uci(G); pos = Chess.default(); all.slice(0, i).forEach(u => pos.play(parseUci(u)));
  bd.set(pos, G.side === 'black'); mark(all[i - 1]); bd.draw();
}
const M = () => G.moments[now.n], real = () => uci(G)[M().at];

function open() {
  const p = placeOf(G) || { got: [], helped: false }, all = G.moments.length;
  now = { n: Math.min(p.got.length, all - 1), helped: false, got: p.got.slice(), wait: '' };
  main.innerHTML = `<div class="game"><button class="link" data-back>← All games</button><h1>${esc(G.title)}</h1></div>
    <div class="play"><div id="board"></div><section class="panel"><div class="who"><div class="face" aria-hidden="true">${pax()}</div><div><b>${esc(G.hero)}, ${G.place.slice(-4)}</b><span id="st" role="status"></span></div></div>
    <div id="dots" class="dots"></div><div id="say" aria-live="polite"></div><div id="btns" class="row"></div></section></div>`;
  bd = Board($('board'), { onMove: guessed });
  if (phone()) $('board').scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
  dots();
  if (now.got.length === all) { setAt(M().at + 1); finish(); } // every move was found: only the result was still to come
  else moment(now.n ? G.moments[now.n - 1].at + 1 : 0, !!p.helped);
}
const placed = () => keepPlace({ got: now.got, helped: now.helped && now.got.length === now.n });
function dots() {
  $('dots').innerHTML = G.moments.map((_, i) => `<i class="p${now.got[i] === undefined ? (i === now.n ? ' here' : '') : now.got[i]}"></i>`).join('');
  $('dots').setAttribute('role', 'img'); $('dots').setAttribute('aria-label', `Move ${Math.min(now.n + 1, G.moments.length)} of ${G.moments.length}`);
}
// Plays the game on to the next moment. After a long stretch it only shows the last moves.
function moment(from, helped = false) {
  turn++; const all = uci(G), at = M().at, first = at - from > 10 ? at - 4 : from;
  now.wait = ''; now.helped = helped; bd.S.live = false; bd.arrows([]); dots(); buttons([]);
  setAt(first); status('The game goes on…'); $('say').innerHTML = '';
  for (let i = first; i < at; i++) later(() => play(all[i]), 350 + (i - first) * 600);
  later(ask, 350 + (at - first) * 600);
}
function ask() {
  const p = Chess.default(), all = uci(G), i = M().at - 1; all.slice(0, i).forEach(u => p.play(parseUci(u)));
  now.wait = 'guess'; bd.S.live = true; bd.draw();
  status(`${G.rival[0].toUpperCase() + G.rival.slice(1)} played ${makeSan(p, parseUci(all[i]))}. Your move!`);
  say(M().ask); buttons([!now.helped && ['hint', 'Hint'], ['show', 'Show me']]);
}
const LEFT = {
  a: r => `That is playable, but after ${r} most of your advantage is gone.`,
  b: r => `Then comes ${r}, and nobody is really better.`,
  c: r => `Then comes ${r}, and ${G.rival} has the better game.`,
  d: r => `Then comes ${r}, and ${G.rival} is winning.`,
  e: (r, mate) => mate ? `Then ${r} is checkmate. Ouch!` : `Then comes ${r}, and you get mated soon.`,
};
function guessed(u) {
  if (now.wait !== 'guess') return;
  const r = real();
  if (sameMove(pos, u, r)) { answer(now.helped ? HELPED : FULL, `Yes! ${san(r)} is what ${G.hero} played.`); return; }
  const m = M().moves[u] || 'b', name = san(u);
  if (m === '=' || m === '+') { // good too: it counts, and then the page shows what happened in the game
    bd.S.live = false; now.wait = ''; buttons([]); play(u);
    const text = m === '=' ? `${name} is just as good!` : `${name} is a good move too.`;
    status(text, 'good'); $('say').innerHTML = '';
    later(() => { setAt(M().at); answer(now.helped ? HELPED : m === '=' ? FULL : GOOD, text, `${G.hero} played ${san(r)}.${m === '+' ? ' That is even stronger.' : ''}`); }, 1100);
    return;
  }
  // Not good enough: show the answer to it, then the player tries again.
  now.helped = true; now.wait = ''; placed(); bd.S.live = false; buttons([]); play(u); $('say').innerHTML = '';
  status('Not this one.', 'bad');
  const back = () => { now.wait = 'back'; buttons([['again', 'Try again', 1], ['show', 'Show me']]); };
  if (m.length < 5) { say(`${name} is not the best here.`); back(); return; }
  later(() => { const reply = m.slice(1), rs = san(reply); play(reply); say(`You played ${name}. ${LEFT[m[0]](rs.replace(/[#]/, ''), pos.isCheckmate())}`); back(); }, 800);
}
// The real move goes on the board, with the reason why it is good.
function answer(points, text, more) {
  turn++; const last = now.n === G.moments.length - 1;
  now.got[now.n] = points; now.wait = 'why'; placed(); bd.S.live = false; play(real()); dots();
  status(points ? `${text} ${points === 1 ? '1 point.' : points + ' points.'}` : text, points ? 'good' : '');
  say(more, M().why); buttons([[last ? 'finish' : 'next', last ? 'See how it ended' : 'Go on', 1]]);
}
function finish() { // the last moves, and then the result
  turn++; const all = uci(G), from = M().at + 1; now.wait = ''; buttons([]); $('say').innerHTML = '';
  const show = all.length - from > 10 ? from : all.length; // a long tail is not shown: the words say how it ended
  if (show > from) status('The game goes on…');
  for (let i = from; i < show; i++) later(() => play(all[i]), 300 + (i - from) * 600);
  later(() => {
    const sum = now.got.reduce((a, b) => a + b, 0), found = now.got.filter(x => x >= GOOD).length, n = nextGame();
    finished(G.id, sum); keepPlace(null); now.wait = 'end';
    const after = nextGame();
    status(`You got ${sum} of ${maxPoints(G.id)} points.`, 'good');
    $('say').innerHTML = `<p>${esc(G.end)}</p><p>${found ? `You found ${found} of ${G.moments.length} moves on your own.` : 'These moves are hard. Now you know the ideas behind them.'}</p><p class="take"><b>Take this with you</b>${esc(G.lesson)}</p>`;
    const next = after === G ? (n === G ? GAMES[(GAMES.indexOf(G) + 1) % GAMES.length] : n) : after;
    buttons([['other', 'Next game', 1], ['retry', 'Play again'], ['whole', 'See the whole game']]); now.next = next.id;
  }, show > from ? 300 + (show - from) * 600 : 0);
}
const ACT = {
  hint() { if (now.wait !== 'guess') return; now.helped = true; placed(); bd.S.sel = null; bd.S.hint = real().slice(0, 2); bd.draw(); status('Move the piece on the marked square.'); buttons([['show', 'Show me']]); },
  show() { if (now.wait !== 'guess' && now.wait !== 'back') return; setAt(M().at); answer(0, `${G.hero} played ${san(real())}.`); },
  again() { if (now.wait !== 'back') return; setAt(M().at); ask(); },
  next() { if (now.wait !== 'why') return; const from = M().at + 1; now.n++; moment(from); },
  finish() { if (now.wait === 'why') finish(); },
  other() { location.hash = now.next; },
  retry() { keepPlace(null); open(); },
  whole() { location.href = `/analysis?fen=${encodeURIComponent('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')}&moves=${uci(G).join(',')}&ply=0`; },
};

// ---------------------------------------------------------------- moving around: /games/guess is the list, #opera a game
function route() {
  turn++; const g = byId(location.hash.slice(1));
  if (g) { picked = G = g; open(); } else { G = null; list(); window.scrollTo(0, 0); }
}
main.onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.pick) { picked = byId(d.pick); list(); if (phone()) window.scrollTo(0, 0); else main.querySelector(`[data-pick="${d.pick}"]`).focus(); }
  else if (d.go) location.hash = d.go;
  else if ('back' in d) { picked = null; history.pushState(null, '', '/games/guess'); route(); }
  else if (d.a && ACT[d.a] && !secondTap(e)) ACT[d.a]();
};
window.addEventListener('hashchange', route); window.addEventListener('popstate', () => { if (!location.hash) { picked = null; route(); } });
// The games are in the page: when the player's results take long, the list opens without them.
let begun = false;
const begin = () => { if (!begun) { begun = true; route(); } };
setTimeout(begin, 4000);
start().then(() => { if (!begun) begin(); else if (!G && !picked) route(); });
// For the tests.
window.__guess = { GAMES, get now() { return { game: G && G.id, n: now && now.n, wait: now && now.wait, want: G && now.wait === 'guess' ? real() : null, moves: G && now.wait === 'guess' ? M().moves : null, saving: !!saving, best }; } };
