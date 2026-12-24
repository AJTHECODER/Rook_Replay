// Someone who played without an account and then made one: their bot ladder, daily puzzle streak and puzzle rating, kept
// in the browser until then, go to the new account. The server decides what counts (visitorAdopt in worker.js).
import { LADDER_KEY, localLadder } from './ladder-data.js';

const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
// Call it for a player who is logged in. Returns true if the account got something.
export async function carryOver() {
  const days = read('cb-guest-daily'), puzzles = read('cb-guest-puzzles') || {}, send = {};
  if (localLadder() >= 0) send.ladder = localLadder();
  if (Array.isArray(days) && days.length) send.days = days.slice(-10);
  if (puzzles.rating) { send.rating = puzzles.rating; send.survival = puzzles.survival_best || 0; }
  if (!Object.keys(send).length) return false;
  try {
    // owner: whose progress this browser holds (src/pwa-head.html). Another player's must not go to this one.
    send.owner = localStorage.getItem('cb-owner') || '';
    const r = await fetch('/api/visitor', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(send) });
    if (!r.ok || !(await r.json()).ok) return false;
    // Their best Sprint scores go the way any Sprint score goes.
    for (const mode of ['3', '5']) if (puzzles[`rush${mode}_best`] > 0) await fetch('/api/puzzles/rush', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, score: puzzles[`rush${mode}_best`] }) }).catch(() => {});
    for (const k of [LADDER_KEY, 'cb-guest-daily', 'cb-guest-puzzles']) localStorage.removeItem(k);
    return true;
  } catch (e) { return false; }
}
