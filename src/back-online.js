// On every page: sends what was played without internet once it is back, and shows the small sign in the menu bar while it is
// away. src/nav.html calls `player` when it knows who is logged in.
import { sendUnsaved, unsavedCount } from './unsaved.js';
import { askVisitorGames } from './visitor-games.js';
import { keepUpToDate } from './offline-kit.js';
import { ask, sendWaitingFor, waiting } from './waiting.js';

const board = document.body.dataset.app === 'main', puzzles = location.pathname === '/puzzles'; // these two send their own, and say so
export async function player(me) {
  const had = unsavedCount(me.id);
  if (!board) await sendUnsaved(me);
  if (!window.cbAtBoard) askVisitorGames(me); // the bot board asks by itself (app.js)
  if (!puzzles && waiting(me.id).length) await sendWaitingFor(me.id);
  dispatchEvent(new CustomEvent('cb-all-sent', { detail: Math.max(0, had - unsavedCount(me.id)) })); // detail: how many games were saved just now
}

const sign = document.getElementById('nv-offline');
export const away = on => { sign.hidden = !on; };
away(!navigator.onLine);
addEventListener('offline', () => away(true));
let tries = 0, timer = 0;
async function back() {
  clearTimeout(timer);
  if (!navigator.onLine) return;
  try {
    const r = await ask('/api/me');
    away(false); tries = 0;
    if (r.ok) { dispatchEvent(new Event('cb-back-online')); await player((await r.json()).user); }
  } catch (e) { if (tries++ < 5) timer = setTimeout(back, 5000 * 2 ** tries); } // "online" can come a little before it really works
}
addEventListener('online', () => { tries = 0; timer = setTimeout(back, 800); });
addEventListener('load', keepUpToDate);
