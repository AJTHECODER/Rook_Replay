// "Remind me every day": a notification when the daily puzzle is ready (web push, opt-in).
const b64ToBytes = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const post = (url, body) => fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export async function setupReminder(btn, note) {
  if (!btn) return;
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!supported()) {
    btn.hidden = true;
    note.textContent = isIos && !standalone ? 'To get daily reminders on iPhone or iPad, add CheckBlitz to your Home Screen first (Share → Add to Home Screen), then open it from there.' : 'Daily reminders aren’t supported in this browser.';
    return;
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const show = () => {
    btn.hidden = false;
    btn.textContent = sub ? '🔕 Stop daily reminders' : '🔔 Remind me every day';
    note.textContent = sub ? 'You’ll get a notification each evening when the new puzzle is ready.' : Notification.permission === 'denied' ? 'Notifications are blocked for this site. Allow them in your browser settings to get reminders.' : '';
  };
  show();
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      if (sub) { await post('/api/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); sub = null; }
      else {
        if (await Notification.requestPermission() !== 'granted') { show(); return; }
        const { key } = await (await fetch('/api/push/key', { credentials: 'same-origin' })).json();
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
        const r = await post('/api/push/subscribe', sub.toJSON());
        if (!r.ok) { await sub.unsubscribe(); sub = null; note.textContent = 'Couldn’t switch reminders on. Please try again.'; btn.disabled = false; return; }
      }
      show();
    } catch (e) { note.textContent = 'Couldn’t change reminders: ' + (e && e.message ? e.message : e); }
    finally { btn.disabled = false; }
  };
}
