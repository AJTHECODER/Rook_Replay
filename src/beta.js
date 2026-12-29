// The private test page. Only admins, and people who typed the passcode, get anything from here: the page, Spark's file and the box
// for reports are all checked on the server, each time. The passcode is chosen on /admin and kept as a hash in the database; it is
// never in this repository, which everyone can read. Games on the page are never sent here, so nothing on it is rated or saved to
// an account; only a report has a game with it.
// Don't name this page in anything the public pages contain (the menu, robots.txt, the sitemap, the list in src/music.js).
import { Chess, normalizeMove } from 'chessops/chess';
import { parseUci } from 'chessops/util';
import { makeSanAndPlay } from 'chessops/san';

const TABLES = [
  'CREATE TABLE IF NOT EXISTS beta_settings (id INTEGER PRIMARY KEY CHECK (id = 1), pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL, secret TEXT NOT NULL, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS beta_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, user_id INTEGER, name TEXT, message TEXT NOT NULL, game TEXT, ua TEXT, net TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)',
];
export const BETA_PATH = /^\/beta(\.html)?(\/.*)?$/;
const COOKIE = 'cb_beta', DAYS = 30, DAY = 86400000;
const TRIES = 5, TRIES_MS = 15 * 60000, REPORTS_A_DAY = 30, MOVES = 1000;
const SPARK = 'beta:spark', SPARK_MOST = 8e6; // the key in the KV store, and the most bytes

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
  const { now, json, err, readJson, currentUser, getCookie, hashPassword, checkPassword, countTry, uncount, networkOf, shortHash, randomKey, safeEqual, page, isolate, notFoundPage } = t;
  const ensure = async env => { if (!ready) { await env.DB.batch(TABLES.map(s => env.DB.prepare(s))); ready = true; } };
  const settings = async env => { await ensure(env); return env.DB.prepare('SELECT * FROM beta_settings WHERE id = 1').first(); };

  // The cookie says until when it is good, signed with a secret that is new with each passcode: a new passcode, or none, ends them all.
  const bytes = s => new TextEncoder().encode(s);
  async function sign(secret, until) {
    const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes('beta:' + until))), b => b.toString(16).padStart(2, '0')).join('');
  }
  async function hasPass(request, s) {
    const [, until, mark] = (getCookie(request, COOKIE) || '').match(/^(\d{13})\.([0-9a-f]{64})$/) || [];
    return !!until && +until > now() && safeEqual(bytes(mark), bytes(await sign(s.secret, until)));
  }
  // allowed: may see the page. open: there is a passcode to type.
  async function access(request, env) {
    const user = await currentUser(request, env);
    if (user && user.role === 'admin') return { user, allowed: true, open: true };
    const s = await settings(env);
    return { user, s, open: !!s, allowed: !!s && await hasPass(request, s) };
  }

  // Never kept by the browser or by the site's service worker, and not for search engines.
  function hidden(res) {
    const r = new Response(res.body, res), h = r.headers;
    h.set('X-Robots-Tag', 'noindex, nofollow'); h.set('Referrer-Policy', 'same-origin'); h.set('cache-control', 'private, no-store');
    h.set('x-public-page', '1'); h.delete('x-page-version'); h.delete('etag');
    return r;
  }
  async function show(request, env, path) {
    const { allowed, open } = await access(request, env);
    const get = request.method === 'GET' || request.method === 'HEAD';
    if (!open || !get) return notFoundPage(); // no passcode: for everyone but admins there is nothing here
    if (path === '/beta') return hidden(await page(env, request, allowed ? '/beta' : '/beta-lock'));
    if (allowed && path === '/beta/spark.js') return sparkFile(request, env);
    return notFoundPage();
  }
  async function sparkFile(request, env) {
    const { value, metadata } = env.BACKUPS ? await env.BACKUPS.getWithMetadata(SPARK, 'stream') : {};
    if (!value) return hidden(new Response('Not here yet.', { status: 404 }));
    const etag = `"${metadata.at}"`, headers = { 'content-type': 'text/javascript; charset=utf-8', etag, 'cache-control': 'private, no-cache', 'X-Robots-Tag': 'noindex, nofollow' };
    // The browser may keep it, but asks each time, so a closed page gives no file and a new file comes at once.
    const same = (request.headers.get('if-none-match') || '').replace(/^W\//, '') === etag;
    if (same) await value.cancel();
    return isolate(new Response(same ? null : value, { status: same ? 304 : 200, headers }));
  }

  async function api(request, env, path) {
    const post = request.method === 'POST', a = await access(request, env);
    if (!a.open) return err('Not found.', 404);
    if (path === '/api/beta/enter' && post) return a.user && a.user.role === 'admin' ? json({ ok: true }) : enter(request, env, a.s);
    if (!a.allowed) return err('Please type the passcode again.', 403);
    if (path === '/api/beta' && !post) return json({ name: a.user ? a.user.username : null, spark: await sparkInfo(env) });
    if (path === '/api/beta/report' && post) return report(request, env, a.user);
    return err('Not found.', 404);
  }
  async function enter(request, env, s) {
    const pass = text((await readJson(request)).passcode, 200), at = now(), key = 'b:' + await shortHash('beta:' + networkOf(request));
    // Counted before the passcode is looked at, so many tries at the same moment don't get past the limit. A try that is turned
    // away doesn't count: the wait ends however often somebody presses the button.
    const [tries] = await countTry(env, [key], at, TRIES_MS);
    if (tries > TRIES) { await uncount(env, [key], at); return err('Too many wrong tries. Please wait 15 minutes and try again.', 429); }
    if (!await checkPassword(pass, s.pass_hash, s.pass_salt)) return err(tries === TRIES ? 'That’s not the passcode. Please wait 15 minutes before the next try.' : 'That’s not the passcode.', 403);
    await uncount(env, [key], at);
    const until = String(at + DAYS * DAY);
    return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=${until}.${await sign(s.secret, until)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}` });
  }
  async function report(request, env, user) {
    const b = await readJson(request), message = String(b.message || '').trim(), at = now(), net = await shortHash('beta:' + networkOf(request));
    if (message.length < 3) return err('Please write what went wrong.');
    if (message.length > 3000) return err('Please keep your message under 3,000 characters.');
    const game = cleanGame(b.game);
    const r = await env.DB.prepare('INSERT INTO beta_reports (t, user_id, name, message, game, ua, net) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT COUNT(*) FROM beta_reports WHERE net = ?7 AND t > ?8) < ?9')
      .bind(at, user ? user.id : null, user ? null : text(b.name, 40) || null, message, game && JSON.stringify(game), text(request.headers.get('user-agent'), 200), net, at - DAY, REPORTS_A_DAY).run();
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
    const { results } = await env.DB.prepare('SELECT r.id, r.t, r.name, r.message, r.game, r.ua, r.done, u.username FROM beta_reports r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.done, r.t DESC LIMIT 100').all();
    const reports = results.map(r => { const game = r.game && JSON.parse(r.game); return { ...r, game: game && { ...game, ...gameText(game.moves) } }; });
    return json({ since: s ? s.t : null, spark: await sparkInfo(env), reports, open: reports.filter(r => !r.done).length });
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
      await env.DB.prepare('INSERT OR REPLACE INTO beta_settings (id, pass_hash, pass_salt, secret, t) VALUES (1, ?, ?, ?, ?)').bind(hash, salt, randomKey(), now()).run();
    } else if (b.action === 'off') await env.DB.prepare('DELETE FROM beta_settings').run();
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
    if (file.byteLength < 100 || file.byteLength > SPARK_MOST) return err('That doesn’t look like Spark’s file. It should be engine.js.');
    const mark = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', file)).slice(0, 4), x => x.toString(16).padStart(2, '0')).join('');
    await env.BACKUPS.put(SPARK, file, { metadata: { at: now(), size: file.byteLength, mark } });
    return overview(env);
  }
  return { show, api, admin };
}
