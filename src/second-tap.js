// The second tap of a double tap, which lands on the button that has just appeared under the finger. The keyboard has no taps.
let lastTap = { t: -1e4 };
export function secondTap(e) {
  if (!e.detail) return false;
  const t = performance.now();
  if (t - lastTap.t < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) return true;
  lastTap = { t, x: e.clientX, y: e.clientY };
  return false;
}
