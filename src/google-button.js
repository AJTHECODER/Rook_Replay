// Google's own "Sign in with Google" button, on the log-in page and in Settings. Google's script is only loaded when
// the button is switched on (GOOGLE_CLIENT_ID in wrangler.jsonc).
let info = null, got = null;
// Asks the site whether the button is on: { clientId, nonce, linked, password }, or null.
export async function googleInfo() {
  try {
    const r = await fetch('/api/google', { credentials: 'same-origin', cache: 'no-store' });
    const j = r.ok ? await r.json() : {};
    return info = j.clientId ? j : null;
  } catch (e) { return null; }
}
let script = null;
const load = () => script ||= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client?hl=' + encodeURIComponent(document.documentElement.lang || 'en');
  s.async = true; s.onload = ok; s.onerror = no;
  document.head.append(s);
});
// Draws the button in `box`; `then` gets Google's token after the player picked an account. False if Google's script doesn't come.
export async function googleButton(box, text, then) {
  try {
    await load();
    const g = window.google.accounts.id;
    if (!got) g.initialize({ client_id: info.clientId, nonce: info.nonce, callback: r => got(r.credential) });
    got = then;
    box.textContent = '';
    box.style.colorScheme = 'light'; // or a white block shows around it on a dark page
    g.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular', logo_alignment: 'center', text, locale: document.documentElement.lang || 'en', width: Math.max(200, Math.min(400, Math.floor(box.clientWidth))) });
    return true;
  } catch (e) { return false; }
}
