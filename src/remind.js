// "Remind me every day": a notification when the daily puzzle is ready (web push, opt-in).
import { canNotify, pushOff, pushOn, pushState } from './turn-alerts.js';

export async function setupReminder(btn, note) {
  if (!btn) return;
  const can = canNotify();
  if (can !== 'yes') {
    btn.hidden = true;
    note.textContent = can === 'home' ? 'To get daily reminders on iPhone or iPad, add CheckBlitz to your Home Screen first (Share → Add to Home Screen), then open it from there.' : 'Daily reminders aren’t supported in this browser.';
    return;
  }
  let on = (await pushState()).daily;
  const show = () => {
    btn.hidden = false;
    btn.textContent = on ? '🔕 Stop daily reminders' : '🔔 Remind me every day';
    note.textContent = on ? 'You’ll get a notification each evening when the new puzzle is ready.' : Notification.permission === 'denied' ? 'Notifications are blocked for this site. Allow them in your browser settings to get reminders.' : '';
  };
  show();
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      if (on) { await pushOff('/api/push/unsubscribe'); on = false; } else on = await pushOn('/api/push/subscribe');
      show();
    } catch (e) { note.textContent = 'Couldn’t change reminders: ' + (e && e.message ? e.message : e); }
    finally { btn.disabled = false; }
  };
}
