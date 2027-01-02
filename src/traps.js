// Opening traps (/traps): first the page shows a trap move by move and says why, then the player tries it on a bot.
// The traps are in traps-data.json, written by tools/check-traps.mjs, which checks every line with Stockfish.
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { makeSan, makeSanAndPlay } from 'chessops/san';
import { Board, sameMove } from './school-board.js';
import { esc } from './school-drill.js';
import { lockIcon, pax } from './school-art.js';
import { BOTS } from './bots.js';
import { lastPlan } from './plan.js';
import { TRAPS, trapById, trapOpen, trapsOf } from './traps-core.js';
import { glide } from './style.js';

const $ = id => document.getElementById(id), main = $('main');
const uci = text => text ? text.split(' ') : [];

// ---------------------------------------------------------------- progress: the traps that worked on the bot
const LOCAL = 'cb-traps';
let me = { guest: true, pro: false }, done = new Set(), side = 'white';
const localDone = () => { try { const x = JSON.parse(localStorage.getItem(LOCAL) || '[]'); return Array.isArray(x) ? x.filter(trapById) : []; } catch (e) { return []; } };
const keep = () => { try { localStorage.setItem(LOCAL, JSON.stringify([...done])); } catch (e) {} };
async function api(ids) {
  const r = await fetch('/api/traps', { credentials: 'same-origin', ...(ids ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }) } : {}) });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('not saved');
  return r.json();
}
// The browser keeps a copy too. What it has and the server doesn't (a visitor who made an account, or a time without
// internet) is sent the next time the page opens.
async function start() {
  done = new Set(localDone());
  try {
    let j = await api();
    if (!j) return;
    const more = [...done].filter(id => !j.done.includes(id) && trapOpen(trapById(id), j.pro));
    if (more.length) j = await api(more) || j;
    me = { guest: false, pro: j.pro }; done = new Set(j.done);
    try { localStorage.removeItem(LOCAL); } catch (e) {}
  } catch (e) { const p = lastPlan(); if (p) me = { guest: false, pro: p.pro }; } // no answer: go on with what the browser knows
}
let saving = null;
function finished(t) {
  if (done.has(t.id)) return;
  done.add(t.id); if (me.guest) { keep(); return; }
  saving = api([t.id]).then(j => { if (!j) keep(); }, keep).finally(() => { saving = null; });
}

// ---------------------------------------------------------------- the list
const open = t => trapOpen(t, me.pro);
const nextOf = s => trapsOf(s).find(t => open(t) && !done.has(t.id)) || trapsOf(s)[0];
// The moment the trap is set off: the picture in the list.
function moment(t) { const pos = Chess.default(); uci(t.moves).slice(0, t.mistake + 1).forEach(u => pos.play(parseUci(u))); return pos; }
let picked = null;
function list() {
  const all = trapsOf(side), t = picked && picked.side === side ? picked : nextOf(side);
  main.innerHTML = `<div class="top"><div><h1>Opening traps</h1><p class="muted">Learn a trap, then try it on a bot.</p></div>
    <div class="sides" role="group" aria-label="Your colour">${[['white', 'With White'], ['black', 'With Black']].map(([s, name]) => `<button data-side="${s}" class="${s === side ? 'on' : ''}" aria-pressed="${s === side}">${name}</button>`).join('')}</div></div>
    <section class="panel next"><div id="peek" aria-hidden="true"></div><div><h2>${esc(t.name)}</h2><p>${esc(t.idea)}</p>${window.innerWidth > 760 ? go(t) : ''}</div>${window.innerWidth > 760 ? '' : go(t)}</section>
    <section class="panel list">${all.map((x, i) => `<button data-pick="${x.id}" class="${x === t ? 'on' : ''}"><span class="n ${done.has(x.id) ? 'ok' : ''}">${done.has(x.id) ? '✓' : open(x) ? i + 1 : lockIcon}</span>${esc(x.name)}${done.has(x.id) ? '<span class="muted small">done</span>' : open(x) ? '' : '<span class="muted small">Pro</span>'}</button>`).join('')}</section>`;
  Board($('peek')).set(moment(t), side === 'black');
}
const go = t => `<div class="row">${open(t) ? `<button class="primary" data-go="${t.id}">${done.has(t.id) ? 'See it again' : 'Learn this trap'}</button>` : me.guest ? '<a class="btn primary" href="/login?signup=1&amp;next=/traps">Sign up free</a><span class="muted">This trap is part of Pro. New accounts start with Pro for free.</span>' : '<a class="btn primary" href="/pro">See what Pro gives</a><span class="muted">This trap is part of Pro.</span>'}</div>`;

// ---------------------------------------------------------------- one trap
let T, bd, pos, turn = 0; // turn: anything that starts drops whatever was still about to happen on the board
const later = (f, ms) => { const my = turn; setTimeout(() => { if (my === turn) f(); }, ms); };
const status = (text, kind = '') => { $('st').textContent = text; $('st').className = kind; };
const buttons = list => { $('btns').innerHTML = list.filter(Boolean).map(([k, name, first]) => `<button data-a="${k}" class="${first ? 'primary' : ''}">${name}</button>`).join(''); };
const say = (text, small) => { $('say').innerHTML = `<p>${esc(text)}</p>${small ? `<p class="small muted">${esc(small)}</p>` : ''}`; };
const who = (face, name) => { $('face').innerHTML = face; $('name').textContent = name; };
const play = u => { pos.play(parseUci(u)); bd.S.last = [u.slice(0, 2), u.slice(2, 4)]; bd.S.sel = bd.S.hint = null; bd.draw(); };
function set(moves) { pos = Chess.default(); for (const u of moves) pos.play(parseUci(u)); bd.set(pos, T.side === 'black'); bd.arrows([]); const l = moves[moves.length - 1]; if (l) { bd.S.last = [l.slice(0, 2), l.slice(2, 4)]; bd.draw(); } }
function frame() {
  main.innerHTML = `<div class="top"><div class="trap"><button class="link" data-back>← All traps</button><h1>${esc(T.name)}</h1></div></div>
    <div class="play"><div id="board"></div><section class="panel"><div class="who"><div class="face" id="face" aria-hidden="true"></div><div><b id="name"></b><span id="st" role="status"></span></div></div>
    <div id="dots" class="dots" aria-hidden="true"></div><div id="say" aria-live="polite"></div><div id="btns" class="row"></div></section></div>`;
  bd = Board($('board'), { onMove: moved });
  if (window.innerWidth <= 760) $('board').scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
}

// On a phone the button to go on can be below the screen: it comes into view with the text.
const inView = () => { if (window.innerWidth <= 760) $('btns').scrollIntoView({ block: 'nearest', behavior: glide() }); };
const toBoard = () => { if (window.innerWidth <= 760 && $('board').getBoundingClientRect().top < 54) $('board').scrollIntoView({ block: 'start', behavior: glide() }); };

// Learning: page 0 is the idea, then one page for each step, then what to do when it doesn't work.
let at = 0;
const lastPage = () => T.steps.length + 1;
const written = (from, to) => { // the moves of a page, as people write them
  const p = Chess.default(), all = to === 'dodge' ? [...uci(T.moves).slice(0, T.mistake), ...uci(T.dodge)] : uci(T.moves).slice(0, to); let out = '';
  all.forEach((u, i) => { const san = makeSanAndPlay(p, parseUci(u)); if (i >= from) out += (i % 2 ? (i === from ? `${(i + 1) / 2}…` : '') : `${i / 2 + 1}.`) + san + ' '; });
  return out.trim();
};
function learn(page) {
  turn++; at = page; game = null; toBoard(); bd.S.live = false; who(pax(), 'Professor Pax');
  $('dots').innerHTML = Array.from({ length: lastPage() }, (_, i) => `<i class="${i < page ? 'ok' : ''}"></i>`).join('');
  const all = uci(T.moves), n = T.steps.length;
  if (!page) {
    set([]); status(`${T.opening}. You play ${T.side === 'white' ? 'White' : 'Black'}.`);
    say(T.idea, T.risky ? 'This opening is risky. A player who knows the trap gets the better game, so keep it for quick games with friends.' : 'This opening is safe. If the trap doesn’t work, your game is still fine.');
    buttons([['next', 'Show me', 1]]); inView(); return;
  }
  const other = page > n, from = other ? T.mistake : page > 1 ? T.steps[page - 2][0] : 0, moves = other ? uci(T.dodge) : all.slice(from, T.steps[page - 1][0]);
  set(all.slice(0, from)); $('say').innerHTML = ''; status(other ? 'What if they don’t fall for it?' : written(from, T.steps[page - 1][0]));
  buttons([['prev', 'Back'], other ? ['try', 'Try it on a bot', 1] : ['next', page === n ? 'What if they don’t fall for it?' : 'Next', 1]]);
  const end = () => {
    if (other) say(T.dodgeText, `The moves: ${written(T.mistake, 'dodge')}`);
    else say(T.steps[page - 1][1] + (page === n ? ' ' + T.won : ''), T.fell && from === T.mistake ? `In real games, ${T.fell}% of players make this mistake here.` : '');
    inView();
  };
  moves.forEach((u, i) => later(() => { play(u); if (i === moves.length - 1) end(); }, 250 + i * 650));
}

// Trying it on a bot. The first time the bot always walks into the trap, the second time it never does, and after that
// nobody knows. Only the trap's own moves count; a good move that isn't one of them is taken back.
let game = null, played = {}, asked = null;
function bot() {
  turn++; const n = played[T.id] || 0; played[T.id] = n + 1;
  const falls = n === 0 || (n > 1 && Math.random() < .6), B = n ? BOTS.sam : BOTS.rio, all = uci(T.moves);
  game = { falls, first: !n, B, line: falls ? all : [...all.slice(0, T.mistake), ...uci(T.dodge)], i: 0, over: false };
  set([]); $('dots').innerHTML = ''; who(B.icon, B.name);
  say(n ? 'Set the trap again. This time the bot may see it.' : `Set the trap with the moves you learned. ${B.name} will walk into it.`);
  step();
}
const mine = () => pos.turn === T.side;
const HELP = [['hint', 'Hint'], ['show', 'Show me'], ['learn', 'Learn it again']];
function step() { // whoever has to move
  asked = null;
  if (game.i >= game.line.length || pos.isCheckmate()) return result();
  if (mine()) { bd.S.live = true; status('Your move.'); buttons(HELP); return; }
  bd.S.live = false; status('The bot is thinking…');
  const crux = game.i === T.mistake;
  later(() => {
    const san = makeSan(pos, parseUci(game.line[game.i]));
    play(game.line[game.i++]);
    if (crux) say(game.first ? `${game.B.name} plays ${san} and walks into the trap! Now find the best answer.` : `${game.B.name} plays ${san}. Is that the mistake or not? Find the best answer.`);
    step();
  }, crux ? 1100 : 650);
}
function moved(u) {
  if (!game || game.over) return;
  if (u.length === 5) { // the board always makes a queen: here the piece can matter
    asked = u.slice(0, 4); bd.S.live = false; status('Your pawn becomes a new piece. Which one?');
    buttons([['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']]); return;
  }
  answer(u);
}
function answer(u) {
  const want = game.line[game.i], key = game.i > T.mistake || !game.falls ? (game.falls ? game.i : 'd' + (game.i - T.mistake)) : game.i;
  const m = parseUci(u), after = pos.clone(), san = makeSan(pos, m); after.play(m);
  if (after.isCheckmate() || sameMove(pos, u, want)) { play(u); game.i = after.isCheckmate() ? game.line.length : game.i + 1; step(); return; }
  const also = ((T.also || {})[key] || []).some(a => sameMove(pos, a, u));
  bd.S.live = false; bd.S.wrong = u.slice(2, 4); bd.draw(); buttons(HELP);
  status(also ? 'Good, but look for another move.' : 'Not that one. Try again.', also ? '' : 'bad');
  say(also ? `${san} is a good move too. This time, find the one you learned.` : game.i < T.mistake ? `${san} doesn’t set this trap. Look for the move you learned.` : `There is a stronger move than ${san}. Look at every check and every piece you attack.`);
  later(() => { bd.S.wrong = null; bd.S.live = true; bd.draw(); }, 800);
}
function result() {
  game.over = true; bd.S.live = false; bd.draw();
  if (game.falls) finished(T);
  status(game.falls ? 'Your trap worked!' : 'The bot didn’t fall for it, and you played well.', 'good');
  say(game.falls ? T.won : T.dodgeText);
  const n = nextOf(T.side), more = n !== T && open(n) && !done.has(n.id);
  buttons([['try', 'Play again', !more], more && ['other', 'Next trap', 1], !pos.isEnd() && ['on', 'Play on from here']]);
}
const free = () => game && !game.over && mine() && !bd.S.wrong && !asked;
const ACT = {
  next: () => learn(at + 1), prev: () => learn(at - 1), learn: () => learn(0), try: bot,
  hint() { if (!free()) return; bd.S.sel = null; bd.S.hint = game.line[game.i].slice(0, 2); bd.draw(); status('Move the piece on the marked square.'); },
  show() { if (free()) answer(game.line[game.i]); },
  other: () => { location.hash = nextOf(T.side).id; },
  on: () => { location.href = `/board?side=${T.side}&fen=${encodeURIComponent(makeFen(pos.toSetup()))}`; },
};
for (const k of 'qrbn') ACT[k] = () => { if (asked) { const u = asked + k; asked = null; answer(u); } };

// ---------------------------------------------------------------- moving around: /traps is the list, /traps#legal a trap
function route() {
  turn++; game = null; asked = null;
  const t = trapById(location.hash.slice(1));
  if (t) { side = t.side; picked = t; }
  if (t && open(t)) { T = t; frame(); learn(0); } else { T = null; list(); window.scrollTo(0, 0); }
}
main.onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  // The list is drawn anew: with the keyboard, stay on the button that was pressed.
  if (!e.detail && (d.pick || d.side)) setTimeout(() => { const same = main.querySelector(d.pick ? `[data-pick="${d.pick}"]` : `[data-side="${d.side}"]`); if (same) same.focus(); });
  if (d.side) { side = d.side; picked = null; list(); }
  else if (d.pick) { picked = trapById(d.pick); if (location.hash) history.replaceState(null, '', '/traps'); list(); if (window.innerWidth <= 760) window.scrollTo(0, 0); }
  else if (d.go) location.hash === '#' + d.go ? route() : location.hash = d.go;
  else if ('back' in d) { picked = null; history.pushState(null, '', '/traps'); route(); }
  else if (d.a && ACT[d.a]) ACT[d.a]();
};
window.addEventListener('hashchange', route); window.addEventListener('popstate', () => { if (!location.hash) route(); });
let begun = false;
const openPage = () => { if (begun) return; begun = true; side = nextOf('white') && done.has(nextOf('white').id) ? 'black' : 'white'; route(); };
setTimeout(openPage, 5000); // the traps are in the page: a slow answer doesn't keep it shut
start().then(() => { if (!begun) openPage(); else if (main.querySelector('[data-pick]')) { if (location.hash.length > 1) route(); else list(); } });
// For the tests.
window.__traps = { TRAPS, act: ACT, get now() { return { trap: T && T.id, at, live: !!(bd && bd.S.live), want: game && !game.over && mine() ? game.line[game.i] : null, over: !!(game && game.over), falls: game && game.falls, saving: !!saving, done: [...done] }; } };
