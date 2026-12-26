import { addWaiting, ask, post } from './waiting.js';

// Free and Pro (see /pro). Account limits are counted by the server; guests' smaller limits are kept in this browser.
export const GUEST_LIMITS = { puzzle: 3, rush: 3, survival: 3, gif: 3 };
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // India time, like the server

// The plan and today's use, as last heard from the server: without internet the daily limits stay what they are, or going
// offline would be a way round them. What is used in the meantime is told to the server later (src/waiting.js).
const PLAN_KEY = 'cb-plan', owner = () => { try { return localStorage.getItem('cb-owner') || ''; } catch (e) { return ''; } };
export function lastPlan() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null');
    if (!p || !p.limits || p.who !== owner()) return null;
    return { ...p, pro: p.pro && !(p.pro_until && p.pro_until < Date.now()), used: p.day === today() ? p.used : {}, remembered: true };
  } catch (e) { return null; }
}
// who: from the server's answer, which can come before the page has set cb-owner (the first page after signing up).
function rememberPlan(p) { try { localStorage.setItem(PLAN_KEY, JSON.stringify({ who: p.who ? String(p.who) : owner(), day: today(), pro: p.pro, pro_until: p.pro_until, limits: p.limits, used: p.used, refs: p.refs })); } catch (e) {} }
function useOffline(kind, ref, look) {
  const p = lastPlan();
  if (!p || p.pro || !p.limits[kind]) return { ok: true };
  const refs = p.day === today() && p.refs || [], used = p.used[kind] || 0, limit = p.limits[kind], mark = kind + ':' + ref;
  if (refs.includes(mark)) return { ok: true, used, limit };
  if (used >= limit) return { ok: false, used, limit };
  if (look) return { ok: true, used, limit };
  rememberPlan({ ...p, used: { ...p.used, [kind]: used + 1 }, refs: [...refs, mark] });
  if (kind !== 'puzzle') addWaiting(owner(), { id: newId(), url: '/api/quota', body: { kind, ref: String(ref) }, t: Date.now() }); // a puzzle's result says it by itself
  return { ok: true, used: used + 1, limit };
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// The plan is asked for again when a new day has begun or the trial has ended while the page was open.
let planP = null, planDay = '', planEnds = 0;
const planOld = () => planP && planDay && (planDay !== today() || (planEnds && planEnds < Date.now()));
export function loadPlan() {
  if (planOld()) planP = null;
  if (!planP) planP = ask('/api/plan')
    .then(r => r.status === 401 ? { guest: true, pro: false } : r.ok ? r.json().then(p => { planDay = today(); planEnds = p.pro && p.pro_until || 0; rememberPlan(p); return p; }) : Promise.reject(new Error('plan')))
    .catch(() => { planP = null; return lastPlan() || { pro: false, error: true }; }); // asked again next time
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
  if (list.includes(ref)) return { ok: true, guest: true, used: list.length, limit };
  if (list.length >= limit) return { ok: false, guest: true, used: list.length, limit };
  if (look) return { ok: true, guest: true, used: list.length, limit };
  list.push(ref);
  try { localStorage.setItem('cb-guest-use', JSON.stringify(s)); } catch (e) {}
  return { ok: true, guest: true, used: list.length, limit };
}

// Use one of today's allowance for `kind` (review, puzzle, rush, survival, weak, gif). Opening the same `ref` again is free.
// look: only ask whether there is room for it, without using any.
export async function useQuota(kind, ref, look = false) {
  const p = await loadPlan();
  if (p.pro) return { ok: true, pro: true };
  if (p.guest) return guestUse(kind, ref, look);
  try {
    const r = await post('/api/quota', { kind, ref: String(ref), look });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { if (p.used && j.used != null) { p.used[kind] = j.used; rememberPlan(p); } return { ok: true, ...j }; }
    if (r.status === 402) return { ok: false, used: j.used, limit: j.max };
    return { ok: true }; // some other problem: don't block the player
  } catch (e) { return useOffline(kind, ref, look); }
}

const WHAT = {
  review: ['game reviews', 'Review unlimited games'],
  puzzle: ['rated puzzles', 'Solve unlimited puzzles'],
  rush: ['Puzzle Sprint runs', 'Play unlimited Puzzle Sprint'],
  survival: ['Puzzle Survival runs', 'Play unlimited Puzzle Survival'],
  gif: ['GIFs and videos', 'Make as many GIFs and videos as you like'],
  weak: ['tactic training', 'Train every tactic, every day'],
  mistakes: ['your mistakes as puzzles', 'Turn your mistakes into puzzles'],
};
// A free account gets the same number of these, so it isn't offered as a way to get more of them.
const GUEST_MORE = { gif: 'You can make more tomorrow. New accounts get ⭐ Pro free for 7 days, with no daily limit.' };
const BOX = 'background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:12px;padding:14px 16px;margin:10px 0;color:var(--text);line-height:1.45';
const BTN = 'display:inline-block;margin-top:10px;background:var(--sun);color:var(--on-sun);font-weight:800;text-decoration:none;padding:8px 14px;border-radius:9px';
const BTN2 = 'display:inline-block;margin-top:10px;background:var(--go);color:var(--on-go);font-weight:800;text-decoration:none;padding:8px 14px;border-radius:9px';

// A new day begins at midnight in India. Elsewhere that is another time of the day.
function resetTime() {
  const day = 864e5, india = 5.5 * 3600e3, next = new Date((Math.floor((Date.now() + india) / day) + 1) * day - india);
  return next.getHours() === 0 && next.getMinutes() === 0 ? 'midnight' : next.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
// The message shown when a daily limit is reached (or a guest needs an account).
// cb-limit: while one of these is on the page, the bar about the free week stays away (src/nav.html).
export function limitHtml(kind, q = {}) {
  const [name, pro] = WHAT[kind] || ['this feature', 'No daily limits'];
  if (q.signup) return `<div class="cb-limit" style="${BOX}"><b>Create a free account</b> to use ${name}.<br><a href="/login?signup=1" style="${BTN2}">Sign up free</a></div>`;
  if (q.guest) return `<div class="cb-limit" style="${BOX}"><b>You’ve used today’s ${q.limit} free ${name}.</b><br>${GUEST_MORE[kind] || 'Create a free account to get more every day, or come back tomorrow.'}<br><a href="/login?signup=1" style="${BTN2}">Sign up free</a></div>`;
  return `<div class="cb-limit" style="${BOX}"><b>You’ve used today’s ${q.limit === 1 ? 'free' : q.limit || ''} ${name}.</b> ${q.limit === 1 ? 'It comes back' : 'They reset'} at ${resetTime()}.<br>${pro} with ⭐ Pro.<br><a href="/pro" style="${BTN}">⭐ Get Pro</a></div>`;
}
// A feature that only Pro has.
export function proLockHtml(name, why = '') {
  return `<div class="cb-limit" style="${BOX}"><b>⭐ ${name} is a Pro feature.</b>${why ? '<br>' + why : ''}<br><a href="/pro" style="${BTN}">⭐ Get Pro</a></div>`;
}
