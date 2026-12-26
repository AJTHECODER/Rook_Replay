// Checks a "Sign in with Google" answer: a token signed by Google that says which Google account was used.
// https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const SKEW = 5 * 60000; // clocks differ a little

const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const part = s => JSON.parse(new TextDecoder().decode(bytes(s)));

// Google's public keys, kept for as long as Google says. A key that isn't among them may be new: asked for again, once a minute at most.
let kept = { keys: [], until: 0, asked: 0 };
async function publicKey(kid, t) {
  const find = () => kept.keys.find(k => k.kid === kid);
  if (t < kept.until && (find() || t - kept.asked < 60000)) return find();
  const r = await fetch(CERTS);
  if (!r.ok) throw new Error('Google’s keys answered ' + r.status);
  const age = +((r.headers.get('cache-control') || '').match(/max-age=(\d+)/) || [])[1] || 300;
  kept = { keys: (await r.json()).keys || [], until: t + age * 1000, asked: t };
  return find();
}
// Gives { sub, iat }, or null for a token that isn't good. Throws when Google's keys can't be fetched. The email address
// and the name in the token are not looked at. testKeys: only set by the automatic tests, which can't sign in at Google.
export async function readGoogleToken(token, { clientId, nonce, t = Date.now(), testKeys }) {
  const pieces = String(token || '').split('.');
  if (!clientId || !nonce || pieces.length !== 3 || token.length > 5000) return null;
  let head, body, signature;
  try { head = part(pieces[0]); body = part(pieces[1]); signature = bytes(pieces[2]); } catch (e) { return null; }
  if (!head || !body || head.alg !== 'RS256') return null;
  // Everything that can be seen without the key first, so a made-up token doesn't cost a question to Google.
  if (!ISSUERS.includes(body.iss) || body.aud !== clientId || body.nonce !== nonce) return null;
  if (!(body.exp * 1000 > t) || !(body.iat * 1000 < t + SKEW) || typeof body.sub !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(body.sub)) return null;
  const jwk = testKeys ? testKeys.find(k => k.kid === head.kid) : await publicKey(head.kid, t);
  if (!jwk || jwk.kty !== 'RSA') return null;
  const how = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e }, how, false, ['verify']);
  if (!(await crypto.subtle.verify(how, key, signature, new TextEncoder().encode(pieces[0] + '.' + pieces[1])))) return null;
  return { sub: body.sub, iat: body.iat * 1000 };
}
