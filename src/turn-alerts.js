// Notifications in this browser: switching "it's your move" on and off (used by play.js and Settings), and what the daily
// puzzle reminder (remind.js) shares with it. A browser has one address for both, so it is given up only when neither is wanted.
const b64ToBytes = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// 'yes'; 'home' = an iPhone or iPad, where only a site opened from the Home Screen can send notifications;
// 'old' = opened from there, but iOS is older than 16.4; 'no' = this browser can't.
export const canNotify = () => (supported() ? 'yes' : !isIos() ? 'no' : isApp() ? 'old' : 'home');
const post = async (url, body) => {
  const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
  return j;
};
const subscription = async () => { const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null; };
// Which notifications this browser gets now: { daily, turns }.
export async function pushState() {
  const sub = supported() && Notification.permission === 'granted' ? await subscription() : null;
  return sub ? post('/api/push/state', { endpoint: sub.endpoint }) : { daily: false, turns: false };
}
async function serverKey() {
  const r = await fetch('/api/push/key', { credentials: 'same-origin' }).catch(() => null), j = r && r.ok ? await r.json().catch(() => null) : null;
  if (!j || !j.key) throw new Error(r ? 'Something went wrong.' : 'No connection.');
  return j.key;
}
// url: /api/push/subscribe (daily puzzle) or /api/push/turns-on. Call it from a tap: browsers ask the player then.
// Returns false if the player said no to the browser's question.
export async function pushOn(url) {
  if (await Notification.requestPermission() !== 'granted') return false;
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready, had = await reg.pushManager.getSubscription();
  const sub = had || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(await serverKey()) });
  try { await post(url, sub.toJSON()); } catch (e) { if (!had) await sub.unsubscribe(); throw e; }
  return true;
}
// url: /api/push/unsubscribe (daily puzzle) or /api/push/turns-off.
export async function pushOff(url) {
  const sub = await subscription();
  if (!sub) return;
  await post(url, { endpoint: sub.endpoint });
  const left = await post('/api/push/state', { endpoint: sub.endpoint });
  if (!left.daily && !left.turns && !left.other) await sub.unsubscribe();
}
export async function turnsOn() { const on = await pushOn('/api/push/turns-on'); if (on) try { localStorage.removeItem(KEY); } catch (e) {} return on; }
export const turnsOff = () => pushOff('/api/push/turns-off');
export const BLOCKED = 'Notifications from CheckBlitz are blocked in this browser. Allow them in the browser’s settings for this site, then try again.';

// ---------------------------------------------------------------- the question next to the board (play.js)
// Asked only in a game, while the player is waiting for a friend. "Not now" is for good: after that it is in Settings.
const KEY = 'cb-turn-alerts';
export async function turnQuestion() {
  const can = canNotify(), on = can === 'yes' && (await pushState()).turns; // asked first: this also gives them back after logging in again
  try { if (localStorage.getItem(KEY) === 'no') return null; } catch (e) {}
  if (can === 'home') return 'home';
  if (can !== 'yes' || Notification.permission === 'denied' || on) return null;
  return 'ask';
}
export const noQuestion = () => { try { localStorage.setItem(KEY, 'no'); } catch (e) {} };
// The player is looking at the game, so a notification about it has done its work.
export async function clearTurn(game) {
  try { const reg = await navigator.serviceWorker.getRegistration(); for (const n of await reg.getNotifications({ tag: 'turn-' + game })) n.close(); } catch (e) {}
}

// ---------------------------------------------------------------- the card in Settings
export async function setupTurnSettings(card, iphoneSteps) {
  const now = card.querySelector('.now'), btn = card.querySelector('.go'), msg = card.querySelector('.msg'), can = canNotify();
  if (can !== 'yes') {
    now.textContent = can === 'home' ? 'On an iPhone or iPad, this only works when CheckBlitz is on your Home Screen. Add it, open it from there, and turn the alerts on here.'
      : can === 'old' ? 'This needs iOS 16.4 or newer. Update your iPhone or iPad in its Settings, under General, then Software Update.' : 'This browser can’t show alerts. Please try Chrome, Firefox, Edge or Safari.';
    btn.hidden = can !== 'home'; btn.textContent = 'Show me how'; btn.disabled = false; btn.onclick = iphoneSteps;
    return;
  }
  let on = false;
  const show = () => { now.innerHTML = on ? '<b>On</b> for this device.' : '<b>Off</b> for this device.'; btn.textContent = on ? 'Turn off' : 'Turn on'; };
  try { on = (await pushState()).turns; } catch (e) { msg.textContent = 'Network problem. Please try again.'; }
  show(); btn.disabled = false;
  btn.onclick = async () => {
    btn.disabled = true; msg.textContent = '';
    if (!on) btn.textContent = 'Turning on…';
    try {
      if (on) { await turnsOff(); on = false; }
      else if (await turnsOn()) on = true;
      else msg.textContent = Notification.permission === 'denied' ? BLOCKED : 'Your browser needs your OK first. Press “Turn on” again and choose “Allow”.';
    } catch (e) { msg.textContent = /fetch|network|load failed/i.test(e.message) ? 'Network problem. Please try again.' : e.message; }
    show(); btn.disabled = false;
  };
}
