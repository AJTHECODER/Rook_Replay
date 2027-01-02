// CheckBlitz over-the-board chess clock: two big halves, tap your side when you've moved.
import { volume, readSettings, SETTINGS_KEY } from './style.js';
import { audioContext } from './sound.js';

const $ = id => document.getElementById(id);
const KEY = 'rook-replay-otb-clock';
const PRESETS = [[1, 0], [3, 0], [3, 2], [5, 0], [5, 3], [10, 0], [10, 5], [15, 10], [30, 0]];
let cfg = { min: 5, inc: 0, minB: null };
try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
// side 1 = White (bottom), side 0 = Black (top)
let C = null;
function reset() {
  const a = Math.round(cfg.min * 60000), b = Math.round((cfg.minB || cfg.min) * 60000);
  C = { left: [b, a], running: null, last: 0, moves: [0, 0], paused: false, flag: null };
  render();
}
function beep(f, d, g = 0.15) {
  if (readSettings().sound === false) return;
  const v = volume(); if (!v) return;
  try {
    const actx = audioContext();
    const t = actx.currentTime, o = actx.createOscillator(), gn = actx.createGain();
    o.frequency.value = f; gn.gain.setValueAtTime(Math.max(0.0001, g * v), t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
const GAME = 'cb-otb-clock-game';
function keepGame() {
  if (C.running !== null && !C.paused && C.flag === null) tick();
  try { if (C.running === null || C.flag !== null) sessionStorage.removeItem(GAME); else sessionStorage.setItem(GAME, JSON.stringify(C)); } catch (e) {}
}
function lastGame() {
  let g = null; try { g = JSON.parse(sessionStorage.getItem(GAME)); } catch (e) {}
  if (g && Array.isArray(g.left) && [0, 1].includes(g.running)) { C = { ...g, last: 0, paused: true }; render(); }
}
let wake = null;
async function keepAwake(on) {
  try {
    if (on && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
    if (!on && wake) { await wake.release(); wake = null; }
  } catch (e) {}
}
function tick() {
  if (C.running === null || C.paused || C.flag !== null) return;
  const now = performance.now();
  C.left[C.running] -= now - C.last; C.last = now;
  if (C.left[C.running] <= 0) { C.left[C.running] = 0; C.flag = C.running; beep(440, 0.6); setTimeout(() => beep(330, 0.8), 250); keepAwake(false); }
  render();
}
function tap(side) {
  if (C.flag !== null) return;
  if (C.paused) { resume(); return; }
  if (C.running === null) {
    // First tap: the tapper has just moved (normally White), so the other clock starts.
    C.moves[side]++; C.running = 1 - side; C.last = performance.now(); keepAwake(true); beep(660, 0.05, 0.08); render(); return;
  }
  if (C.running !== side) return; // only the player whose clock is running can stop it
  const now = performance.now();
  C.left[side] -= now - C.last;
  if (C.left[side] <= 0) { tick(); return; }
  C.left[side] += cfg.inc * 1000;
  C.moves[side]++;
  C.running = 1 - side; C.last = now;
  beep(side ? 700 : 560, 0.04, 0.08);
  render();
}
function pause() { if (C.running === null || C.flag !== null) return; if (C.paused) return resume(); tick(); C.paused = true; render(); }
function resume() { C.paused = false; C.last = performance.now(); render(); }
function fmt(ms) {
  if (ms < 10000) { const s = Math.max(0, ms) / 1000; return s.toFixed(1); }
  const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
function render() {
  for (const s of [0, 1]) {
    const el = $('side-' + s);
    el.classList.toggle('active', C.running === s && !C.paused && C.flag === null);
    el.classList.toggle('flag', C.flag === s);
    el.classList.toggle('low', C.left[s] < 20000);
    $('time-' + s).textContent = fmt(C.left[s]);
    const who = s ? 'White' : 'Black';
    $('meta-' + s).textContent = C.flag === s ? `${who} ran out of time` : C.flag !== null ? `${who} wins on time` :
      C.running === null ? (s ? 'White · tap after your first move' : 'Black') : `${who} · moves: ${C.moves[s]}${cfg.inc ? ` · +${cfg.inc}s` : ''}`;
  }
  $('b-pause').textContent = C.paused ? '▶ Resume' : '⏸ Pause';
  $('b-pause').disabled = C.running === null || C.flag !== null;
}
function openSetup() {
  if (C.running !== null && !C.paused && C.flag === null) pause();
  $('setup').hidden = false; $('c-msg').textContent = '';
  $('c-min').value = cfg.min; $('c-inc').value = cfg.inc; $('c-min-b').value = cfg.minB || '';
  $('presets').innerHTML = PRESETS.map(([m, i]) => `<button data-m="${m}" data-i="${i}" class="${m === cfg.min && i === cfg.inc && !cfg.minB ? 'on' : ''}">${m}+${i}</button>`).join('');
  for (const b of $('presets').querySelectorAll('button')) b.onclick = () => { $('c-min').value = b.dataset.m; $('c-inc').value = b.dataset.i; $('c-min-b').value = ''; apply(); };
}
function apply() {
  const m = parseFloat($('c-min').value), i = parseInt($('c-inc').value, 10) || 0, mb = parseFloat($('c-min-b').value);
  const wrong = !(m > 0 && m <= 300) || mb > 300 ? 'The minutes can be from 0.25 to 300.' : i < 0 || i > 120 ? 'The increment can be from 0 to 120 seconds.' : '';
  $('c-msg').textContent = wrong; if (wrong) return;
  cfg = { min: m, inc: i, minB: mb > 0 && mb <= 300 ? mb : null };
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {}
  $('setup').hidden = true; reset(); keepAwake(false);
}
function boot() {
  reset(); lastGame();
  for (const s of [0, 1]) $('side-' + s).addEventListener('pointerdown', e => { e.preventDefault(); tap(s); });
  $('b-pause').onclick = pause;
  $('b-reset').onclick = () => { if (C.running === null || confirm('Reset the clock?')) { reset(); keepAwake(false); } };
  $('b-setup').onclick = openSetup;
  $('c-ok').onclick = apply;
  $('c-cancel').onclick = () => { $('setup').hidden = true; };
  $('setup').addEventListener('keydown', e => { if (e.key === 'Escape') $('setup').hidden = true; else if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); apply(); } });
  // A refresh or a wrong tap doesn't lose the game: the clocks are there again, paused.
  addEventListener('pagehide', keepGame);
  // Space is a tap for the player whose clock runs. On a button or in a box it does what it does there. A button that was
  // clicked lets go of the keyboard, so that Space is a tap again.
  document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || !$('setup').hidden || e.target.closest('button, a, input')) return;
    e.preventDefault(); if (e.repeat) return;
    if (C.running !== null) tap(C.running); else tap(1);
  });
  document.addEventListener('click', e => { const b = e.detail && e.target.closest('button'); if (b) b.blur(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && C.running !== null && !C.paused && C.flag === null) keepAwake(true); });
  setInterval(tick, 50);
  window.__clock = { get C() { return C; }, tap, pause, reset, get cfg() { return cfg; } };
}
document.addEventListener('DOMContentLoaded', boot);
