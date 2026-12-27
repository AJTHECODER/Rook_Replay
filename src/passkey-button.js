// Passkeys in the browser, on the log-in page and in Settings: asks the device, and gives its answer to src/passkeys.js.
const encode = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
const decode = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const canUse = () => !!(window.PublicKeyCredential && navigator.credentials);
export const canAdd = () => canUse() && !!window.AuthenticatorAttestationResponse && 'getPublicKey' in AuthenticatorAttestationResponse.prototype;
const NETWORK = 'Network problem. Please try again.';
const send = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });

// Should the log-in page show its button?
export async function passkeyLogin() {
  if (!canUse()) return false;
  try { return !!(await (await fetch('/api/passkey', { credentials: 'same-origin' })).json()).on; } catch (e) { return false; }
}
// Lets the player pick a passkey. Gives { answer } for /api/passkey/login, or { error }.
export async function usePasskey() {
  let ask;
  try {
    const r = await send('/api/passkey/start', {});
    ask = await r.json();
    if (!r.ok) return { error: ask.error };
  } catch (e) { return { error: NETWORK }; }
  try {
    const c = await navigator.credentials.get({ publicKey: { challenge: decode(ask.challenge), rpId: ask.rpId, userVerification: 'required', timeout: 240000 } });
    const r = c.response;
    return { answer: { id: encode(c.rawId), client: encode(r.clientDataJSON), auth: encode(r.authenticatorData), signature: encode(r.signature), player: r.userHandle ? encode(r.userHandle) : undefined } };
  } catch (e) { return { error: 'No passkey was used. Try again, or log in with your password and add one in Settings.' }; } // closed, too late, or there is none: browsers don't say which
}
// A passkey that was removed here: browsers that know how stop offering it.
export function forget(id) {
  try { PublicKeyCredential.signalUnknownCredential({ rpId: location.hostname, credentialId: id }).catch(() => {}); } catch (e) {}
}
// Makes a passkey with what /api/passkey/new answered. Gives what went wrong, or ''.
export async function makePasskey(ask) {
  let c;
  try {
    c = await navigator.credentials.create({ publicKey: {
      challenge: decode(ask.challenge), rp: { id: ask.rpId, name: 'CheckBlitz' }, user: { id: decode(ask.player), name: ask.username, displayName: ask.username },
      pubKeyCredParams: ask.algs.map(alg => ({ type: 'public-key', alg })), excludeCredentials: ask.have.map(id => ({ type: 'public-key', id: decode(id) })),
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 240000,
    } });
  } catch (e) {
    return e.name === 'InvalidStateError' ? 'This device already has a passkey for your account.' : 'No passkey was made. Your device needs a fingerprint, face or screen lock that is switched on. Then try again.';
  }
  try {
    const r = c.response, key = r.getPublicKey();
    if (!key) return 'This kind of passkey doesn’t work here. Please try another device.';
    const a = await send('/api/passkey/add', { client: encode(r.clientDataJSON), auth: encode(r.getAuthenticatorData()), key: encode(key), alg: r.getPublicKeyAlgorithm() });
    if (a.ok) return '';
    forget(c.id);
    return (await a.json()).error;
  } catch (e) { return NETWORK; }
}
