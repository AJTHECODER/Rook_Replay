// Someone who played without an account and then made one: their bot ladder, daily puzzle streak and puzzle rating, kept
// in the browser until then, go to the new account. The server decides what counts (visitorAdopt in worker.js).
import { dayKey } from './daily.js';
import { pushState } from './turn-alerts.js';
import { LADDER_KEY, localLadder } from './ladder-data.js';

const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
// The training map (school.js): it goes along at once, before the map is started from zero on another device.
async function carrySchool() {
  const x = read('cb-school'); if (!x || !x.state) return;
  const r = await fetch('/api/school', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ today: dayKey(), ev: { kind: 'adopt', state: x.state, lessons: Array.isArray(x.lessons) ? x.lessons : [] } }) });
  if (r.ok) localStorage.removeItem('cb-school');
}
// Lessons, traps and checkmates learned as a visitor: straight after signing up, not only when their own pages open.
// (The pages keep their copy and send anything that is still missing.) Only on the login page: there it is certain whose they are.
export async function carryLearned() {
  const lessons = Object.keys(read('rook-replay-lessons') || {}), list = k => { const x = read(k); return Array.isArray(x) ? x : []; };
  for (const [url, ids] of [['/api/lessons/done', lessons], ['/api/traps', list('cb-traps')], ['/api/mates', list('cb-mates')]]) {
    if (ids.length) await fetch(url, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => {});
  }
  // The best scores of Vision and the Opening quiz, which badges are given for.
  for (const [drill, score] of Object.entries({ ...read('cb-vision-best'), ...read('cb-quiz-best') })) {
    if (score > 0) await fetch('/api/vision/best', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ drill, score }) }).catch(() => {});
  }
}
// "It's your move" alerts belong to one login: after a new one, this device gets its alerts back.
export const alertsBack = () => Promise.race([pushState().catch(() => {}), new Promise(ok => setTimeout(ok, 1500))]);
// Call it for a player who is logged in. Returns true if the account got something.
export async function carryOver() {
  await carrySchool().catch(() => {}); // not sent: it goes when they open the map
  const days = read('cb-guest-daily'), puzzles = read('cb-guest-puzzles') || {}, send = {};
  if (localLadder() >= 0) send.ladder = localLadder();
  if (Array.isArray(days) && days.length) send.days = days.slice(-10);
  if (puzzles.rating) { send.rating = puzzles.rating; send.survival = puzzles.survival_best || 0; }
  const sprints = ['3', '5'].filter(m => puzzles[`rush${m}_best`] > 0);
  if (!Object.keys(send).length && !sprints.length) return false;
  try {
    // owner: whose progress this browser holds (src/pwa-head.html). Another player's must not go to this one.
    send.owner = localStorage.getItem('cb-owner') || '';
    const r = await fetch('/api/visitor', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(send) });
    if (!r.ok || !(await r.json()).ok) return false;
    // Their best Sprint scores go the way any Sprint score goes.
    // One that doesn't arrive stays here for the next time.
    const left = {};
    for (const mode of sprints) {
      const score = puzzles[`rush${mode}_best`], a = await fetch('/api/puzzles/rush', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, score }) }).catch(() => null);
      if (!a || a.status >= 500 || a.status === 429) left[`rush${mode}_best`] = score;
    }
    for (const k of [LADDER_KEY, 'cb-guest-daily', 'cb-guest-puzzles']) localStorage.removeItem(k);
    if (Object.keys(left).length) localStorage.setItem('cb-guest-puzzles', JSON.stringify(left));
    return true;
  } catch (e) { return false; }
}
