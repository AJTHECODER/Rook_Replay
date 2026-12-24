// Free and Pro (see /pro). Account limits are counted by the server; guests' smaller limits are kept in this browser.
export const GUEST_LIMITS = { puzzle: 3, rush: 3, survival: 3 };
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // India time, like the server

let planP = null;
export function loadPlan() {
  if (!planP) planP = fetch('/api/plan', { credentials: 'same-origin' })
    .then(r => r.status === 401 ? { guest: true, pro: false } : r.ok ? r.json() : { pro: false, error: true })
    .catch(() => ({ pro: false, error: true }));
  return planP;
}
export async function isPro() { return !!(await loadPlan()).pro; }

function guestUse(kind, ref, look) {
  const limit = GUEST_LIMITS[kind];
  if (!limit) return { ok: false, guest: true, signup: true };
  let s = {}; try { s = JSON.parse(localStorage.getItem('cb-guest-use') || '{}'); } catch (e) {}
  if (s.day !== today()) s = { day: today(), items: {} };
  const list = s.items[kind] || (s.items[kind] = []);
  ref = String(ref);
  if (list.includes(ref)) return { ok: true, used: list.length, limit };
  if (list.length >= limit) return { ok: false, guest: true, used: list.length, limit };
  if (look) return { ok: true, used: list.length, limit };
  list.push(ref);
  try { localStorage.setItem('cb-guest-use', JSON.stringify(s)); } catch (e) {}
  return { ok: true, used: list.length, limit };
}

// Use one of today's allowance for `kind` (review, puzzle, rush, survival, weak). Opening the same `ref` again is free.
// look: only ask whether there is room for it, without using any.
export async function useQuota(kind, ref, look = false) {
  const p = await loadPlan();
  if (p.pro) return { ok: true, pro: true };
  if (p.guest) return guestUse(kind, ref, look);
  try {
    const r = await fetch('/api/quota', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, ref: String(ref), look }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { if (p.used) p.used[kind] = j.used; return { ok: true, ...j }; }
    if (r.status === 402) return { ok: false, used: j.used, limit: j.max };
    return { ok: true }; // some other problem: don't block the player
  } catch (e) { return { ok: true }; }
}

const WHAT = {
  review: ['game reviews', 'Review unlimited games'],
  puzzle: ['rated puzzles', 'Solve unlimited puzzles'],
  rush: ['Puzzle Sprint runs', 'Play unlimited Puzzle Sprint'],
  survival: ['Puzzle Survival runs', 'Play unlimited Puzzle Survival'],
  weak: ['tactic training', 'Train every tactic, every day'],
  mistakes: ['your mistakes as puzzles', 'Turn your mistakes into puzzles'],
};
const BOX = 'background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:12px;padding:14px 16px;margin:10px 0;color:var(--text);line-height:1.45';
const BTN = 'display:inline-block;margin-top:10px;background:var(--sun);color:var(--on-sun);font-weight:800;text-decoration:none;padding:8px 14px;border-radius:9px';
const BTN2 = 'display:inline-block;margin-top:10px;background:var(--go);color:var(--on-go);font-weight:800;text-decoration:none;padding:8px 14px;border-radius:9px';

// The message shown when a daily limit is reached (or a guest needs an account).
export function limitHtml(kind, q = {}) {
  const [name, pro] = WHAT[kind] || ['this feature', 'No daily limits'];
  if (q.signup) return `<div style="${BOX}"><b>Create a free account</b> to use ${name}.<br><a href="/login?signup=1" style="${BTN2}">Sign up free</a></div>`;
  if (q.guest) return `<div style="${BOX}"><b>You’ve used today’s ${q.limit} free ${name}.</b><br>Create a free account to get more every day, or come back tomorrow.<br><a href="/login?signup=1" style="${BTN2}">Sign up free</a></div>`;
  return `<div style="${BOX}"><b>You’ve used today’s ${q.limit || ''} ${name}.</b> They reset at midnight.<br>${pro} with ⭐ Pro.<br><a href="/pro" style="${BTN}">⭐ Get Pro</a></div>`;
}
// A feature that only Pro has.
export function proLockHtml(name, why = '') {
  return `<div style="${BOX}"><b>⭐ ${name} is a Pro feature.</b>${why ? '<br>' + why : ''}<br><a href="/pro" style="${BTN}">⭐ Get Pro</a></div>`;
}
