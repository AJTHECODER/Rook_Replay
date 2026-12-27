// Logging in with a passkey: the fingerprint, face or screen lock of a phone or computer in place of the password
// (https://www.w3.org/TR/webauthn-3/). A player adds one in Settings, with their password. The device makes two keys that fit
// together and keeps the private one. We only get the public one, which can check a log-in but can't make one. The fingerprint
// or face never leaves the device. Passwords, Google and recovery codes keep working next to it.
// PASSKEYS in wrangler.jsonc is the switch: 'on', or anything else for off. Off hides the buttons and keeps the saved keys.
// The part in the browser is src/passkey-button.js.
const MINUTE = 60000;
const WORKS_FOR = 5 * MINUTE;  // how long the device's window may stay open
const KEYS_EACH = 10;          // passkeys for one account
const STARTS = 60, STARTS_MS = 15 * MINUTE; // log-ins begun from one network that didn't work out (a whole class may share it)
const COOKIE = 'cb_passkey';
const ALGS = { [-7]: { name: 'ECDSA', namedCurve: 'P-256' }, [-257]: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } }; // ES256, and RS256 for Windows Hello
const PRESENT = 1, VERIFIED = 4, HAS_KEY = 64; // flags the device sets: someone was there, it was the owner, a new key comes along

export const passkeysOn = env => env.PASSKEYS === 'on';

const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
function decode(text, most) {
  if (typeof text !== 'string' || !text || text.length > most || !/^[A-Za-z0-9_-]+$/.test(text)) throw new Error('not base64url');
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}
const hash = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? new TextEncoder().encode(data) : data));
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// Browsers give an ES256 signature as two numbers in DER; WebCrypto wants them side by side, 32 bytes each.
export function rawSignature(der) {
  let at = 2;
  const number = () => {
    if (der[at] !== 2) throw new Error('bad signature');
    const n = der[at + 1], from = at + 2;
    at = from + n;
    let v = der.slice(from, at);
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    if (!v.length || v.length > 32) throw new Error('bad signature');
    const out = new Uint8Array(32); out.set(v, 32 - v.length);
    return out;
  };
  if (der[0] !== 0x30 || der[1] !== der.length - 2) throw new Error('bad signature');
  const r = number(), s = number();
  if (at !== der.length) throw new Error('bad signature');
  return new Uint8Array([...r, ...s]);
}
const importKey = (spki, alg) => crypto.subtle.importKey('spki', spki, ALGS[alg], false, ['verify']);
// What the browser says happened: the right kind of step, for our question, on our own page and not inside someone else's.
function checkClient(bytes, type, challenge, origin) {
  const c = JSON.parse(new TextDecoder().decode(bytes));
  if (c.type !== type || c.challenge !== challenge || c.origin !== origin || c.crossOrigin === true) throw new Error('not for this page');
}
// What the device says: for our address, with its owner there.
async function checkDevice(auth, host, flags) {
  if (auth.length < 37 || !same(auth.slice(0, 32), await hash(host)) || (auth[32] & flags) !== flags) throw new Error('not checked by the device');
  return new DataView(auth.buffer, auth.byteOffset).getUint32(33); // how often the key was used, or always 0
}

// A name for the list in Settings, from what the browser says about itself.
export function deviceName(agent) {
  const a = String(agent || '');
  return /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android device' : /CrOS/.test(a) ? 'Chromebook'
    : /Windows/.test(a) ? 'Windows computer' : /Macintosh/.test(a) ? 'Mac' : /Linux/.test(a) ? 'Linux computer' : 'Passkey';
}

let ready = false;
async function ensure(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL, uses INTEGER NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, last_used_at INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_passkeys_user ON passkeys(user_id)'),
    // Each question for a device works once. user_id: who is adding a passkey, or 0 for a log-in.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS passkey_asks (ask_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, until INTEGER NOT NULL)'),
  ]);
  ready = true;
}

const AGAIN = 'That didn’t work. Please press the passkey button again.';
const UNKNOWN = 'That passkey doesn’t belong to a CheckBlitz account any more. Log in with your password, and add a new one in Settings.';

// tools: what this shares with worker.js.
export function passkeys({ now, json, err, readJson, shortHash, randomBytes, getCookie, currentUser, confirmPassword, countTry, uncount, networkOf, logIn, ensureNotices, NO_PASSWORD }) {
  const handleOf = async userId => encode(await hash('passkey-player:' + userId)); // the player's number for the device: no name in it
  // A new question. Only the browser that asked can answer it: the cookie has to fit too.
  async function ask(env, userId) {
    const challenge = encode(randomBytes(32)), t = now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM passkey_asks WHERE until < ?').bind(t),
      env.DB.prepare('INSERT INTO passkey_asks (ask_hash, user_id, until) VALUES (?, ?, ?)').bind(encode(await hash(challenge)), userId, t + WORKS_FOR),
    ]);
    return { challenge, headers: { 'set-cookie': `${COOKIE}=${challenge}; Path=/api/passkey; HttpOnly; Secure; SameSite=Strict; Max-Age=${WORKS_FOR / 1000}` } };
  }
  // The question this browser was asked, used up in the same step. Null if there is none.
  async function asked(request, env, userId) {
    const challenge = getCookie(request, COOKIE);
    if (!challenge) return null;
    const used = await env.DB.prepare('DELETE FROM passkey_asks WHERE ask_hash = ? AND user_id = ? AND until > ? RETURNING until').bind(encode(await hash(challenge)), userId, now()).first();
    return used ? challenge : null;
  }
  const notice = (env, userId, title, body) => env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) VALUES (?, 'passkey', ?, ?, ?)").bind(userId, title, body, now());

  // ---------------------------------------------------------- the log-in page
  async function startLogin(request, env) {
    const t = now(), key = 'pk:' + await shortHash('passkey:' + networkOf(request));
    if ((await countTry(env, [key], t, STARTS_MS))[0] > STARTS) { await uncount(env, [key], t); return err('Too many attempts. Try again in a few minutes.', 429); }
    const { challenge, headers } = await ask(env, 0);
    return json({ challenge, rpId: new URL(request.url).hostname }, 200, headers);
  }
  async function login(request, env) {
    const b = await readJson(request), { origin, hostname } = new URL(request.url);
    const challenge = await asked(request, env, 0);
    if (!challenge) return err(AGAIN, 403);
    let id, client, auth, signature;
    try {
      id = encode(decode(b.id, 1400)); client = decode(b.client, 4000); auth = decode(b.auth, 4000); signature = decode(b.signature, 2000);
      checkClient(client, 'webauthn.get', challenge, origin);
    } catch (e) { return err(AGAIN, 403); }
    const k = await env.DB.prepare('SELECT k.public_key, k.alg, k.uses, u.id, u.username, u.role, u.disabled FROM passkeys k JOIN users u ON u.id = k.user_id WHERE k.id = ?').bind(id).first();
    if (!k) return json({ error: UNKNOWN, unknown: true }, 403);
    let uses;
    try {
      uses = await checkDevice(auth, hostname, PRESENT | VERIFIED);
      if (b.player && b.player !== await handleOf(k.id)) throw new Error('another player');
      const how = k.alg === -7 ? { name: 'ECDSA', hash: 'SHA-256' } : ALGS[k.alg], signed = new Uint8Array([...auth, ...await hash(client)]);
      if (!(await crypto.subtle.verify(how, await importKey(decode(k.public_key, 4000), k.alg), k.alg === -7 ? rawSignature(signature) : signature, signed))) throw new Error('wrong signature');
    } catch (e) { return err(AGAIN, 403); }
    if (k.disabled) return err('This account has been disabled.', 403);
    // A device that counts goes up each time. If it doesn't, someone may have copied the key.
    const counted = await env.DB.prepare('UPDATE passkeys SET uses = ?1, last_used_at = ?2 WHERE id = ?3 AND (uses < ?1 OR (uses = 0 AND ?1 = 0))').bind(uses, now(), id).run();
    if (!counted.meta.changes) return err(AGAIN, 403);
    const net = 'pk:' + await shortHash('passkey:' + networkOf(request)); // it worked, so one start less is counted
    await env.DB.prepare('DELETE FROM recover_log WHERE rowid = (SELECT MAX(rowid) FROM recover_log WHERE k = ?)').bind(net).run();
    return logIn(request, env, k);
  }

  // ---------------------------------------------------------- Settings
  async function mine(env, user) {
    const [{ results }, u] = await Promise.all([
      env.DB.prepare('SELECT id, name, created_at AS added, last_used_at AS used FROM passkeys WHERE user_id = ? ORDER BY created_at').bind(user.id).all(),
      env.DB.prepare('SELECT password_hash != ? AS password FROM users WHERE id = ?').bind(NO_PASSWORD, user.id).first(),
    ]);
    return json({ on: true, keys: results, password: !!u.password });
  }
  const password = (env, user, b) => confirmPassword(env, user.id, String(b.password || ''), 'That password is not right.');
  const FULL = `You already have ${KEYS_EACH} passkeys, and that is the most. Remove one first.`;
  // The password is asked for, so nobody can give themselves a way in on a device that was left logged in.
  async function startAdd(request, env, user) {
    const wrong = await password(env, user, await readJson(request));
    if (wrong) return wrong;
    const { results } = await env.DB.prepare('SELECT id FROM passkeys WHERE user_id = ?').bind(user.id).all();
    if (results.length >= KEYS_EACH) return err(FULL, 409);
    const { challenge, headers } = await ask(env, user.id);
    return json({ challenge, rpId: new URL(request.url).hostname, player: await handleOf(user.id), username: user.username, algs: Object.keys(ALGS).map(Number).sort((a, b) => b - a), have: results.map(r => r.id) }, 200, headers);
  }
  async function add(request, env, user) {
    const b = await readJson(request), { origin, hostname } = new URL(request.url);
    const challenge = await asked(request, env, user.id);
    if (!challenge) return err(AGAIN, 403);
    let id, uses, key;
    try {
      checkClient(decode(b.client, 4000), 'webauthn.create', challenge, origin);
      const auth = decode(b.auth, 8000);
      uses = await checkDevice(auth, hostname, PRESENT | VERIFIED | HAS_KEY);
      const n = auth[53] * 256 + auth[54]; // after 37 bytes and the 16 of the device's make: how long the key's name is, and the name
      if (!n || n > 1023 || auth.length < 55 + n) throw new Error('no key');
      id = encode(auth.slice(55, 55 + n));
      if (!Object.hasOwn(ALGS, b.alg)) throw new Error('unknown kind of key');
      key = decode(b.key, 4000);
      await importKey(key, b.alg);
    } catch (e) { return err(AGAIN, 403); }
    await ensureNotices(env);
    const t = now(), name = deviceName(request.headers.get('user-agent'));
    const made = await env.DB.prepare('INSERT OR IGNORE INTO passkeys (id, user_id, public_key, alg, uses, name, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT COUNT(*) FROM passkeys WHERE user_id = ?2) < ?8')
      .bind(id, user.id, encode(key), Number(b.alg), uses, name, t, KEYS_EACH).run();
    if (!made.meta.changes) return err('This passkey could not be added. Please try again.', 409);
    await notice(env, user.id, 'You can now log in with a passkey', 'If you didn’t add one, remove it in Settings and change your password.').run();
    return json({ ok: true });
  }
  async function remove(request, env, user) {
    const b = await readJson(request), wrong = await password(env, user, b);
    if (wrong) return wrong;
    await ensureNotices(env);
    const gone = await env.DB.prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ?').bind(String(b.id || ''), user.id).run();
    if (gone.meta.changes) await notice(env, user.id, 'A passkey was removed from your account', 'If that wasn’t you, change your password in Settings.').run();
    return json({ ok: true });
  }

  // Everything under /api/passkey.
  return async function passkeyApi(request, env, path) {
    const what = path.slice('/api/passkey'.length), post = request.method === 'POST', gone = () => err('Not found.', 404);
    if (what === '' && !post) return json({ on: passkeysOn(env) }); // for the log-in page
    if (!passkeysOn(env)) return what === '/mine' && !post ? json({ on: false }) : gone();
    const act = post ? { '/start': startLogin, '/login': login, '/new': startAdd, '/add': add, '/remove': remove }[what] : what === '/mine' ? (request, env, user) => mine(env, user) : null;
    if (!act) return gone();
    await ensure(env);
    if (act === startLogin || act === login) return act(request, env);
    const user = await currentUser(request, env);
    return user ? act(request, env, user) : err('Not logged in.', 401);
  };
}
