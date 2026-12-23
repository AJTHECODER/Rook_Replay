// Adds one to a daily total for the owner's dashboard (see src/dashboard.js). Only the name of the thing is sent.
export function countUse(what) {
  try { fetch('/api/count', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ what }), keepalive: true }).catch(() => {}); } catch (e) {}
}
