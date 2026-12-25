// Keeping the site on this device for a time without internet. The service worker (src/sw.js) knows what is needed and fetches
// it; this asks for it, one file at a time, and never while a page still has its own things to load.
import { loadPlan } from './plan.js';
import { ask, rememberMe, rememberedMe } from './waiting.js';

const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const json = k => { try { return JSON.parse(read(k) || 'null') || {}; } catch (e) { return {}; } };

export const canKeep = () => 'serviceWorker' in navigator && !!window.caches;
// null when the worker gives no answer: it isn't there yet, or it is one from before it could do this.
async function askWorker(message, ms = 60000) {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 15000, null))]);
  if (!reg || !reg.active) return null;
  return new Promise(resolve => {
    const line = new MessageChannel(), timer = setTimeout(resolve, ms, null);
    line.port1.onmessage = e => { clearTimeout(timer); line.port1.close(); resolve(e.data); };
    reg.active.postMessage(message, [line.port2]);
  });
}
const about = trip => {
  const id = read('cb-owner'), known = id ? (rememberedMe(id) || {}).stats : json('cb-guest-puzzles');
  return { trip, rating: Math.round((known && known.rating) || 1200), pieces: json('rook-replay-settings').pieces, lang: read('cb-lang') };
};
// [{ path, kb, page, have }]
export const listKit = trip => askWorker({ do: 'list', ...about(trip) }, 10000);
// Fetches what isn't here, and looks whether the pages are still the newest. step(n, of) after each. Returns false when something is missing.
export async function getKit(trip, step = () => {}) {
  // Who plays, for when nobody can be asked: their puzzle rating and their plan.
  if (read('cb-owner')) await Promise.all([loadPlan(), ask('/api/puzzles/me').then(async r => { if (r.ok) rememberMe(await r.json()); }).catch(() => {})]);
  const list = await listKit(trip); if (!list) return false;
  const todo = list.filter(x => x.page || !x.have);
  let ok = true, n = 0;
  for (const x of todo) {
    if (!await askWorker({ do: 'keep', path: x.path })) { ok = false; if (!navigator.onLine) break; }
    step(++n, todo.length);
  }
  if (ok) { write('cb-kit-at', Date.now()); if (trip) write('cb-trip', '1'); }
  return ok;
}

// By itself, once a day: the small part (about 0.5 MB the first time), or everything for a device that was made ready for a
// trip. Not on mobile data or a slow line, as far as the browser tells, and not for someone who only looks at the opening screen.
export function keepUpToDate() {
  if (!canKeep()) return;
  const line = navigator.connection || {}, costs = line.saveData || line.type === 'cellular' || /2g|3g/.test(line.effectiveType || '');
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { try { localStorage.removeItem('cb-kit-at'); } catch (e) {} }); // the site changed: look again
  setTimeout(() => {
    const plays = read('cb-owner') || /(^|; )cb_guest=1/.test(document.cookie);
    if (plays && !costs && navigator.onLine && navigator.serviceWorker.controller && Date.now() - (+read('cb-kit-at') || 0) > 20 * 3600e3) getKit(read('cb-trip') === '1');
  }, 15000);
}
