import { addWaiting, ask, post } from './waiting.js';
import { limitArt } from './limit-art.js';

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
  lines: ['opening lines', 'Save as many opening lines as you like.'],
};
// A free account gets the same number of these, so it isn't offered as a way to get more of them.
const GUEST_MORE = { gif: 'New accounts get ⭐ Pro free for 7 days, with no daily limit.' };

// A new day begins at midnight in India. Elsewhere that is another time of the day.
export function resetTime() {
  const day = 864e5, india = 5.5 * 3600e3, next = new Date((Math.floor((Date.now() + india) / day) + 1) * day - india);
  return next.getHours() === 0 && next.getMinutes() === 0 ? 'midnight' : next.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
// What is used up, and when it is there again. q: the answer of useQuota.
function limitWords(kind, q) {
  const name = WHAT[kind][0], one = q.limit === 1;
  if (q.signup) return [`Create a free account to use ${name}.`, ''];
  if (kind === 'lines') return [`You’ve saved ${q.limit} ${name} for ${q.colour}.`, 'That is the limit of a free account for each colour.'];
  return [`You’ve used today’s ${one ? 'free' : q.guest ? q.limit + ' free' : q.limit || ''} ${name}.`, `${one ? 'It comes back' : 'They reset'} at ${resetTime()}.`];
}

const BOX = 'background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:12px;padding:14px 16px;margin:10px 0;color:var(--text);line-height:1.45;text-align:left';
const BTN = 'display:inline-block;margin-top:10px;font-weight:800;text-decoration:none;padding:8px 14px;border-radius:9px;';
const signUp = `<a href="/login?signup=1" style="${BTN}background:var(--go);color:var(--on-go)">Sign up free</a>`, seePro = `<a href="/pro" style="${BTN}background:var(--sun);color:var(--on-sun)">See what Pro gives</a>`;
// A message in the page. cb-limit, here and on the pop-up: other messages about Pro (src/nav.html) stay away while one of these is there.
const note = (lead, more, button) => `<div class="cb-limit" style="${BOX}">${lead}${more ? '<br>' + more : ''}${button ? '<br>' + button : ''}</div>`;
// For a page that opens with nothing left for today: only the fact. The pop-up comes when the player asks for more.
export function limitHtml(kind, q = {}) {
  const [lead, back] = limitWords(kind, q);
  return note(`<b>${lead}</b> ${back}`, '', q.guest ? signUp : '');
}
// A feature that only Pro has. It stands where the feature would be.
export function proLockHtml(name, why = '', guest = false) {
  return note(`<b>⭐ ${name} is part of Pro.</b>`, why, guest ? signUp : seePro);
}

const POP_CSS = `#limit-pop { box-sizing:border-box; width:min(420px, calc(100vw - 24px)); max-height:calc(100dvh - 20px); overflow-y:auto; padding:0; border:1px solid var(--line); border-radius:12px; background:var(--panel); color:var(--text); text-align:center; outline:none; font-size:16px; line-height:1.45; }
#limit-pop::backdrop { background:rgba(20,8,14,.72); }
#limit-pop svg { display:block; width:100%; height:auto; } #limit-pop .in { padding:18px 20px 20px; }
#limit-pop h2 { margin:0; padding:0; color:var(--text); font-size:25px; line-height:1.2; text-transform:none; letter-spacing:0; } #limit-pop p { margin:8px 0 0; color:var(--muted); } #limit-pop p.more { margin-top:12px; color:var(--text); } #limit-pop p.more b { color:var(--gold); font-size:18px; }
#limit-pop .go, #limit-pop .shut { box-sizing:border-box; display:flex; align-items:center; justify-content:center; width:100%; min-height:46px; margin:10px 0 0; padding:8px 14px; border:1px solid transparent; border-radius:8px; font:700 16px/1.25 var(--body); text-decoration:none; cursor:pointer; }
#limit-pop .go { margin-top:16px; background:var(--go); color:var(--on-go); } #limit-pop .shut { background:none; border-color:var(--line); color:var(--text); }
@media (max-width:359px) { #limit-pop h2 { font-size:21px; } }
@media (max-height:600px) { #limit-pop svg { height:110px; } #limit-pop .in { padding:12px 18px 14px; } #limit-pop h2 { font-size:21px; } }`;
// The pop-up when a player asks for more of something that is used up, or a guest for something that needs an account. Never by
// itself or during a game. A guest hears about a free account. Closing it (button, Escape, a tap beside it) leaves all as it was.
export function limitPopup(kind, q = {}) {
  if (document.getElementById('limit-pop')) return;
  const guest = q.guest || q.signup, [lead, back] = limitWords(kind, q);
  const more = q.signup ? '' : guest ? GUEST_MORE[kind] || 'A free account gives you more every day.' : `<b>⭐ Do more with Pro</b><br>${WHAT[kind][1]}`;
  const d = document.createElement('dialog'); d.id = 'limit-pop'; d.className = 'cb-limit'; d.tabIndex = -1;
  d.setAttribute('aria-labelledby', 'lp-title'); d.setAttribute('aria-describedby', 'lp-text');
  d.innerHTML = `<style>${POP_CSS}</style>${limitArt()}<div class="in"><h2 id="lp-title">${lead}</h2><div id="lp-text">${back ? `<p>${back}</p>` : ''}${more ? `<p class="more">${more}</p>` : ''}</div>
    <a class="go" href="${guest ? '/login?signup=1' : '/pro'}">${guest ? 'Sign up free' : 'See what Pro gives'}</a><button type="button" class="shut">Close</button></div>`;
  d.querySelector('.shut').onclick = () => d.close();
  // Beside it: only a press that also began there, and not the second click of a double click on the button that opened it.
  const opened = Date.now(); let beside = false;
  const outside = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  d.onpointerdown = e => { beside = outside(e) && Date.now() - opened > 400; };
  d.onclick = e => { if (beside && outside(e)) d.close(); };
  d.onkeydown = e => e.stopPropagation(); // the board behind it has keys of its own
  d.onclose = () => d.remove();
  document.body.append(d); d.showModal(); d.focus(); // on no button yet: the message is read first
}
