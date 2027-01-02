// CheckBlitz vision trainer: three 60-second drills on positions from real games (the puzzle positions,
// before the puzzle's first move). A wrong answer costs 5 seconds.
//  - hanging: tap every opponent piece you could win (attacked and not defended enough)
//  - checks:  tap every one of your pieces that can give check right now
//  - safe:    is the highlighted piece of yours safe, or can it be taken?
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSquare, opposite } from 'chessops/util';
import { glide, pieceImg, readSettings, applyBoardTheme } from './style.js';
import { attacks } from 'chessops/attacks';
import { pieceValue } from './sacrifice.js';
import { boardKeys, squareName } from './board-keys.js';
import { saveOrWait, sendWaitingHere } from './waiting.js';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DRILLS = {
  hanging: { icon: '🎯', name: 'Free pieces', desc: 'Tap every enemy piece you can win', q: 'Tap every enemy piece you can win, then press Done.' },
  checks: { icon: '⚡', name: 'Find the checks', desc: 'Tap every piece that can give check', q: 'Tap every one of your pieces that can give check, then press Done.' },
  safe: { icon: '🛡', name: 'Safe or not?', desc: 'Is the highlighted piece in danger?', q: 'Is the highlighted piece safe, or can your opponent win it?' },
};
const BEST_KEY = 'cb-vision-best';
let best = {}; try { best = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {}; } catch (e) {}
const wanted = new URLSearchParams(location.search).get('drill'); // a link can pick the drill: /vision?drill=safe
let drill = Object.hasOwn(DRILLS, wanted) ? wanted : 'hanging', R = null; // round: { pos, me, answer:Set, picked:Set, ask, done }
let run = null; // { score, ends, timer, streak }
let loggedIn = false, unsure = false; // unsure: the server gave no answer, so this may be a player all the same
const ROLE = { pawn: 'pawn', knight: 'knight', bishop: 'bishop', rook: 'rook', queen: 'queen', king: 'king' };

// ---------------------------------------------------------------- positions
const bands = [600, 800, 1000, 1200, 1400, 1600];
const files = new Map();
function band(b) {
  if (!files.has(b)) files.set(b, fetch(`/data/puzzles/r${String(b).padStart(4, '0')}.json`).then(r => r.json()).catch(() => { files.delete(b); return []; })); // not loaded: try again next time
  return files.get(b);
}
async function randomPos() {
  const list = await band(bands[Math.floor(Math.random() * bands.length)]);
  const p = list[Math.floor(Math.random() * list.length)]; if (!p) return null;
  return Chess.fromSetup(parseFen(p[1]).unwrap()).unwrap(); // side to move = "you" (the puzzle's first move hasn't happened)
}
// The material the side to move wins by capturing on this square, when both sides capture as well as they can and only
// with legal moves, so a pinned piece doesn't count as a defender. Either side may stop.
function wins(pos, sq) {
  let best = 0;
  for (const from of pos.board[pos.turn]) {
    const p = pos.board.get(from), m = { from, to: sq };
    if (!attacks(p, from, pos.board.occupied).has(sq)) continue;
    if (p.role === 'pawn' && (sq >> 3 === 7 || sq >> 3 === 0)) m.promotion = 'queen';
    if (!pos.isLegal(m)) continue;
    const after = pos.clone(), won = pieceValue(pos.board.get(sq).role) + (m.promotion ? 8 : 0); after.play(m);
    best = Math.max(best, won - wins(after, sq));
  }
  return best;
}
// The enemy pieces that the side to move can win.
function winnable(pos) {
  const set = new Set();
  for (const sq of pos.board[opposite(pos.turn)]) if (pos.board.get(sq).role !== 'king' && wins(pos, sq) > 0) set.add(sq);
  return set;
}
function checkers(pos) {
  const set = new Set();
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const a = pos.clone(), p = pos.board.get(from), m = { from, to };
    if (p.role === 'pawn' && (to >> 3 === 7 || to >> 3 === 0)) m.promotion = 'queen';
    a.play(m); if (a.isCheck()) { set.add(from); break; }
  }
  return set;
}
async function newRound() {
  for (let tries = 0; tries < 40; tries++) {
    const pos = await randomPos(); if (!pos) return null; if (pos.isCheck()) continue;
    const me = pos.turn;
    if (drill === 'hanging') {
      const a = winnable(pos);
      if (a.size === 0 && Math.random() < 0.75) continue; // mostly positions with something to win
      return { pos, me, answer: a, picked: new Set() };
    }
    if (drill === 'checks') {
      const a = checkers(pos);
      if (a.size === 0 && Math.random() < 0.8) continue;
      return { pos, me, answer: a, picked: new Set() };
    }
    // safe: pick one of my non-king, non-pawn pieces; about half the time a piece that's in danger
    const theirs = pos.clone(), mine = []; theirs.turn = opposite(me); theirs.epSquare = undefined; // if it were their move
    for (const sq of pos.board[me]) { const p = pos.board.get(sq); if (p.role !== 'king' && p.role !== 'pawn') mine.push(sq); }
    if (!mine.length) continue;
    const danger = winnable(theirs), bad = mine.filter(s => danger.has(s)), good = mine.filter(s => !danger.has(s));
    const pickBad = bad.length && (Math.random() < 0.5 || !good.length);
    const pool = pickBad ? bad : good; if (!pool.length) continue;
    const ask = pool[Math.floor(Math.random() * pool.length)];
    return { pos, me, ask, answer: new Set(pickBad ? [ask] : []), picked: new Set() };
  }
  return null;
}

// ---------------------------------------------------------------- board
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
function render(reveal) {
  const frag = document.createDocumentFragment();
  const pos = R ? R.pos : Chess.default(), flip = R && R.me === 'black';
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flip ? vr : 7 - vr, file = flip ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div'); d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark'); d.dataset.sq = sq;
    const p = pos.board.get(sq);
    if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p.color, p.role)}")`; d.appendChild(pc); }
    if (R) {
      if (R.ask === sq) d.classList.add('ask');
      if (reveal) { if (R.answer.has(sq) && R.picked.has(sq)) d.classList.add('right'); else if (R.picked.has(sq)) d.classList.add('wrong'); else if (R.answer.has(sq)) d.classList.add('missed'); }
      else if (R.picked.has(sq)) d.classList.add('pick');
    }
    if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
    if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = 'abcdefgh'[file]; d.appendChild(s); }
    frag.appendChild(d);
  }
  keys.draw(frag, flip, sq => {
    const on = R && R.picked.has(sq), right = R && R.answer.has(sq);
    return squareName(sq, pos.board.get(sq)) + (R && R.ask === sq ? ' · the marked piece' : '') + (reveal ? right ? on ? ' · right' : ' · missed' : on ? ' · wrong' : '' : on ? ' · picked' : '');
  });
}
function setStatus(kind, text) { $('status').className = 'status' + (kind ? ' ' + kind : ''); $('status-text').textContent = text; }
function answersUi() {
  const a = $('answers');
  if (!run || !R) { a.hidden = true; return; }
  a.hidden = false;
  a.innerHTML = drill === 'safe' ? '<button id="a-safe">🛡 Safe</button><button id="a-danger">⚠ In danger</button>'
    : `<button class="primary" id="a-done">✓ Done${R.picked.size ? ` (${R.picked.size})` : ''}</button><button id="a-none">Nothing here</button>`;
  if (drill === 'safe') { $('a-safe').onclick = () => submit(false); $('a-danger').onclick = () => submit(true); }
  else { $('a-done').onclick = () => submit(); $('a-none').onclick = () => { R.picked.clear(); submit(); }; }
}
const sameSet = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
function submit(danger) {
  if (!run || !R || R.done) return;
  R.done = true;
  let ok;
  if (drill === 'safe') { ok = danger === R.answer.has(R.ask); if (danger) R.picked.add(R.ask); }
  else ok = sameSet(R.answer, R.picked);
  render(true);
  const names = [...R.answer].map(sq => `${ROLE[R.pos.board.get(sq).role]} on ${makeSquare(sq)}`);
  if (ok) {
    run.score++; run.streak++;
    setStatus('good', run.streak >= 3 ? `✓ Right! ${run.streak} in a row 🔥` : '✓ Right!');
  } else {
    run.streak = 0; run.ends -= 5000;
    setStatus('bad', '✕ ' + (drill === 'safe' ? (R.answer.has(R.ask) ? 'That piece can be won.' : 'That piece was safe.')
      : names.length ? `The answer: ${names.join(', ')}.` : 'There was nothing here.') + ' (−5 seconds)');
  }
  hud();
  setTimeout(next, ok ? 450 : 1600);
}
async function next() {
  if (!run) return;
  if (Date.now() >= run.ends) return finish();
  R = await newRound();
  if (!run) return;
  if (!R) { setStatus('bad', 'Could not load positions. Check your connection.'); return finish(); }
  $('question').textContent = (R.me === 'white' ? 'You are White. ' : 'You are Black. ') + DRILLS[drill].q;
  render(); answersUi();
}
function hud() {
  if (!run) return;
  const left = Math.max(0, run.ends - Date.now()), s = Math.ceil(left / 1000);
  $('h-score').textContent = run.score;
  $('h-clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('h-streak').textContent = run.streak >= 2 ? `🔥 ${run.streak}` : '';
  if (left <= 0 && R && !R.done) finish();
}
function finish() {
  if (!run) return;
  clearInterval(run.timer);
  const score = run.score; run = null; R = null;
  const prev = best[drill] || 0;
  if (score > prev) { best[drill] = score; try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) {} }
  if (loggedIn || unsure || !navigator.onLine) saveOrWait('/api/vision/best', { drill, score });
  $('end').hidden = false; $('e-score').textContent = score;
  setTimeout(() => $('end').scrollIntoView({ block: 'nearest', behavior: glide() }), 50); // on a phone it is below the board
  $('e-note').textContent = score > prev ? (prev ? `New best! (was ${prev})` : 'Your first score!') : `Your best: ${prev}`;
  $('hud').parentElement.classList.remove('drilling'); $('hud').hidden = true; $('answers').hidden = true; $('b-start').disabled = false; $('b-start').textContent = '▶ Play again';
  $('question').textContent = 'Time’s up!';
  setStatus('', 'Press Play again, or pick another drill.');
  renderDrills(); render();
}
function start() {
  $('end').hidden = true; $('hud').hidden = false; $('hud').parentElement.classList.add('drilling'); $('b-start').disabled = true;
  run = { score: 0, ends: Date.now() + 60000, streak: 0, timer: setInterval(hud, 200) };
  setStatus('', 'Go! A wrong answer costs 5 seconds.');
  // On a phone the Start button is far below the board: bring the clock and the question on the screen first.
  if (window.innerWidth < 860 || innerHeight < 500) $('hud').scrollIntoView({ block: 'start' });
  hud(); next();
}
function renderDrills() {
  $('drills').innerHTML = Object.entries(DRILLS).map(([k, d]) => `<button class="drill${k === drill ? ' on' : ''}" data-d="${k}"><span class="ic">${d.icon}</span><span><b>${d.name}</b><span>${d.desc}</span></span><span class="best">${best[k] ? 'Best ' + best[k] : ''}</span></button>`).join('');
  for (const b of $('drills').querySelectorAll('.drill')) b.onclick = () => { if (run) return; drill = b.dataset.d; renderDrills(); $('question').textContent = DRILLS[drill].q; };
}
// A square was tapped or chosen with the keyboard.
function choose(sq) {
  if (!run || !R || R.done || drill === 'safe') return;
  const p = R.pos.board.get(sq);
  if (!p) return;
  const want = drill === 'hanging' ? opposite(R.me) : R.me;
  if (p.color !== want) { setStatus('', drill === 'hanging' ? 'Tap your opponent’s pieces (the ones you could win).' : 'Tap your own pieces (the ones that can give check).'); return; }
  if (R.picked.has(sq)) R.picked.delete(sq); else R.picked.add(sq);
  render(); answersUi();
}
function boot() {
  applyBoardTheme(readSettings().theme);
  keys = boardKeys($('board'), choose, 'Enter picks a piece, and again lets it go.');
  renderDrills(); render();
  $('b-start').onclick = start;
  $('board').addEventListener('pointerdown', e => {
    const el = e.target.closest('.sq'); if (el) choose(+el.dataset.sq);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && run && R && !R.done && drill !== 'safe') submit(); });
  Promise.resolve(sendWaitingHere()).catch(() => {}).then(() => fetch('/api/vision/best', { credentials: 'same-origin' })).then(r => { unsure = !r.ok && r.status !== 401; return r.ok ? r.json() : null; }, e => { unsure = true; throw e; }).then(j => {
    if (!j) return; loggedIn = true;
    for (const [k, v] of Object.entries(j.best || {})) best[k] = Math.max(best[k] || 0, v);
    renderDrills();
  }).catch(() => {});
  window.__vision = { get R() { return R; }, get run() { return run; }, submit, winnable, checkers, at: fen => Chess.fromSetup(parseFen(fen).unwrap()).unwrap(), setDrill: d => { drill = d; renderDrills(); } };
}
document.addEventListener('DOMContentLoaded', boot);
