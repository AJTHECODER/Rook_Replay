// The private test page. Only admins, and people who opened its secret address and then typed the passcode, get anything from here: the
// page, Spark's file and the box for reports are all checked on the server, each time. The address is /beta/ and twelve letters and
// digits by chance, made here and kept in the database; the passcode is chosen on /admin and kept as a hash. Neither is ever in this
// repository, which everyone can read. For anyone else each of these addresses, and /beta itself, is an ordinary "page not found".
// Games on the page are never sent here, so nothing on it is rated or saved to an account; only a report has a game with it.
// Don't name this page in anything the public pages contain (the menu, robots.txt, the sitemap, the list in src/music.js).
import { Chess, normalizeMove } from 'chessops/chess';
import { parseUci } from 'chessops/util';
import { makeSanAndPlay } from 'chessops/san';
import { UPDATES, STAGES } from './beta-updates.js';

const TABLES = [
  'CREATE TABLE IF NOT EXISTS beta_settings (id INTEGER PRIMARY KEY CHECK (id = 1), address TEXT NOT NULL, pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL, secret TEXT NOT NULL, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS beta_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, user_id INTEGER, name TEXT, message TEXT NOT NULL, game TEXT, ua TEXT, net TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, about TEXT)',
  'CREATE TABLE IF NOT EXISTS beta_updates (id TEXT PRIMARY KEY, stage TEXT NOT NULL, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS beta_expected (hash TEXT PRIMARY KEY, until INTEGER NOT NULL)',
];
export const BETA_PATH = /^\/beta(\.html)?(\/.*)?$/i;
const DAY = 86400000;
// The two cookies: "door" after the secret address (time to type the passcode), "pass" after the passcode.
const COOKIES = { door: ['cb_beta_door', 3600000], pass: ['cb_beta', 30 * DAY] };
const ADDRESS_TRIES = 10, TRIES = 5, TRIES_MS = 15 * 60000, REPORTS_A_DAY = 30, MOVES = 1000;
const SPARK = 'beta:spark', LAST = 'beta:last-spark', SPARK_MOST = 8e6; // the keys in the KV store (the file, and the one before it), and the most bytes

// No letters and digits that look alike, in groups of four, so it can be typed. 31 to the power of 12: far too many to try them all.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', ADDRESS = /^\/beta\/([a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4})$/;
const newAddress = () => { let a = ''; while (a.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && a.length < 12) a += LETTERS[b % 31]; return a.match(/.{4}/g).join('-'); };

// Zenorite (called Spark before, as it still is in the code) isn't in the list of updates: it is a file of its own and can't be put on the public site with a button.
const SPARK_CARD = { id: 'spark', name: '⚡ Zenorite', text: 'Play against our own chess engine. These games are unrated and not saved.' };
const NAMES = { spark: 'Zenorite', page: 'The Beta page', ...Object.fromEntries(UPDATES.map(u => [u.id, u.name])) };

let ready = false;
const text = (v, most) => String(v == null ? '' : v).trim().slice(0, most);

// The game as people write it, as far as its moves can be played. A move that can't be is kept too: that is the kind of thing a report is about.
export function gameText(moves) {
  const pos = Chess.default(), out = []; let bad = null;
  for (const [i, uci] of moves.entries()) {
    const m = parseUci(uci), n = m && normalizeMove(pos, m);
    if (!n || !pos.isLegal(n)) { bad = uci; break; }
    out.push((i % 2 ? '' : `${i / 2 + 1}. `) + makeSanAndPlay(pos, n));
  }
  return { text: out.join(' '), bad };
}
// Only what the page sends, each part cut to size. Null: no game.
export function cleanGame(g) {
  if (!g || typeof g !== 'object' || !Array.isArray(g.moves) || !g.moves.length) return null;
  const moves = g.moves.slice(0, MOVES).map(m => text(m, 5)).filter(m => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m));
  return { moves, side: g.side === 'black' ? 'black' : 'white', level: Math.max(0, Math.min(4000, parseInt(g.level, 10) || 0)), style: text(g.style, 20), seconds: Math.max(0, Math.min(60, Number(g.seconds) || 0)), result: text(g.result, 120), trouble: text(g.trouble, 300), engine: text(g.engine, 80) };
}

// t: the parts of src/worker.js that this needs.
export function beta(t) {
  const { now, json, err, readJson, currentUser, getCookie, hashPassword, checkPassword, countTry, uncount, networkOf, shortHash, randomKey, safeEqual, page, isolate, nothingHere } = t;
  const ensure = async env => { if (ready) return; await env.DB.batch(TABLES.map(s => env.DB.prepare(s)));
    try { await env.DB.prepare('ALTER TABLE beta_reports ADD COLUMN about TEXT').run(); } catch (e) { /* already there */ }
    ready = true; };
  const settings = async env => { await ensure(env); return env.DB.prepare('SELECT * FROM beta_settings WHERE id = 1').first(); };

  // A cookie says until when it is good, signed with a secret that is new with each address and passcode: a new one of either, or none, ends them all.
  const bytes = s => new TextEncoder().encode(s);
  async function sign(secret, kind, until) {
    const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(kind + ':' + until))), b => b.toString(16).padStart(2, '0')).join('');
  }
  async function has(request, s, kind) {
    const [, until, mark] = (getCookie(request, COOKIES[kind][0]) || '').match(/^(\d{13})\.([0-9a-f]{64})$/) || [];
    return !!until && +until > now() && safeEqual(bytes(mark), bytes(await sign(s.secret, kind, until)));
  }
  async function cookie(s, kind) {
    const [name, ms] = COOKIES[kind], until = String(now() + ms);
    return `${name}=${until}.${await sign(s.secret, kind, until)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ms / 1000}`;
  }
  // allowed: may see the page. door: came by the secret address, so may type the passcode.
  async function access(request, env) {
    const user = await currentUser(request, env);
    if (user && user.role === 'admin') return { user, allowed: true, door: true };
    const s = await settings(env);
    const allowed = !!s && await has(request, s, 'pass');
    return { user, s, allowed, door: allowed || !!s && await has(request, s, 'door') };
  }

  // Never kept by the browser or by the site's service worker, and not for search engines.
  function hidden(res) {
    const r = new Response(res.body, res), h = r.headers;
    h.set('X-Robots-Tag', 'noindex, nofollow'); h.set('Referrer-Policy', 'same-origin'); h.set('cache-control', 'private, no-store');
    h.set('x-public-page', '1'); h.delete('x-page-version'); h.delete('etag');
    return r;
  }
  async function show(request, env, path) {
    path = path.toLowerCase(); // phones like to begin with a capital letter
    if (request.method !== 'GET' && request.method !== 'HEAD') return nothingHere(request);
    const { allowed, door } = await access(request, env), [, address] = path.match(ADDRESS) || [];
    if (address && request.method === 'GET') { const s = await opens(request, env, address); return s ? letIn(s) : nothingHere(request); }
    if (path === '/beta' && door) return hidden(await page(env, request, allowed ? '/beta' : '/beta-lock'));
    if (path === '/beta/spark' && allowed) return hidden(await page(env, request, '/beta-spark'));
    return allowed && path === '/beta/spark.js' ? sparkFile(request, env) : nothingHere(request);
  }
  // The settings if this is the secret address, or null. Wrong ones are counted for each network, before they are looked at, so many
  // at the same moment don't get past the limit. After too many even the right one is "not found" for a while: anything else would
  // tell a guesser something.
  async function opens(request, env, address) {
    const s = await settings(env); if (!s) return null;
    const at = now(), key = 'b:' + await shortHash('beta address:' + networkOf(request)), [tries] = await countTry(env, [key], at, TRIES_MS);
    const right = safeEqual(bytes(address), bytes(s.address));
    if (tries > ADDRESS_TRIES || right) await uncount(env, [key], at); // a try that is turned away doesn't make the wait longer
    return right && tries <= ADDRESS_TRIES ? s : null;
  }
  // On to /beta, where the passcode is typed: so the secret address isn't what stands on the screen, and doesn't get into the visitor
  // numbers, the error list or other sites.
  const letIn = async s => new Response(null, { status: 302, headers: { location: '/beta', 'set-cookie': await cookie(s, 'door'), 'cache-control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' } });
  async function sparkFile(request, env) {
    const { value, metadata } = env.BACKUPS ? await env.BACKUPS.getWithMetadata(SPARK, 'stream') : {};
    if (!value) return hidden(new Response('Not here yet.', { status: 404 }));
    const etag = `"${metadata.at}"`, headers = { 'content-type': 'text/javascript; charset=utf-8', etag, 'cache-control': 'private, no-cache', 'X-Robots-Tag': 'noindex, nofollow' };
    // The browser may keep it, but asks each time, so a closed page gives no file and a new file comes at once.
    const same = (request.headers.get('if-none-match') || '').replace(/^W\//, '') === etag;
    if (same) await value.cancel();
    return isolate(new Response(same ? null : value, { status: same ? 304 : 200, headers }));
  }

  // ---------------------------------------------------------------- the updates (src/beta-updates.js)
  async function stages(env) {
    await ensure(env);
    const { results } = await env.DB.prepare('SELECT id, stage FROM beta_updates').all(), at = Object.fromEntries(results.map(r => [r.id, r.stage]));
    return UPDATES.map(u => ({ ...u, stage: STAGES.includes(at[u.id]) ? at[u.id] : 'testers' }));
  }
  async function home(env, user) {
    const spark = await sparkInfo(env), list = (await stages(env)).filter(u => u.stage === 'testers');
    return json({ name: user ? user.username : null, spark, updates: [{ ...SPARK_CARD, start: spark ? '/beta/spark' : null }, ...list.map(({ id, name, text, start, account }) => ({ id, name, text, start, account }))] });
  }
  // Is this one of an update's addresses, or a public page that leads to one? Then what the site would answer goes through here.
  const touches = path => UPDATES.some(u => u.paths.test(path) || u.on.includes(path.replace(/\.html$|\/$/, '')));
  // What any other address of the API answers that doesn't exist.
  const unknown = user => (user ? err('Not found.', 404) : err('Not logged in.', 401));
  async function gate(request, env, path, answer) {
    const list = await stages(env).catch(() => UPDATES.map(u => ({ ...u, stage: 'testers' }))), u = list.find(x => x.paths.test(path));
    if (!u) return cards(await answer(), list);
    if (u.stage === 'everyone') return answer();
    const { user, allowed } = await access(request, env);
    if (!allowed || (u.stage === 'off' && !(user && user.role === 'admin'))) return path.startsWith('/api/') ? unknown(user) : nothingHere(request);
    return bar(await answer(), u);
  }
  const isPage = res => res.status === 200 && /^text\/html/.test(res.headers.get('content-type') || '');
  // Says on the update's own page that it is being tried, and leads back.
  async function bar(res, u) {
    if (!isPage(res)) return res;
    const html = `<div style="padding:10px 16px;text-align:center;background:var(--panel2);font:16px/1.5 var(--body)"><b>Beta:</b> you are trying “${u.name}”. <a href="/beta?about=${u.id}#report">Report a problem</a> · <a href="/beta">All new things</a></div>`;
    return hidden(new Response((await res.text()).replace(/<main[ >]/, m => html + m), res));
  }
  // Takes the ways to updates that aren't for everyone out of a public page.
  async function cards(res, list) {
    if (!isPage(res)) return res;
    let html = await res.text(), open = '';
    for (const u of list) {
      if (u.stage === 'everyone') open += '.' + u.id;
      else html = html.replace(new RegExp(`<!--update:${u.id}-->[^]*?<!--/update:${u.id}-->`, 'g'), '');
    }
    const r = new Response(html, res), version = r.headers.get('x-page-version');
    r.headers.delete('etag'); if (version) r.headers.set('x-page-version', version + open); // another version, so a kept copy is replaced
    return r;
  }

  async function api(request, env, path) {
    const post = request.method === 'POST';
    if (path === '/api/beta/expected' && post) return expected(request, env);
    const a = await access(request, env);
    if (!a.door) return unknown(a.user);
    if (path === '/api/beta/enter' && post) return a.user && a.user.role === 'admin' ? json({ ok: true }) : enter(request, env, a.s);
    if (!a.allowed) return err('Please type the passcode again.', 403);
    if (path === '/api/beta' && !post) return home(env, a.user);
    if (path === '/api/beta/report' && post) return report(request, env, a.user);
    return err('Not found.', 404);
  }
  async function enter(request, env, s) {
    const pass = text((await readJson(request)).passcode, 200), at = now(), key = 'b:' + await shortHash('beta pass:' + networkOf(request));
    // Counted before the passcode is looked at, so many tries at the same moment don't get past the limit. A try that is turned
    // away doesn't count: the wait ends however often somebody presses the button.
    const [tries] = await countTry(env, [key], at, TRIES_MS);
    if (tries > TRIES) { await uncount(env, [key], at); return err('Too many wrong tries. Please wait 15 minutes and try again.', 429); }
    if (!await checkPassword(pass, s.pass_hash, s.pass_salt)) return err(tries === TRIES ? 'That’s not the passcode. Please wait 15 minutes before the next try.' : 'That’s not the passcode.', 403);
    await uncount(env, [key], at);
    return json({ ok: true }, 200, { 'set-cookie': await cookie(s, 'pass') });
  }
  async function report(request, env, user) {
    const b = await readJson(request), message = String(b.message || '').trim(), at = now(), net = await shortHash('beta:' + networkOf(request));
    if (message.length < 3) return err('Please write what went wrong.');
    if (message.length > 3000) return err('Please keep your message under 3,000 characters.');
    const game = cleanGame(b.game);
    const r = await env.DB.prepare('INSERT INTO beta_reports (t, user_id, name, message, game, ua, net, about) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?10 WHERE (SELECT COUNT(*) FROM beta_reports WHERE net = ?7 AND t > ?8) < ?9')
      .bind(at, user ? user.id : null, user ? null : text(b.name, 40) || null, message, game && JSON.stringify(game), text(request.headers.get('user-agent'), 200), net, at - DAY, REPORTS_A_DAY, NAMES[b.about] ? b.about : null).run();
    return r.meta.changes ? json({ ok: true }) : err('You’ve sent a lot of reports today. Please try again tomorrow.', 429);
  }

  // ---------------------------------------------------------------- the part on /admin; the worker has checked that it is an admin
  async function sparkInfo(env) {
    if (!env.BACKUPS) return null;
    const { keys } = await env.BACKUPS.list({ prefix: SPARK });
    return keys.length ? keys[0].metadata : null;
  }
  async function overview(env) {
    const s = await settings(env);
    const { results } = await env.DB.prepare('SELECT r.id, r.t, r.about, r.name, r.message, r.game, r.ua, r.done, u.username FROM beta_reports r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.done, r.t DESC LIMIT 100').all();
    const reports = results.map(r => { const game = r.game && JSON.parse(r.game); return { ...r, about: NAMES[r.about] || null, game: game && { ...game, ...gameText(game.moves) } }; });
    const last = env.BACKUPS && (await env.BACKUPS.list({ prefix: LAST })).keys[0];
    return json({ last: last ? last.metadata : null, address: s ? s.address : null, since: s ? s.t : null, updates: (await stages(env)).map(({ id, name, start, stage }) => ({ id, name, start, stage })), spark: await sparkInfo(env), reports, open: reports.filter(r => !r.done).length });
  }
  async function admin(request, env, path) {
    await ensure(env);
    if (path === '/api/admin/beta' && request.method === 'GET') return overview(env);
    if (request.method !== 'POST') return err('Not found.', 404);
    if (path === '/api/admin/beta/spark') return putSpark(request, env);
    if (path !== '/api/admin/beta') return err('Not found.', 404);
    const b = await readJson(request), id = parseInt(b.id, 10);
    if (b.action === 'passcode') {
      const pass = String(b.passcode || '').trim();
      if (pass.length < 8) return err('Please make the passcode at least 8 characters.');
      if (pass.length > 200) return err('Please keep the passcode under 200 characters.');
      if (/^(.)\1+$|^(12345678|password|passcode|checkblitz)\d*$/i.test(pass)) return err('That passcode is too easy to guess. Please pick another one.');
      const { hash, salt } = await hashPassword(pass);
      // The address stays as it is; the first passcode makes one.
      await env.DB.prepare('INSERT INTO beta_settings (id, address, pass_hash, pass_salt, secret, t) VALUES (1, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET pass_hash = excluded.pass_hash, pass_salt = excluded.pass_salt, secret = excluded.secret, t = excluded.t').bind(newAddress(), hash, salt, randomKey(), now()).run();
    } else if (b.action === 'new') {
      const r = await env.DB.prepare('UPDATE beta_settings SET address = ?, secret = ?, t = ?').bind(newAddress(), randomKey(), now()).run();
      if (!r.meta.changes) return err('Choose a passcode first.');
    } else if (b.action === 'off') await env.DB.prepare('DELETE FROM beta_settings').run();
    else if (b.action === 'remove') { if (!await move(env, SPARK, LAST)) return err('There is no file to remove.'); }
    else if (b.action === 'back') { if (await sparkInfo(env) || !await move(env, LAST, SPARK)) return err('There is no file to put back.'); }
    else if (b.action === 'stage') {
      if (!UPDATES.some(u => u.id === b.update) || !STAGES.includes(b.stage)) return err('Bad action.');
      await env.DB.prepare('INSERT OR REPLACE INTO beta_updates (id, stage, t) VALUES (?, ?, ?)').bind(b.update, b.stage, now()).run();
    }
    else if (b.action === 'done') await env.DB.prepare('UPDATE beta_reports SET done = 1 WHERE id = ?').bind(id).run();
    else if (b.action === 'delete') await env.DB.prepare('DELETE FROM beta_reports WHERE id = ?').bind(id).run();
    else return err('Bad action.');
    return overview(env);
  }
  // Spark's file is kept here and not in the repository: everyone can read that.
  async function putSpark(request, env) {
    if (!env.BACKUPS) return err('The store for files is not connected.', 503);
    if (!/^application\/octet-stream/.test(request.headers.get('content-type') || '')) return err('Bad file.');
    const file = await request.arrayBuffer();
    if (file.byteLength < 100 || file.byteLength > SPARK_MOST) return err('That doesn’t look like Zenorite’s file. It should be engine.js.');
    if (new Uint8Array(file, 0, 2).join() === '80,75') return err('That’s a zip. Please unzip it first, then choose engine.js.');
    await keep(env, file, await hashOf(file));
    return overview(env);
  }
  const hashOf = async file => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', file)), x => x.toString(16).padStart(2, '0')).join('');
  async function keep(env, file, hash) {
    await move(env, SPARK, LAST);
    await env.BACKUPS.put(SPARK, file, { metadata: { at: now(), size: file.byteLength, mark: hash.slice(0, 8) } });
  }
  // A file that is removed or replaced is kept as the last one, so a mistake can be put right.
  async function move(env, from, to) {
    const { value, metadata } = env.BACKUPS ? await env.BACKUPS.getWithMetadata(from, 'arrayBuffer') : {};
    if (!value) return false;
    await env.BACKUPS.put(to, value, { metadata }); await env.BACKUPS.delete(from);
    return true;
  }
  // Spark's file without /admin (tools/beta-spark.mjs). Somebody who can write in the database notes the SHA-256 of the one file that may
  // come, and until when. Any other file is turned away, so there is no key that could get out, and a note works once.
  async function expected(request, env) {
    await ensure(env);
    const no = () => unknown(null), size = +request.headers.get('content-length');
    if (!env.BACKUPS || !(size >= 100 && size <= SPARK_MOST) || !await env.DB.prepare('SELECT 1 FROM beta_expected WHERE until > ?').bind(now()).first()) return no();
    const file = await request.arrayBuffer(), hash = await hashOf(file);
    const r = await env.DB.prepare('DELETE FROM beta_expected WHERE hash = ? AND until > ?').bind(hash, now()).run();
    if (!r.meta.changes) return no();
    await keep(env, file, hash);
    return json({ ok: true });
  }
  return { show, api, admin, touches, gate };
}
