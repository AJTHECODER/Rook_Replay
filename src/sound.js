// The one audio output a page uses for its sounds.
// iPhones keep it silent until it is started from a finished tap (pointerup or click; pointerdown is too
// early), and stop it again after a call or when the app was in the background. So every tap wakes it up.
let ctx = null;
export function audioContext() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  return ctx;
}
for (const ev of ['pointerup', 'click', 'keydown']) addEventListener(ev, audioContext, { capture: true, passive: true });
