// Puzzle results that wait in this browser until the server has them, so a failed save or a whole flight without internet
// loses nothing. src/puzzles.js puts them here; it sends them, and so does every other page once the internet is back
// (src/back-online.js). The server counts each of them once, also when it gets one twice.
// An item: { id, url, body, t: when it happened }.
const keyOf = id => 'cb-puzzles-unsaved-' + id;
export const waiting = id => { try { return JSON.parse(localStorage.getItem(keyOf(id)) || '[]') || []; } catch (e) { return []; } };
function write(id, list) {
  try { if (list.length) localStorage.setItem(keyOf(id), JSON.stringify(list.slice(-1000))); else localStorage.removeItem(keyOf(id)); } catch (e) {}
}
export const addWaiting = (id, item) => write(id, [...waiting(id), item]);
export const dropWaiting = (id, itemId) => write(id, waiting(id).filter(x => x.id !== itemId));

// What the server gets: `late` tells how long ago it was (see endedAt in worker.js). It is an age, so a clock that is wrong doesn't matter.
export const withAge = (body, t) => (t ? { ...body, late: Date.now() - t } : body);

// fetch that gives up: on a train the phone can say it is online while nothing comes back.
export function ask(url, opt, ms = 10000) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  return fetch(url, { credentials: 'same-origin', ...opt, signal: stop.signal }).finally(() => clearTimeout(timer));
}
export const post = (url, body, ms) => ask(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, ms);

// One open tab at a time sends, so two of them don't send the same things when the internet comes back.
export const oneTab = (name, run) => (navigator.locks ? navigator.locks.request(name, run) : run());

// Sends what waits for this player. Stops at the first one that doesn't get through. Returns how many the server has now.
export const sendWaitingFor = id => oneTab('cb-results', async () => {
  let n = 0;
  for (const item of waiting(id)) {
    if (!/^\/api\/(puzzles\/|quota$|training\/step$|mistakes\/\d+\/result$|vision\/best$)/.test(item.url)) { dropWaiting(id, item.id); continue; }
    let r; try { r = await post(item.url, withAge(item.body, item.t)); } catch (e) { break; }
    if (r.status === 401 || r.status === 429 || r.status >= 500) break;
    dropWaiting(id, item.id); n++;
  }
  return n;
});

// For the other pages that save small results (Today's practice, Vision, the Opening quiz): keeps one here until the server has it.
// Gives the server's answer, or null while it waits. The server must not mind getting it twice.
const player = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } }; // whose browser this is (src/pwa-head.html)
export async function saveOrWait(url, body) {
  const id = player(), item = { url, body, t: Date.now(), id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
  if (id) addWaiting(id, item);
  let r; try { r = await post(url, withAge(body, item.t)); } catch (e) { return null; }
  if (r.status === 401 || r.status === 429 || r.status >= 500) return null;
  if (id) dropWaiting(id, item.id);
  return r;
}
export const waitingHere = () => waiting(player());
export const sendWaitingHere = () => (waitingHere().length ? sendWaitingFor(player()) : 0);

// What /api/puzzles/me said last: the player's rating and the puzzles they have done, for the Puzzles page without internet.
export function rememberMe(j) { try { localStorage.setItem('cb-puzzles-me-' + j.stats.user_id, JSON.stringify({ stats: j.stats, recent: (j.recent || []).map(r => r.id) })); } catch (e) {} }
export function rememberedMe(id) { try { const j = JSON.parse(localStorage.getItem('cb-puzzles-me-' + id) || 'null'); return j && j.stats ? j : null; } catch (e) { return null; } }
