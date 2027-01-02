// The second tap of a double tap, which lands on the button that has just appeared under the finger. The keyboard has no taps.
let lastTap = { t: -1e4 }, changed = -1e4;
// Called when the server's answer has just drawn the buttons anew: an impatient second tap may come only now, and would hit what took the place of the first.
export function justChanged() { changed = performance.now(); }
export function secondTap(e) {
  if (!e.detail) return false;
  const t = performance.now();
  if ((t - lastTap.t < 400 || t - changed < 400) && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) return true;
  lastTap = { t, x: e.clientX, y: e.clientY };
  return false;
}
// A touch somewhere else in between, such as a move on the board, means that the next tap is meant. After a drag Safari doesn't always send a click.
if (typeof document !== 'undefined') document.addEventListener('pointerdown', e => { if (Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) >= 40) lastTap = { t: -1e4 }; }, true);
