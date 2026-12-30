// "Ask your coach" in this browser: on once its page has been opened (src/ask-coach.js). The board then keeps for the coach what its own
// reviews find, so those games don't need a second check. A player who never asks the coach saves nothing.
const KEY = 'cb-ask-coach';
export const coachOn = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
export const setCoach = on => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) {} };
// Both give null when the coach can't be reached. For somebody who isn't allowed in (or logged out) it is switched off again.
const call = async (url, opt) => { const r = await fetch(url, { credentials: 'same-origin', ...opt }); if ([401, 403, 404].includes(r.status)) setCoach(false); return r.ok ? r.json() : null; };
export const coachData = () => call('/api/ask-coach');
export const keepCheck = (id, check) => call('/api/ask-coach/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...check }) });
