// The two-minute lesson (/two-minute-lesson): one idea a day in a few plain words, one board and one move to find, and why that
// move works. Everybody gets the same lesson. The lessons are in short-lessons.json, written and checked by tools/check-lessons.mjs.
// Which days a player has done is only kept in the browser: it is a tick next to the day, nothing depends on it.
import { drill, secondTap } from './school-drill.js';
import { dayKey, addDays } from './daily.js';
import { countUse } from './count-use.js';
import { lessonOf } from './short-lessons-core.js';
import { glide } from './style.js';

const $ = id => document.getElementById(id);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], WEEK = 7, LOCAL = 'cb-two-minute';
const small = matchMedia('(max-width:920px)').matches; // one column: the text is below the board
const today = dayKey(), week = Array.from({ length: WEEK }, (_, i) => addDays(today, i - WEEK + 1)), name = d => DAYS[new Date(d + 'T00:00:00Z').getUTCDay()];

let done = [], D = today, ctl = null;
try { const x = JSON.parse(localStorage.getItem(LOCAL) || '[]'); if (Array.isArray(x)) done = week.filter(d => x.includes(d)); } catch (e) {}

function chips() {
  $('week').innerHTML = week.map(d => { const ok = done.includes(d); return `<button data-day="${d}" class="${d === D ? 'on ' : ''}${ok ? 'ok' : ''}" aria-label="${d === today ? 'Today' : name(d)}${ok ? ', done' : ''}"${d === D ? ' aria-current="true"' : ''}><b>${ok ? '✓' : ''}</b>${name(d).slice(0, 3)}</button>`; }).join('');
}
function finished() {
  if (!done.includes(D)) { done.push(D); countUse('two-minute-lesson'); try { localStorage.setItem(LOCAL, JSON.stringify(done)); } catch (e) {} chips(); }
  $('end').hidden = false; $('end').textContent = D === today ? 'That’s it for today. Tomorrow there is a new idea.' : done.includes(today) ? 'A new idea comes tomorrow.' : 'Today’s lesson is still waiting for you.';
}
function open(d) {
  D = d; const l = lessonOf(d);
  $('day').textContent = d === today ? 'Today' : name(d); $('title').textContent = l.title; $('idea').textContent = l.idea; $('end').hidden = true;
  chips(); ctl = drill({ items: [l], near: !small, onIdea: finished, closing: [['again', 'Play it again']], onEnd() {} });
}
const ACT = { again: () => open(D) };
document.querySelector('main').onclick = e => {
  const b = e.target.closest('button'); if (!b || secondTap(e)) return; const { day, a } = b.dataset;
  if (day) { if (day !== D) { open(day); scrollTo(0, 0); } } else if (a) (ACT[a] || ctl[a])();
};
// On a phone the line that says what to do stands above the board, and what came of a move is scrolled to.
if (small) {
  document.querySelector('.mid').before($('st'));
  new MutationObserver(() => { if ($('st').className.trim() !== 'status') setTimeout(() => $('btns').scrollIntoView({ block: 'nearest', behavior: glide() }), 50); }).observe($('st'), { attributes: true, childList: true });
}
// Left open overnight: the new day has a new lesson.
document.addEventListener('visibilitychange', () => { if (!document.hidden && dayKey() !== today) location.reload(); });
open(D);
// For the tests.
window.__lesson = { open, get now() { return { day: D, done: [...done], ...ctl.now }; } };
