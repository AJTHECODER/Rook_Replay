// Sending a notification through a browser maker's own message service (web push). The service only sees that something
// was sent: what it says is encrypted for the one browser it goes to (RFC 8291), and signed with this site's key (RFC 8292).
export const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const text = s => new TextEncoder().encode(s);
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
async function hkdf(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}
// p256dh and auth are the browser's keys, as its subscription gives them. `fixed` (salt and key pair) is for the test with the standard's own example.
export async function encryptPush(message, p256dh, auth, fixed) {
  const theirs = unb64u(p256dh);
  const pair = fixed ? fixed.pair : await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const salt = fixed ? fixed.salt : crypto.getRandomValues(new Uint8Array(16));
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, pair.privateKey, 256));
  const secret = await hkdf(shared, unb64u(auth), join(text('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(secret, salt, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(secret, salt, text('Content-Encoding: nonce\0'), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(text(message), new Uint8Array([2])))); // 2: the last (only) part
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}
// Whether these are keys a browser can have given.
export const goodKeys = (p256dh, auth) => { try { const k = unb64u(p256dh); return k.length === 65 && k[0] === 4 && unb64u(auth).length === 16; } catch (e) { return false; } };
