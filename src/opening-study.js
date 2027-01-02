// The opening study (/opening-study): pick an opening and learn to play it. Each opening has a main line and two other answers.
// The page first shows a line move by move and says why, then the player plays it. At the end all the lines come in any order,
// from memory. The openings are in opening-study-data.json, written by tools/check-opening-study.mjs with Stockfish.
import { Chess } from 'chessops/chess';
import { parseUci } from 'chessops/util';
import { makeSan, makeSanAndPlay } from 'chessops/san';
import { Board, sameMove } from './school-board.js';
import { esc, secondTap } from './school-drill.js';
import { lockIcon, pax } from './school-art.js';
import { lastPlan } from './plan.js';
import { STUDIES, FREE_PER_SIDE, partsOf, studiesOf, studyById, studyOfPart, studyOpen } from './opening-study-core.js';
import { glide } from './style.js';

const $ = id => document.getElementById(id), main = $('main');
const phone = () => window.innerWidth <= 760;
const uci = text => text.split(' ');

// ---------------------------------------------------------------- progress: the lines a player knows
const LOCAL = 'cb-opening-study';
let me = { guest: true, pro: false }, done = new Set(), side = 'white';
const localDone = () => { try { const x = JSON.parse(localStorage.getItem(LOCAL) || '[]'); return Array.isArray(x) ? x.filter(studyOfPart) : []; } catch (e) { return []; } };
const keep = () => { try { localStorage.setItem(LOCAL, JSON.stringify([...done])); } catch (e) {} };
async function api(parts) {
  const r = await fetch('/api/opening-study', { credentials: 'same-origin', ...(parts ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ parts }) } : {}) });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('not saved');
  return r.json();
}
// What the browser has and the server doesn't (a visitor who made an account, or a time without internet) is sent the next
// time the page opens.
let missing = false; // the server didn't say what this player knows
async function start() {
  done = new Set(localDone());
  try {
    let j = await api();
    if (!j) return;
    const more = [...done].filter(p => !j.done.includes(p) && studyOpen(studyOfPart(p), j.pro));
    me = { guest: false, pro: j.pro }; done = new Set([...j.done, ...more]);
    if (more.length) { try { j = await api(more); } catch (e) { j = null; } if (!j) return; } // not sent: it stays in the browser for the next time
    done = new Set(j.done);
    try { localStorage.removeItem(LOCAL); } catch (e) {}
  } catch (e) { const p = lastPlan(); if (p) { me = { guest: false, pro: p.pro }; missing = true; } } // no answer: go on with what the browser knows
}
let saving = 0;
function learned(...parts) {
  const fresh = parts.filter(p => !done.has(p)); if (!fresh.length) return;
  fresh.forEach(p => done.add(p)); if (me.guest) { keep(); return; }
  saving++; api(fresh).then(j => { if (!j) keep(); }, keep).finally(() => { saving--; });
}
const known = s => done.has(`${s.id}:all`);
const count = s => partsOf(s).filter(p => done.has(p)).length;

// ---------------------------------------------------------------- the list
const open = s => studyOpen(s, me.pro);
const nextOf = c => studiesOf(c).find(s => open(s) && count(s) && !known(s)) || studiesOf(c).find(s => open(s) && !known(s)) || studiesOf(c)[0];
const after = moves => { const pos = Chess.default(); moves.forEach(u => pos.play(parseUci(u))); return pos; };
const opening = s => uci(s.lines[0].moves).slice(0, s.first); // the moves that give the opening its name
let picked = null;
function list() {
  const all = studiesOf(side), s = picked && picked.side === side ? picked : nextOf(side);
  const row = (x, i) => `<button data-pick="${x.id}" class="${x === s ? 'on' : ''}"><span class="n ${known(x) ? 'ok' : ''}">${known(x) ? '✓' : open(x) ? i + 1 : lockIcon}</span>${esc(x.name)}<span class="muted small">${known(x) ? 'learned' : !open(x) ? 'Pro' : count(x) ? `${count(x)} of ${partsOf(x).length}` : ''}</span></button>`;
  main.innerHTML = `<div class="top"><div><h1>Opening study</h1><p class="muted">Pick an opening and learn to play it.</p></div>
    <div class="sides" role="group" aria-label="Your colour">${[['white', 'With White'], ['black', 'With Black']].map(([c, name]) => `<button data-side="${c}" class="${c === side ? 'on' : ''}" aria-pressed="${c === side}">${name}</button>`).join('')}</div></div>
    <section class="panel next"><div id="peek" aria-hidden="true"></div><div><h2>${esc(s.name)}</h2><p class="first">${esc(written(opening(s), 0))}</p><p>${esc(s.idea)}</p>${phone() ? '' : go(s)}</div>${phone() ? go(s) : ''}</section>
    <section class="panel list"><h3 class="group">Openings that start with 1.e4 e5</h3>${all.slice(0, FREE_PER_SIDE).map(row).join('')}<h3 class="group">Other openings</h3>${all.slice(FREE_PER_SIDE).map((x, i) => row(x, i + FREE_PER_SIDE)).join('')}</section>`;
  if (missing) main.querySelector('.top').insertAdjacentHTML('beforeend', '<p class="muted" role="status">We couldn’t load what you have learned. Nothing is lost: open the page again in a moment.</p>');
  Board($('peek')).set(after(opening(s)), side === 'black');
}
const go = s => `<div class="row">${open(s) ? `<button class="primary" data-go="${s.id}">${known(s) ? 'Study it again' : count(s) ? 'Go on' : 'Study this opening'}</button>` : me.guest ? '<a class="btn primary" href="/login?signup=1&amp;next=/opening-study">Sign up free</a><span class="muted">This opening is part of Pro. New accounts start with Pro for free.</span>' : '<a class="btn primary" href="/pro">See what Pro gives</a><span class="muted">This opening is part of Pro.</span>'}</div>`;

// ---------------------------------------------------------------- one opening
let S, bd, pos, turn = 0; // turn: anything that starts drops whatever was still about to happen on the board
let L = 0, at = 0; // the line and the page of it that is shown
const later = (f, ms) => { const my = turn; setTimeout(() => { if (my === turn) f(); }, ms); };
const status = (text, kind = '') => { $('st').textContent = text; $('st').className = kind; };
const buttons = list => { $('btns').innerHTML = list.filter(Boolean).map(([k, name, first]) => `<button data-a="${k}" class="${first ? 'primary' : ''}">${name}</button>`).join(''); };
const say = (text, small) => { $('say').innerHTML = (text ? `<p>${esc(text)}</p>` : '') + (small ? `<p class="small muted">${esc(small)}</p>` : ''); };
const dots = (n, of) => { $('dots').innerHTML = Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'ok' : ''}"></i>`).join(''); };
const play = u => { pos.play(parseUci(u)); bd.S.last = [u.slice(0, 2), u.slice(2, 4)]; bd.S.sel = bd.S.hint = null; bd.draw(); };
function set(moves) { pos = after(moves); bd.set(pos, S.side === 'black'); bd.arrows([]); const l = moves[moves.length - 1]; if (l) { bd.S.last = [l.slice(0, 2), l.slice(2, 4)]; bd.draw(); } }
function written(moves, from) { // moves as people write them, from the one with this number on
  const p = Chess.default(); let out = '';
  moves.forEach((u, i) => { const san = makeSanAndPlay(p, parseUci(u)); if (i >= from) out += (i % 2 ? (i === from ? `${(i + 1) / 2}…` : '') : `${i / 2 + 1}.`) + san + ' '; });
  return out.trim();
}
function frame() {
  main.innerHTML = `<div class="top"><div class="name"><button class="link" data-back></button><h1>${esc(S.name)}</h1></div></div>
    <div class="play"><div id="board"></div><section class="panel"><div class="who"><div class="face" aria-hidden="true">${pax()}</div><div><b id="title"></b><span id="st" role="status"></span></div></div>
    <div id="dots" class="dots" aria-hidden="true"></div><div id="say" aria-live="polite"></div><div id="btns" class="row"></div></section></div>`;
  bd = Board($('board'), { onMove: moved });
  if (phone()) $('board').scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
}
const title = (text, back) => { $('title').textContent = text; main.querySelector('[data-back]').textContent = back; };

// The opening's own page: the idea, the plan and its lines.
let inside = false;
const todo = () => S.lines.findIndex((l, i) => !done.has(`${S.id}:${i}`)); // the first line that isn't known yet
function overview() {
  turn++; game = null; inside = false; bd.S.live = false; bd.S.wrong = null; set(opening(S)); bd.arrows([]);
  title(known(S) ? 'You know this opening' : 'Professor Pax', '← All openings'); status(`You play ${S.side === 'white' ? 'White' : 'Black'}.`); dots(0, 0);
  const n = todo();
  $('say').innerHTML = `<p>${esc(S.idea)}</p>${S.risky ? `<p class="small muted">${esc(S.risky)}</p>` : ''}<b>Your plan</b><ul class="plan">${S.plan.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    <div class="lines">${[...S.lines.map((l, i) => [i, l.name]), ['all', 'All of it, from memory']].map(([k, name], i) => { const ok = done.has(`${S.id}:${k}`); return `<button data-line="${k}"><span class="n ${ok ? 'ok' : ''}">${ok ? '✓' : i + 1}</span>${esc(name)}</button>`; }).join('')}</div>`;
  buttons([n >= 0 ? ['learn', n ? 'Learn the next line' : 'Start with the main line', 1] : !known(S) && ['memory', 'Play it from memory', 1], known(S) && ['bot', 'Play it against a bot', 1]]);
}

// On a phone the button to go on can be below the screen: it comes into view with the text.
const inView = () => { if (phone()) $('btns').scrollIntoView({ block: 'nearest', behavior: glide() }); };
const toBoard = () => { if (phone() && $('board').getBoundingClientRect().top < 54) $('board').scrollIntoView({ block: 'start', behavior: glide() }); };

// Learning a line: one page for each step, and at the end what to do next in the game.
const line = () => S.lines[L];
function learn(page) {
  turn++; game = null; inside = true; bd.S.live = false; bd.S.wrong = null; at = page; toBoard();
  const l = line(), all = uci(l.moves), n = l.steps.length, from = page ? l.steps[page - 1][0] : l.from, to = l.steps[page][0];
  title(l.name, '← Plan and lines'); dots(page + 1, n); $('say').innerHTML = '';
  set(all.slice(0, from)); status(written(all.slice(0, to), from));
  buttons([page && ['prev', 'Back'], page === n - 1 ? ['try', 'Now you play it', 1] : ['next', 'Next', 1]]);
  const moves = all.slice(from, to), end = () => { say(l.steps[page][1]); if (page === n - 1) ending(l); inView(); };
  if (!page && l.from) say('', 'The first moves are the ones you know.');
  moves.forEach((u, i) => later(() => { play(u); if (i === moves.length - 1) end(); }, (page ? 250 : 700) + i * 650));
}
function ending(l) { bd.arrows(l.arrows); $('say').insertAdjacentHTML('beforeend', `<p><b>What next?</b> ${esc(l.next)}</p>`); }

// Playing: one line with help, or all of them from memory. The other side plays its part of the line. From memory, a line
// with a mistake comes back at the end.
let game = null;
const shuffled = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function practise(memory) {
  inside = true; game = { memory, queue: memory ? shuffled(S.lines.map((l, i) => i)) : [L], right: 0 };
  title(memory ? 'All of it, from memory' : line().name, '← Plan and lines'); begin(memory ? 'The lines come in any order. Look at what the other side plays.' : 'Now you play the line. The other side plays its own moves.');
}
function begin(text) {
  turn++; const g = game; L = g.queue[0]; g.i = 0; g.slips = 0; g.over = false; bd.S.wrong = null;
  set([]); progress(); say(text); step();
}
const progress = () => game.memory ? dots(game.right, S.lines.length) : dots(line().steps.filter(s => s[0] <= game.i).length, line().steps.length);
const mine = () => pos.turn === S.side;
const HELP = [['hint', 'Hint'], ['show', 'Show me']];
function step() { // whoever has to move
  const all = uci(line().moves);
  if (game.i >= all.length) return result();
  if (mine()) { bd.S.live = true; status('Your move.'); buttons(HELP); return; }
  bd.S.live = false; status(''); buttons(HELP);
  later(() => { play(all[game.i++]); step(); }, game.i ? 700 : 500);
}
let told = false; // the text says what was wrong with the last move
function moved(u) {
  if (!game || game.over) return;
  const want = uci(line().moves)[game.i], san = makeSan(pos, parseUci(u));
  if (sameMove(pos, u, want)) {
    play(want); game.i++; progress();
    const s = line().steps.find(x => x[0] === game.i); if (s && !game.memory) say(s[1]); else if (told) say(''); told = false;
    step(); return;
  }
  game.slips++; told = true;
  const also = (line().also[game.i] || []).some(a => sameMove(pos, a, u));
  bd.S.live = false; bd.S.wrong = u.slice(2, 4); bd.draw();
  status(also ? 'Good, but look for another move.' : 'Not that one. Try again.', also ? '' : 'bad');
  say(also ? `${san} is a good move too. This time, find the one you learned.` : `${san} isn’t the move of this line. Which piece still has to come out, and what does your plan need?`);
  later(() => { bd.S.wrong = null; bd.S.live = true; bd.draw(); }, 800);
}
function result() {
  const g = game, l = line(); g.over = true; bd.S.live = false; bd.draw();
  if (g.memory) {
    g.queue.shift(); if (g.slips) g.queue.push(L); else g.right++;
    progress();
    if (g.queue.length) { status(g.slips ? 'This line will come back.' : 'Right, from start to end!', g.slips ? '' : 'good'); say(l.next); bd.arrows(l.arrows); buttons([['more', 'Next line', 1]]); return; }
    learned(...partsOf(S)); status('You know this opening!', 'good'); say('Every line, from memory. Now use it in a real game: the bot goes into this opening, and then you play on.');
    const n = nextOf(S.side); buttons([['bot', 'Play it against a bot', 1], n !== S && open(n) && !known(n) && ['other', 'Next opening']]); return;
  }
  if (g.slips) { status('That is the whole line.', 'good'); say('You needed some help. Play it once more without a mistake, and it is yours.'); ending(l); buttons([['try', 'Play it again', 1], ['learn', 'See it again']]); return; }
  learned(`${S.id}:${L}`); status('You know this line!', 'good'); say(''); ending(l);
  buttons([todo() >= 0 ? ['learn', 'Learn the next line', 1] : ['memory', 'Play it all from memory', 1], ['again', 'Play it again']]);
}
const free = () => game && !game.over && bd.S.live && !bd.S.wrong;
const ACT = {
  next: () => learn(at + 1), prev: () => learn(at - 1), try: () => practise(false), again: () => practise(false), memory: () => practise(true), more: () => begin(''),
  learn() { if (!(game && game.over && game.slips)) L = Math.max(0, todo()); learn(0); },
  hint() { if (!free()) return; game.slips++; bd.S.sel = null; bd.S.hint = uci(line().moves)[game.i].slice(0, 2); bd.draw(); status(`Move the piece on ${bd.S.hint}, the marked square.`); },
  show() { if (!free()) return; game.slips++; moved(uci(line().moves)[game.i]); },
  bot: () => { location.href = '/board?study=' + S.id; },
  other: () => { location.hash = nextOf(S.side).id; },
};

// ---------------------------------------------------------------- moving around: /opening-study is the list, #italian an opening
function route() {
  turn++; game = null; inside = false;
  const s = studyById(location.hash.slice(1));
  if (s) { side = s.side; picked = s; }
  if (s && open(s)) { S = s; frame(); overview(); } else { S = null; list(); window.scrollTo(0, 0); }
}
main.onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.side) { side = d.side; picked = null; if (location.hash) history.replaceState(null, '', '/opening-study'); list(); }
  else if (d.pick) { picked = studyById(d.pick); if (location.hash) history.replaceState(null, '', '/opening-study'); list(); if (phone()) window.scrollTo(0, 0); }
  else if (d.go) location.hash === '#' + d.go ? route() : location.hash = d.go;
  else if (d.line) { if (d.line === 'all') practise(true); else { L = +d.line; learn(0); } }
  else if ('back' in d) { if (inside) overview(); else { picked = null; history.pushState(null, '', '/opening-study'); route(); } }
  else if (d.a && ACT[d.a]) { const again = secondTap(e); if (!(again && (d.a === 'hint' || d.a === 'show'))) ACT[d.a](); } // a double tap on "Next line" must not press Hint
  if (!b.isConnected) { const again = d.side ? `[data-side="${d.side}"]` : d.pick ? `[data-pick="${d.pick}"]` : ''; if (again && main.querySelector(again)) main.querySelector(again).focus({ preventScroll: true }); }
};
window.addEventListener('hashchange', route); window.addEventListener('popstate', () => { if (!location.hash) route(); });
let begun = false;
const openPage = () => { if (begun) return; begun = true; side = known(nextOf('white')) ? 'black' : 'white'; route(); };
setTimeout(openPage, 5000); // the openings are in the page: a slow answer doesn't keep it shut
start().then(() => { if (!begun) openPage(); else if (!S) { if (studyById(location.hash.slice(1))) route(); else list(); } });
// For the tests.
window.__study = { STUDIES, act: ACT, right: () => { if (free()) moved(uci(line().moves)[game.i]); }, get now() { return { id: S && S.id, line: L, live: !!(bd && bd.S.live), want: game && !game.over && bd.S.live ? uci(line().moves)[game.i] : null, over: !!(game && game.over), saving: !!saving, done: [...done] }; } };
