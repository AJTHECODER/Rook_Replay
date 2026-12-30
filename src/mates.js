// Checkmate patterns (/mates): the page shows a pattern and why it is checkmate, then the player finds it in positions
// from real games. After a few patterns there is a mixed round, where nobody says which one to look for.
// The positions are in mates-data.json, written by tools/check-mates.mjs, which checks every one of them.
import { makeSan } from 'chessops/san';
import { parseUci, makeUci } from 'chessops/util';
import { Board, sameMove } from './school-board.js';
import { esc, secondTap, setup } from './school-drill.js';
import { lockIcon, pax } from './school-art.js';
import { lastPlan } from './plan.js';
import { legal, mates } from './mate-search.js';
import { why } from './mate-why.js';
import { MATES, mateById, mateOpen } from './mates-core.js';

const $ = id => document.getElementById(id), main = $('main');
const MIX_FROM = 3, MIX_LENGTH = 8; // patterns to learn before the mixed round opens, and how long it is
const Side = pos => pos.turn === 'white' ? 'White' : 'Black';

// ---------------------------------------------------------------- progress: the patterns a player has finished
const LOCAL = 'cb-mates';
let guest = true, pro = false, done = new Set(), saving = null;
const localDone = () => { try { const x = JSON.parse(localStorage.getItem(LOCAL) || '[]'); return Array.isArray(x) ? x.filter(mateById) : []; } catch (e) { return []; } };
const keep = () => { try { localStorage.setItem(LOCAL, JSON.stringify([...done])); } catch (e) {} };
async function api(ids) {
  const r = await fetch('/api/mates', { credentials: 'same-origin', ...(ids ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }) } : {}) });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('not saved');
  return r.json();
}
// What this browser knows and the server doesn't (a visitor who made an account, or a time without internet) is sent
// the next time the page opens.
async function start() {
  done = new Set(localDone());
  try {
    let j = await api(); if (!j) return;
    const more = [...done].filter(id => !j.done.includes(id) && mateOpen(mateById(id), j.pro)); if (more.length) j = await api(more) || j;
    guest = false; pro = j.pro; done = new Set(j.done);
    try { localStorage.removeItem(LOCAL); } catch (e) {}
  } catch (e) { const p = lastPlan(); if (p) { guest = false; pro = p.pro; } } // no answer: go on with what the browser knows
}
function finished(m) {
  if (done.has(m.id)) return;
  done.add(m.id); if (guest) { keep(); return; }
  saving = api([m.id]).then(j => { if (!j) keep(); }, keep).finally(() => { saving = null; });
}

// ---------------------------------------------------------------- the list
const open = m => mateOpen(m, pro);
const next = () => MATES.find(m => open(m) && !done.has(m.id));
const known = () => MATES.filter(m => open(m) && done.has(m.id));
function mated(m) { const pos = setup(m.show[0]); pos.play(parseUci(m.show[1])); return pos; }
let picked = null;
function list() {
  const m = picked || next() || MATES[0], phone = window.innerWidth <= 760, n = known().length;
  const go = `<div class="row">${open(m) ? `<button class="primary" data-go="${m.id}">${done.has(m.id) ? 'See it again' : 'Learn this one'}</button>` : guest ? '<a class="btn primary" href="/login?signup=1&amp;next=/mates">Sign up free</a><span class="muted">This pattern is part of Pro. New accounts start with Pro for free.</span>' : '<a class="btn primary" href="/pro">See what Pro gives</a><span class="muted">This pattern is part of Pro.</span>'}</div>`;
  main.innerHTML = `<div class="top"><div><h1>Checkmate patterns</h1><p class="muted">Learn a pattern, then find it yourself.</p></div>
    ${n >= MIX_FROM ? '<button data-go="mix">Mix them up</button>' : ''}</div>
    <section class="panel next"><div id="peek" aria-hidden="true"></div><div><h2>${esc(m.name)}</h2><p>${esc(m.idea)}</p>${phone ? '' : go}</div>${phone ? go : ''}</section>
    <section class="panel list">${MATES.map((x, i) => `<button data-pick="${x.id}" class="${x === m ? 'on' : ''}"><span class="n ${done.has(x.id) ? 'ok' : ''}">${done.has(x.id) ? '✓' : open(x) ? i + 1 : lockIcon}</span>${esc(x.name)}${done.has(x.id) ? '<span class="muted small">done</span>' : open(x) ? '' : '<span class="muted small">Pro</span>'}</button>`).join('')}</section>`;
  const b = Board($('peek')); b.set(mated(m), false); b.S.last = [m.show[1].slice(0, 2), m.show[1].slice(2, 4)]; b.draw();
}

// ---------------------------------------------------------------- the board
// turn: anything that starts drops whatever was still about to happen on the board.
let M = null, bd, pos, turn = 0, T = null;
const later = (f, ms) => { const my = turn; setTimeout(() => { if (my === turn) f(); }, ms); };
const status = (text, kind = '') => { $('st').textContent = text; $('st').className = kind; };
const say = (...texts) => { $('say').innerHTML = texts.filter(Boolean).map((t, i) => `<p${i ? ' class="small muted"' : ''}>${esc(t)}</p>`).join(''); };
const buttons = list => { $('btns').innerHTML = list.filter(Boolean).map(([k, name, first]) => `<button data-a="${k}" class="${first ? 'primary' : ''}">${name}</button>`).join(''); };
const dots = (n, of) => { $('dots').innerHTML = Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'ok' : ''}"></i>`).join(''); };
const play = u => { pos.play(parseUci(u)); bd.S.last = [u.slice(0, 2), u.slice(2, 4)]; bd.S.sel = bd.S.hint = null; bd.draw(); };
function put(fen) { marks(null); pos = setup(fen); bd.set(pos, pos.turn === 'black'); }
// On a finished mate: a cross on every square that is guarded, a frame around the king's own pieces.
function marks(w) {
  const old = $('board').querySelector('.why'); if (old) old.remove(); if (!w) return;
  const at = s => { const f = s.charCodeAt(0) - 97, r = +s[1]; return bd.S.flip ? [7.5 - f, r - .5] : [f + .5, 8.5 - r]; };
  const cross = s => { const [x, y] = at(s), d = .2; return `<path d="M${x - d} ${y - d}L${x + d} ${y + d}M${x + d} ${y - d}L${x - d} ${y + d}"/>`; };
  const frame = s => { const [x, y] = at(s); return `<rect x="${x - .44}" y="${y - .44}" width=".88" height=".88" rx=".12"/>`; };
  $('board').insertAdjacentHTML('beforeend', `<svg class="why" viewBox="0 0 8 8" aria-hidden="true"><g class="own">${w.own.map(frame).join('')}</g><g class="held">${w.held.map(cross).join('')}</g></svg>`);
}
function frame(title) {
  main.innerHTML = `<div class="top"><div class="one"><button class="link" data-back>← All patterns</button><h1>${esc(title)}</h1></div></div>
    <div class="play"><div id="board"></div><section class="panel"><div class="who"><div class="face" aria-hidden="true">${pax()}</div><div><b>Professor Pax</b><span id="st" role="status"></span></div></div>
    <div id="dots" class="dots" aria-hidden="true"></div><div id="say" aria-live="polite"></div><div id="btns" class="row"></div></section></div>`;
  bd = Board($('board'), { onMove: moved });
  if (window.innerWidth <= 760) $('board').scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- looking at a pattern
function look() {
  turn++; T = null; bd.S.live = false; dots(0, M.find.length);
  put(M.show[0]); status('This is how it looks.'); say(M.idea); buttons([['mate', 'Show me the checkmate', 1]]);
}
function showMate() {
  turn++; put(M.show[0]); buttons([]);
  later(() => { play(M.show[1]); explain(); buttons([['look', 'Again'], ['find', 'Now you try', 1]]); }, 350);
}
const KEY = '✕ = a square your pieces guard. Frame = the king’s own piece is in the way.';
function explain() { const w = why(pos); marks(w); status('Checkmate!', 'good'); say(w.text, KEY); }

// ---------------------------------------------------------------- finding it
// T: a round. list: [fen, moves, pattern]; i: which one; step: how many moves of it are played; clean: without help.
function round(list, mix) { T = { list, mix, i: 0, right: 0 }; exercise(); }
function exercise() {
  turn++; const [fen] = T.list[T.i]; T.step = 0; T.clean = true; T.over = false;
  put(fen); dots(T.i, T.list.length); ask();
}
const line = () => T.list[T.i][1].split(' ');
const left = () => (line().length - T.step + 1) / 2; // moves of the player until mate
const HELP = [['hint', 'Hint'], ['show', 'Show me']];
function ask() {
  bd.S.live = true; buttons(HELP);
  status(`You are ${Side(pos)}. Checkmate in ${left()}.`);
  if (!T.step) say(T.mix ? 'Which pattern is hiding here?' : M.spot, left() === 2 ? 'Two moves this time: first a move that sets it up, then the checkmate.' : '');
}
function moved(u) {
  if (!T || T.over || !bd.S.live) return;
  const m = parseUci(u), after = pos.clone(), san = makeSan(pos, m), want = line()[T.step]; after.play(m);
  if (after.isCheckmate()) { play(u); solved(); return; }
  if (sameMove(pos, u, want)) {
    bd.S.live = false; play(u); T.step++; buttons([]); status('Yes!', 'good'); say(`${san} is right. Now watch the answer.`);
    later(() => {
      const reply = makeSan(pos, parseUci(line()[T.step])), only = legal(pos).length === 1;
      play(line()[T.step++]); ask(); say(`${Side(after)} plays ${reply}${only ? ', the only move' : ''}. Now finish it.`);
    }, 800);
    return;
  }
  T.clean = false; bd.S.live = false; bd.S.wrong = u.slice(2, 4); bd.draw(); buttons(HELP); status('Not that one. Try again.', 'bad'); say(answerTo(after, san));
  later(() => { bd.S.wrong = null; bd.S.live = true; bd.draw(); }, 800);
}
// Why a move doesn't work: what the other side does about it.
function answerTo(after, san) {
  const who = Side(after);
  if (after.isStalemate()) return `After ${san}, ${who} has no legal move but isn’t in check. That is stalemate: a draw!`;
  if (after.isInsufficientMaterial()) return `After ${san} there aren’t enough pieces left for checkmate.`;
  if (left() === 1 && !after.isCheck()) return `${san} doesn’t give check, so it can’t be checkmate.`;
  // An answer that spoils it. One is always there, because check-mates.mjs makes sure that only one move is right.
  const out = legal(after).find(r => { if (left() === 1) return true; const p = after.clone(); p.play(r); return !mates(p).length; });
  const reply = makeSan(after, out);
  if (left() === 2) return `After ${san}, ${who} can play ${reply}, and there is no checkmate on the next move.`;
  const king = after.board.kingOf(after.turn) === out.from, takes = after.board.occupied.has(out.to) || reply.includes('x');
  return `${san} is check, but not checkmate: ${king ? takes ? `the king can take on ${makeUci(out).slice(2, 4)}` : `the king can go to ${makeUci(out).slice(2, 4)}` : takes ? `${who} can take with ${reply}` : `${who} can block with ${reply}`}.`;
}
function solved() {
  T.over = true; bd.S.live = false; bd.draw(); if (T.clean) T.right++;
  const last = T.i === T.list.length - 1, name = T.list[T.i][2];
  dots(T.i + 1, T.list.length); explain();
  if (T.mix) status(`Checkmate! ${mateById(name).name}.`, 'good');
  else if (last) finished(M);
  buttons([['go', last ? 'Finish' : 'Next', 1]]);
}
function end() {
  const n = T.list.length;
  if (T.mix) {
    status('The round is over.', 'good'); say(`You found ${T.right} of ${n} without help.`, T.right === n ? 'Perfect. These patterns are yours now.' : 'Another round has the same patterns in a new order.');
    buttons([['mix', 'Another round', 1], ['list', 'All patterns']]); return;
  }
  const m = next(), k = known().length;
  status('You know this pattern now!', 'good');
  say(`You found ${T.right} of ${n} without help.`, k === MIX_FROM ? 'You know three patterns, so the mixed round is open: find the checkmate without knowing which one it is.' : '');
  buttons([m && ['other', 'Next pattern', 1], k >= MIX_FROM && ['mixed', 'Mix them up', !m], ['again', 'Play these again']]);
}
// The mixed round uses positions the player hasn't seen while learning.
function mixed() {
  const all = known().flatMap(m => m.mix.map(x => [...x, m.id]));
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  round(all.slice(0, MIX_LENGTH), true);
}

const free = () => T && !T.over && bd.S.live;
const ACT = {
  look, mate: showMate, find: () => round(M.find.map(x => [...x, M.id])), again: () => ACT.find(), mix: mixed, go: () => { if (++T.i < T.list.length) exercise(); else { T.i--; end(); } },
  hint() { if (!free()) return; T.clean = false; bd.S.sel = null; bd.S.hint = line()[T.step].slice(0, 2); bd.draw(); say(T.mix ? mateById(T.list[T.i][2]).spot : M.spot); status('Move the piece on the marked square.'); },
  show() { if (free()) { T.clean = false; moved(line()[T.step]); } },
  other: () => { location.hash = next().id; }, mixed: () => { location.hash = 'mix'; }, list: () => back(),
};

// ---------------------------------------------------------------- moving around: /mates is the list, /mates#opera a pattern
function back() { picked = null; history.pushState(null, '', '/mates'); route(); }
function route() {
  turn++; T = null; const id = location.hash.slice(1);
  M = mateById(id) || null;
  if (M) picked = M;
  if (M && open(M)) { frame(M.name); look(); } else if (id === 'mix' && known().length >= MIX_FROM) { frame('Mixed round'); mixed(); } else { list(); window.scrollTo(0, 0); }
}
main.onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  // The list is drawn anew: with the keyboard, stay on the button that was pressed.
  if (!e.detail && (d.pick || d.side)) setTimeout(() => { const same = main.querySelector(d.pick ? `[data-pick="${d.pick}"]` : `[data-side="${d.side}"]`); if (same) same.focus(); });
  if (d.pick) { picked = mateById(d.pick); if (location.hash) history.replaceState(null, '', '/mates'); list(); if (window.innerWidth <= 760) window.scrollTo(0, 0); }
  else if (d.go) location.hash === '#' + d.go ? route() : location.hash = d.go;
  else if ('back' in d) back();
  else if (d.a && ACT[d.a]) { const again = secondTap(e); if (!(again && (d.a === 'hint' || d.a === 'show'))) ACT[d.a](); } // a double tap on "Next" must not cost the player a hint
};
window.addEventListener('hashchange', route); window.addEventListener('popstate', () => { if (!location.hash) route(); });
let begun = false;
const openPage = () => { if (begun) return; begun = true; route(); };
setTimeout(openPage, 5000); // the patterns are in the page: a slow answer doesn't keep it shut
start().then(() => { if (!begun) openPage(); else if (main.querySelector('[data-pick]')) { if (location.hash.length > 1) route(); else list(); } });
// For the tests.
window.__mates = { MATES, act: ACT, get now() { return { id: M && M.id, i: T ? T.i : -1, want: free() ? line()[T.step] : null, over: !!(T && T.over), saving: !!saving, done: [...done] }; } };
