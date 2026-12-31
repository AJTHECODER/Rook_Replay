// The daily puzzle as a small box other websites can show (checkblitz.com/embed/daily, in an <iframe>).
// Options in the address: ?theme=light for light pages.
import { mountPuzzle, dailyPuzzle, todayKey, MINI_CSS } from './minipuzzle.js';

const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
if (q.get('theme') === 'light') document.documentElement.setAttribute('data-theme', 'light');
document.head.insertAdjacentHTML('beforeend', `<style>${MINI_CSS}</style>`);
let day = todayKey();
$('date').textContent = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

let ctl = null, pz = null;
function status(t, kind = '') { $('status').textContent = t; $('status').className = 'status ' + kind; }
function start() {
  ctl = mountPuzzle($('board'), pz, {
    onStatus: status,
    onDone: r => status(r.solved && !r.helped ? '🎉 Solved! Come back tomorrow for a new one.' : 'Done! Try again, or come back tomorrow for a new one.', r.solved && !r.helped ? 'good' : ''),
  });
}
(async () => {
  pz = await dailyPuzzle();
  if (!pz) { status('Couldn’t load today’s puzzle.', 'bad'); return; }
  start();
  window.__embed = { id: pz.id, get state() { return ctl.state; } };
})();
$('b-hint').onclick = () => ctl && ctl.hint();
$('b-answer').onclick = () => ctl && ctl.showAnswer();
// Left open overnight (a screen in a classroom): the new day has a new puzzle. One that isn't solved yet stays for half an hour after it was
// last touched, because somebody may be thinking; a solved one for two minutes.
let usedAt = Date.now();
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { usedAt = Date.now(); }, true);
const newDay = () => todayKey() !== day && (location.reload(), true);
const maybe = () => { if (!document.hidden && Date.now() - usedAt > (ctl && !ctl.state.done ? 30 : 2) * 60000) newDay(); };
document.addEventListener('visibilitychange', maybe); setInterval(maybe, 30000);
$('b-again').onclick = () => pz && !newDay() && start();
