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
  review: ['game reviews', 'Review unlimited games.'],
  puzzle: ['rated puzzles', 'Solve unlimited puzzles.'],
  rush: ['Puzzle Sprint runs', 'Play unlimited Puzzle Sprint.'],
  survival: ['Puzzle Survival runs', 'Play unlimited Puzzle Survival.'],
  gif: ['GIFs and videos', 'Make as many GIFs and videos as you like.'],
  weak: ['tactic training', 'Train every tactic, every day.'],
};
// A free account gets the same number of these, so it isn't offered as a way to get more of them.
const GUEST_MORE = { gif: 'New accounts get ⭐ Pro free for 7 days, with no daily limit.' };
const BOX = 'background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:12px;padding:14px 16px;margin:10px 0;color:var(--text);line-height:1.45;text-align:left';
const BTN = 'display:inline-block;margin:0;font:inherit;font-weight:800;text-decoration:none;padding:8px 14px;border-radius:9px;cursor:pointer;border:1px solid transparent;';
const GOLD = BTN + 'background:var(--sun);color:var(--on-sun)', GO = BTN + 'background:var(--go);color:var(--on-go)', PLAIN = BTN + 'background:none;color:var(--text);border-color:var(--warn-line)';
const CLOSE = `<button type="button" data-close-note style="${PLAIN}">Close</button>`;
const signUp = `<a href="/login?signup=1" style="${GO}">Sign up free</a>`, seePro = `<a href="/pro" style="${GOLD}">See what Pro gives</a>`;
// The one look of these messages: a line on what is going on, more about it, and the buttons.
// cb-limit: other messages about Pro (src/nav.html) stay away while one of these is on the page.
const note = (lead, more, buttons) => `<div class="cb-limit" data-note style="${BOX}"><p style="margin:0">${lead}</p>${more ? `<p style="margin:6px 0 0">${more}</p>` : ''}<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${buttons}</div></div>`;
if (typeof document !== 'undefined') document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-close-note]'), box = b && b.closest('[data-note]'); if (!box) return;
  const bubble = box.closest('#flash'); if (bubble) bubble.hidden = true; // the board page shows it in its pop-up message
  box.remove();
  if (brought) brought = 'closed';
});

// A new day begins at midnight in India. Elsewhere that is another time of the day.
export function resetTime() {
  const day = 864e5, india = 5.5 * 3600e3, next = new Date((Math.floor((Date.now() + india) / day) + 1) * day - india);
  return next.getHours() === 0 && next.getMinutes() === 0 ? 'midnight' : next.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
// Pro is brought up once a day, with the first limit a player reaches. After that, or once it is closed, a limit only says
// that it is reached and when it resets: many players are children, and nobody should feel pushed.
const PRO_KEY = 'cb-pro-said';
let brought = ''; // the limit it came up with while this page is open: drawn again, that message stays the same
function bringUpPro(kind) {
  if (brought) return brought === kind;
  const mark = today() + ' ' + owner();
  try { if (localStorage.getItem(PRO_KEY) === mark) return false; localStorage.setItem(PRO_KEY, mark); } catch (e) {}
  brought = kind;
  return true;
}
// The message shown when a daily limit is reached (or a guest needs an account). A guest hears about a free account, never about buying.
export function limitHtml(kind, q = {}) {
  const [name, pro] = WHAT[kind];
  if (q.signup) return note(`<b>Create a free account</b> to use ${name}.`, '', signUp + CLOSE);
  const one = q.limit === 1, lead = `<b>You’ve used today’s ${one ? 'free' : q.guest ? q.limit + ' free' : q.limit || ''} ${name}.</b> ${one ? 'It comes back' : 'They reset'} at ${resetTime()}.`;
  if (q.guest) return note(lead, GUEST_MORE[kind] || 'A free account gives you more every day.', signUp + CLOSE);
  return bringUpPro(kind) ? note(lead, `<b>⭐ Do more with Pro</b><br>${pro}`, seePro + CLOSE) : note(lead, '', CLOSE);
}
// A feature that only Pro has. It stands where the feature would be, so there is nothing to close.
export function proLockHtml(name, why = '', guest = false) {
  return note(`<b>⭐ ${name} is part of Pro.</b>`, why, guest ? signUp : seePro);
}
