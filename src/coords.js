// CheckBlitz coordinates trainer: find (or name) squares against the clock.
import { pieceImg, readSettings, applyBoardTheme, volume } from './style.js';
import { audioContext } from './sound.js';
import { boardKeys } from './board-keys.js';

const $ = id => document.getElementById(id);
const KEY = 'rook-replay-coords';
const ROUND = 30000;
const FILES = 'abcdefgh';
const START = { 0: 'R', 1: 'N', 2: 'B', 3: 'Q', 4: 'K', 5: 'B', 6: 'N', 7: 'R' };
const ROLE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
applyBoardTheme(readSettings().theme);
let best = {};
try { best = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
let R = null; // round: { mode, white, target, score, miss, end, timer, flash }
let flipped = false;
const name = sq => FILES[sq & 7] + ((sq >> 3) + 1);
function beep(f, d, g = 0.08) {
  if (readSettings().sound === false || !volume()) return;
  try {
    const actx = audioContext();
    const t = actx.currentTime, o = actx.createOscillator(), gn = actx.createGain();
    o.frequency.value = f; gn.gain.setValueAtTime(Math.max(0.0001, g * volume()), t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
let keys = null; // the board for the keyboard and screen readers (board-keys.js)
// Where a square is, as the player sees the board. During a round its name would be the answer.
const place = sq => `column ${(flipped ? 7 - (sq & 7) : sq & 7) + 1} from the left, row ${(flipped ? 7 - (sq >> 3) : sq >> 3) + 1} from the bottom`;
function render() {
  const frag = document.createDocumentFragment();
  const showPieces = $('pieces-on').value === 'on', labels = $('labels').value === 'on';
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const rank = flipped ? vr : 7 - vr, file = flipped ? 7 - vf : vf, sq = rank * 8 + file;
    const d = document.createElement('div');
    d.className = 'sq ' + ((rank + file) % 2 ? 'light' : 'dark');
    d.dataset.sq = name(sq);
    if (R && R.flash && R.flash.sq === sq) d.classList.add(R.flash.ok ? 'ok' : 'bad');
    if (R && R.mode === 'name' && R.target === sq && Date.now() < R.end) d.classList.add('ask');
    if (showPieces) {
      let p = null;
      if (rank === 0) p = ['white', ROLE[START[file]]]; else if (rank === 1) p = ['white', 'pawn'];
      else if (rank === 7) p = ['black', ROLE[START[file]]]; else if (rank === 6) p = ['black', 'pawn'];
      if (p) { const pc = document.createElement('div'); pc.className = 'pc'; pc.style.backgroundImage = `url("${pieceImg(p[0], p[1])}")`; d.appendChild(pc); }
    }
    if (labels) {
      if (vf === 0) { const s = document.createElement('span'); s.className = 'coord r'; s.textContent = rank + 1; d.appendChild(s); }
      if (vr === 7) { const s = document.createElement('span'); s.className = 'coord f'; s.textContent = FILES[file]; d.appendChild(s); }
    }
    frag.appendChild(d);
  }
  keys.draw(frag, flipped, sq => R && Date.now() < R.end ? place(sq) : name(sq));
}
function renderBest() {
  const rows = [['find-white', 'Find · as White'], ['find-black', 'Find · as Black'], ['name-white', 'Name · as White'], ['name-black', 'Name · as Black']];
  $('best').innerHTML = rows.map(([k, l]) => `<tr><td>${l}</td><td><b>${best[k] || '—'}</b></td></tr>`).join('');
}
function nextTarget() {
  let t; do t = Math.floor(Math.random() * 64); while (R && t === R.target);
  R.target = t;
  if (R.mode === 'find') $('target').textContent = name(t);
  else {
    $('target').textContent = 'Which square?'; keys.say(`Which square is ${place(t)}?`);
    const opts = new Set([t]);
    while (opts.size < 4) opts.add(Math.floor(Math.random() * 64));
    $('choices').innerHTML = [...opts].sort(() => Math.random() - 0.5).map(s => `<button data-sq="${s}">${name(s)}</button>`).join('');
    for (const b of $('choices').querySelectorAll('button')) b.onclick = () => answer(+b.dataset.sq);
  }
  render();
}
function answer(sq) {
  if (!R || Date.now() >= R.end) return;
  const ok = sq === R.target;
  if (ok) { R.score++; beep(880, 0.05); } else { R.miss++; beep(160, 0.15, 0.06); }
  R.flash = { sq: R.mode === 'find' ? sq : R.target, ok };
  $('score').textContent = R.score; $('miss').textContent = R.miss;
  if (ok || R.mode === 'name') nextTarget(); else render();
  clearTimeout(R.flashT); R.flashT = setTimeout(() => { if (R) { R.flash = null; render(); } }, 300);
}
function start() {
  const side = $('side').value, white = side === 'random' ? Math.random() < 0.5 : side === 'white';
  flipped = !white;
  R = { mode: $('mode').value, white, target: -1, score: 0, miss: 0, end: Date.now() + ROUND, flash: null };
  $('choices').hidden = R.mode !== 'name';
  $('score').textContent = 0; $('miss').textContent = 0;
  $('start').disabled = true;
  nextTarget();
  // On a phone the Start button is far below the board, and in a low window the board is below the page's title: bring
  // the question and the board on the screen first.
  const on = $('round').getBoundingClientRect();
  if (window.innerWidth < 860 || on.top < 50 || on.bottom > window.innerHeight) $('round').scrollIntoView({ block: 'start' });
  clearInterval(R.timer);
  R.timer = setInterval(() => {
    const left = Math.max(0, R.end - Date.now());
    $('time').textContent = Math.ceil(left / 1000);
    $('timebar').style.width = (100 * left / ROUND) + '%';
    if (!left) finish();
  }, 100);
}
function finish() {
  clearInterval(R.timer);
  const k = `${R.mode}-${R.white ? 'white' : 'black'}`, rec = R.score > (best[k] || 0);
  if (rec) { best[k] = R.score; try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) {} }
  $('target').textContent = `${R.score} ${R.score === 1 ? 'square' : 'squares'}${rec ? ' — new best! 🎉' : ''}`;
  $('choices').hidden = true; $('start').disabled = false; $('start').textContent = 'Play again (30 seconds)';
  beep(rec ? 1046 : 523, 0.3, 0.1);
  R.target = -1; render(); renderBest();
}
function choose(sq) { if (R && R.mode === 'find' && Date.now() < R.end) answer(sq); }
function boot() {
  keys = boardKeys($('board'), choose, 'Enter chooses a square.');
  render(); renderBest();
  $('start').onclick = start;
  for (const id of ['pieces-on', 'labels']) $(id).onchange = render;
  $('side').onchange = () => { if (!R || Date.now() >= R.end) { flipped = $('side').value === 'black'; render(); } };
  $('board').addEventListener('pointerdown', e => {
    if (!R || R.mode !== 'find' || Date.now() >= R.end) return;
    const el = e.target.closest('.sq'); if (!el) return;
    e.preventDefault();
    const s = el.dataset.sq; answer(FILES.indexOf(s[0]) + 8 * (+s.slice(1) - 1));
  });
  window.__coords = { get R() { return R; }, answer, finish, start };
}
document.addEventListener('DOMContentLoaded', boot);
