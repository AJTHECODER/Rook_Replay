// The owner's own Instagram poster (/admin/instagram, only for the owner's account, not for other admins). A video, a picture or a swipe set is posted now or at a
// set time, straight through Meta's "Instagram API with Instagram Login", without another company in between:
// https://developers.facebook.com/docs/instagram-platform/content-publishing/
//
// It is off until the Worker secret INSTAGRAM_TOKEN is there: the access token from the Meta app's own page (Instagram > API
// setup with Instagram login > Generate access tokens). Never put it in this file: the repository is public, and anyone who has
// it can post on the account. A token lasts 60 days, so refresh() swaps it for a newer one every week.
//
// How a post goes out: Instagram doesn't take files, it fetches them from a public address. So the files wait in Workers KV and
// are served at /ig/<id>/<number>, an address nobody can guess, only until the post is out. Instagram first makes a "container"
// from them (a video takes a while), and publishing that container is what puts it on the profile. Each step() does as much of
// this as it can; the timed job runs it every five minutes, and the page runs it for "Post now".
//
// Claude, the owner's assistant, can add a post too, after the owner's yes to it (tools/instagram-post.mjs). It has no key or
// password for that. It writes the post in the database, which it reaches through the owner's own Cloudflare connection, with the
// SHA-256 of every piece of the files. After that the site takes exactly those pieces and nothing else (takePiece).
const API = 'https://graph.instagram.com', VERSION = 'v26.0', SITE = 'https://checkblitz.com';
const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
export const PART = 4 * 1024 * 1024; // files come in pieces: a KV value can be 25 MB, and checking a small piece takes little computing time
export const LIMITS = { video: 100 * 1024 * 1024, picture: 8 * 1024 * 1024, pictures: 10, caption: 2200, hashtags: 30, mentions: 20, ahead: 60 * DAY };
const KEEP = 70 * 86400; // seconds the files stay at most: longer than a post can be set ahead
const EARLY = 10 * MINUTE; // the container is made this long before the time, so that the post is on time
const TRIES = 3, TYPES = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'image/jpeg': 'jpg' };
export const INSTAGRAM_CRON = '*/5 * * * *'; // must match wrangler.jsonc

// The first account is the owner's. In the tests everyone signs up, so there an admin called "free…" stands in for another admin.
export const isOwner = (env, user) => !!user && user.role === 'admin' && (user.id === 1 || (!!env.TEST_INSTAGRAM && !user.username.startsWith('free')));

const partsOf = size => Math.ceil(size / PART);
const keyOf = (id, n, part) => `ig:f:${id}:${n}:${part}`;
const isVideo = f => f.type.startsWith('video/');

export function captionProblem(text) {
  if ([...text].length > LIMITS.caption) return `The text can’t be longer than ${LIMITS.caption} characters.`;
  if ((text.match(/#[\p{L}\p{N}_]+/gu) || []).length > LIMITS.hashtags) return `Instagram allows ${LIMITS.hashtags} hashtags at most.`;
  if ((text.match(/(^|[^\w])@\w/g) || []).length > LIMITS.mentions) return `Instagram allows ${LIMITS.mentions} @names at most.`;
  return '';
}
export function filesProblem(files) {
  if (!Array.isArray(files) || !files.length) return 'Choose a video or a picture first.';
  if (files.some(f => !f || !TYPES[f.type] || !Number.isInteger(f.size) || f.size < 1)) return 'Only MP4 or MOV videos and JPEG pictures can be posted.';
  if (files.some(isVideo) && files.length > 1) return 'Choose one video, or only pictures.';
  if (files.length > LIMITS.pictures) return `A swipe set can have ${LIMITS.pictures} pictures at most.`;
  if (files.some(f => f.size > (isVideo(f) ? LIMITS.video : LIMITS.picture))) return `A video can be ${LIMITS.video / 1048576} MB at most, and a picture ${LIMITS.picture / 1048576} MB.`;
  return '';
}

let ready = false;
async function ensure(env) {
  if (ready) return;
  // got: the pieces that have arrived, as ",0.0,0.1,". lock_until: nobody works on this post before then, so two runs never post it twice.
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS ig_posts (id TEXT PRIMARY KEY, kind TEXT NOT NULL, caption TEXT NOT NULL, files TEXT NOT NULL, cover INTEGER NOT NULL DEFAULT 0, got TEXT NOT NULL DEFAULT ',',
    post_at INTEGER, status TEXT NOT NULL DEFAULT 'draft', container TEXT, container_at INTEGER, asked_at INTEGER, tries INTEGER NOT NULL DEFAULT 0, lock_until INTEGER NOT NULL DEFAULT 0,
    permalink TEXT, error TEXT, created_at INTEGER NOT NULL, posted_at INTEGER, by_claude INTEGER NOT NULL DEFAULT 0)`).run();
  ready = true;
}

// ------------------------------------------------------------ the token
// The site can't change its own secrets, so a newer token is kept in KV, locked with the secret: a copy of the storage alone is
// of no use, and a new secret makes the old copy unreadable, so the new one is used at once.
const lockOf = async secret => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ig-token:' + secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
const secretOf = env => String(env.INSTAGRAM_TOKEN || '').trim();
export async function lockToken(secret, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockOf(secret), new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({ iv: [...iv], data: [...new Uint8Array(data)] });
}
export async function openToken(secret, text) {
  try {
    const { iv, data } = JSON.parse(text);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(iv) }, await lockOf(secret), new Uint8Array(data))));
  } catch (e) { return null; }
}
const saved = async env => openToken(secretOf(env), await env.BACKUPS.get('ig:token'));
const tokenOf = async env => (await saved(env))?.token || secretOf(env);
const saveToken = async (env, value) => env.BACKUPS.put('ig:token', await lockToken(secretOf(env), value));

// Messages from Instagram go on the page and in the error list; the token never does.
async function api(env, token, path, params, { post = false, wait = 30000 } = {}) {
  const form = new URLSearchParams({ ...params, access_token: token }), url = (env.TEST_INSTAGRAM || API) + path; // TEST_INSTAGRAM: tests/server.mjs stands in for Instagram
  let r, b;
  try {
    r = await fetch(post ? url : url + '?' + form, { ...(post ? { method: 'POST', body: form } : {}), signal: AbortSignal.timeout(wait) });
    b = await r.json();
  } catch (e) { throw Object.assign(new Error('Instagram didn’t answer.'), { unsure: true }); }
  if (r.ok && !b.error) return b;
  const e = b.error || {};
  throw Object.assign(new Error(String(e.error_user_msg || e.message || 'Instagram answered ' + r.status).split(token).join('…').slice(0, 300)), {
    code: e.code, badKey: e.code === 190, unsure: r.status >= 500 || e.is_transient === true, notReady: e.code === 9007,
  });
}
const BAD_KEY = 'Instagram doesn’t accept the key any more. Make a new one and save it in Cloudflare, then press Try again.';
const account = (env, token) => api(env, token, `/${VERSION}/me`, { fields: 'user_id,username,account_type' });

async function refresh(env, t) {
  const have = await saved(env);
  if (!have) return saveToken(env, { token: secretOf(env), since: t }); // Instagram only renews tokens that are at least a day old
  if (t - have.since < (have.until ? 7 * DAY : 25 * HOUR)) return;
  const b = await api(env, have.token, '/refresh_access_token', { grant_type: 'ig_refresh_token' });
  await saveToken(env, { token: b.access_token, since: t, until: t + b.expires_in * 1000 });
}

// ------------------------------------------------------------ posting
const patch = (env, id, set) => env.DB.prepare(`UPDATE ig_posts SET ${Object.keys(set).map(k => k + ' = ?').join(', ')} WHERE id = ?`).bind(...Object.values(set), id).run();
async function dropFiles(env, p) {
  const files = JSON.parse(p.files);
  await Promise.all(files.flatMap((f, n) => Array.from({ length: partsOf(f.size) }, (_, part) => env.BACKUPS.delete(keyOf(p.id, n, part)))));
}
async function makeContainer(env, token, me, p) {
  const files = JSON.parse(p.files), site = env.TEST_SITE || SITE, urlOf = n => `${site}/ig/${p.id}/${n}.${TYPES[files[n].type]}`;
  const make = params => api(env, token, `/${VERSION}/${me}/media`, params, { post: true }).then(b => b.id);
  if (p.kind === 'reel') return make({ media_type: 'REELS', video_url: urlOf(0), caption: p.caption, share_to_feed: 'true', thumb_offset: String(p.cover) });
  if (p.kind === 'picture') return make({ image_url: urlOf(0), caption: p.caption });
  const children = await Promise.all(files.map((_, n) => make({ image_url: urlOf(n), is_carousel_item: 'true' })));
  return make({ media_type: 'CAROUSEL', children: children.join(','), caption: p.caption });
}
// Does what can be done for this post now, and gives back what to write down. It throws when Instagram says no.
async function advance(env, p, t) {
  const token = await tokenOf(env), due = p.post_at <= t;
  if (!p.container) {
    if (t - p.post_at > 12 * HOUR) return { status: 'failed', error: 'This post missed its time by more than 12 hours, so it was not posted.' };
    const { user_id } = await account(env, token);
    p.container = await makeContainer(env, token, user_id, p); p.container_at = t;
    await patch(env, p.id, { container: p.container, container_at: t });
  }
  const c = await api(env, token, `/${VERSION}/${p.container}`, { fields: 'status_code,status' });
  if (c.status_code === 'PUBLISHED') { // the answer to an earlier try got lost
    const { user_id } = await account(env, token);
    const last = await api(env, token, `/${VERSION}/${user_id}/media`, { fields: 'permalink,timestamp', limit: '1' }).then(b => b.data[0]).catch(() => null);
    return { status: 'posted', posted_at: t, error: null, permalink: last && Date.parse(last.timestamp) >= p.container_at - MINUTE ? last.permalink : null };
  }
  if (c.status_code === 'IN_PROGRESS' && t - p.container_at < HOUR) return {};
  if (c.status_code !== 'FINISHED') throw new Error(String(c.status || 'Instagram could not use this file.').slice(0, 300));
  if (!due || (p.status === 'publishing' && t - p.asked_at < 3 * MINUTE)) return {};
  // Written down before Instagram is asked, and only if the post wasn't cancelled in the meantime.
  const go = await env.DB.prepare("UPDATE ig_posts SET status = 'publishing', asked_at = ? WHERE id = ? AND status IN ('waiting', 'publishing')").bind(t, p.id).run();
  if (!go.meta.changes) return {};
  p.status = 'publishing';
  const { user_id } = await account(env, token);
  const { id } = await api(env, token, `/${VERSION}/${user_id}/media_publish`, { creation_id: p.container }, { post: true, wait: 60000 });
  const permalink = await api(env, token, `/${VERSION}/${id}`, { fields: 'permalink' }).then(b => b.permalink, () => null);
  return { status: 'posted', posted_at: t, error: null, permalink };
}
async function step(env, id, t, logError) {
  const p = await env.DB.prepare("UPDATE ig_posts SET lock_until = ? WHERE id = ? AND lock_until <= ? AND status IN ('waiting', 'publishing') RETURNING *").bind(t + 4 * MINUTE, id, t).first();
  if (!p) return;
  let set;
  try { set = { lock_until: 0, ...await advance(env, p, t) }; }
  catch (e) {
    const late = t - p.post_at > HOUR;
    // Without an answer the post may be out already. The container knows, so it is kept and asked first next time.
    if (e.unsure) set = late ? { status: 'failed', error: 'Instagram didn’t answer for an hour. Look on Instagram whether the post is there before you try again.' } : { error: e.message + ' Trying again soon.', lock_until: t + MINUTE };
    else if (e.badKey) set = { status: 'failed', error: BAD_KEY };
    else if (e.notReady) set = { status: 'waiting', lock_until: t + MINUTE };
    else {
      const tries = p.tries + 1, over = tries >= TRIES || p.status === 'publishing';
      set = { container: null, tries, status: over ? 'failed' : 'waiting', error: over ? e.message : e.message + ' Trying again soon.', lock_until: over ? 0 : t + MINUTE };
    }
    set = { lock_until: 0, ...set };
    if (set.status === 'failed') await logError(env, 'server', 'instagram', 'A post did not go out: ' + set.error);
  }
  await patch(env, id, set);
  if (set.status === 'posted') await dropFiles(env, p);
}
export async function instagramTick(env, t, logError) {
  if (!secretOf(env) || !env.BACKUPS) return;
  await ensure(env);
  // Two at a time: a request may only make 50 others, and a swipe set needs up to 17.
  const { results } = await env.DB.prepare("SELECT id FROM ig_posts WHERE status IN ('waiting', 'publishing') AND post_at <= ? AND lock_until <= ? ORDER BY post_at LIMIT 2").bind(t + EARLY, t).all();
  for (const { id } of results) await step(env, id, t, logError);
}
export async function instagramCare(env, t) {
  if (!secretOf(env) || !env.BACKUPS) return;
  await ensure(env);
  const { results } = await env.DB.prepare("DELETE FROM ig_posts WHERE status = 'draft' AND created_at < ? RETURNING id, files").bind(t - DAY).all();
  for (const p of results) await dropFiles(env, p);
  await refresh(env, t);
}

// ------------------------------------------------------------ the files, for Instagram to fetch
export async function instagramFile(env, method, path) {
  const no = () => new Response('Not found', { status: 404 });
  const m = path.match(/^\/ig\/([A-Za-z0-9_-]{22})\/(\d)\.(mp4|mov|jpg)$/);
  if (!m || !env.DB || !env.BACKUPS || !secretOf(env)) return no();
  await ensure(env);
  const p = await env.DB.prepare("SELECT files FROM ig_posts WHERE id = ? AND status IN ('waiting', 'publishing')").bind(m[1]).first();
  const f = p && JSON.parse(p.files)[+m[2]];
  if (!f || TYPES[f.type] !== m[3]) return no();
  const headers = { 'content-type': f.type, 'content-length': String(f.size), 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
  if (method === 'HEAD') return new Response(null, { headers });
  const first = await env.BACKUPS.get(keyOf(m[1], m[2], 0), 'stream');
  if (!first) return no();
  const { readable, writable } = new FixedLengthStream(f.size);
  (async () => {
    for (let part = 0; part < partsOf(f.size); part++) {
      const piece = part ? await env.BACKUPS.get(keyOf(m[1], m[2], part), 'stream') : first;
      if (!piece) throw new Error('a piece is missing');
      await piece.pipeTo(writable, { preventClose: true });
    }
    await writable.close();
  })().catch(e => writable.abort(e).catch(() => {}));
  return new Response(readable, { headers });
}

// ------------------------------------------------------------ the files of a post that Claude added
const complete = (files, got) => files.every((f, n) => Array.from({ length: partsOf(f.size) }, (_, part) => got.includes(`,${n}.${part},`)).every(Boolean));
// PUT /ig/<id>/<file>/<piece>. Open to everyone, but only the bytes that the database already names are taken, and only until the
// post is complete. The last piece hands the post over, for the time that was written down with it.
export async function takePiece(request, env, path) {
  const say = (text, status) => new Response(text, { status }), m = path.match(/^\/ig\/([A-Za-z0-9_-]{22})\/(\d)\/(\d\d?)$/);
  if (!m || !env.DB || !env.BACKUPS || !secretOf(env)) return say('Not found', 404);
  await ensure(env);
  const [, id, n, part] = m, p = await env.DB.prepare("SELECT files FROM ig_posts WHERE id = ? AND status = 'draft' AND by_claude = 1").bind(id).first();
  const files = p && JSON.parse(p.files), f = files && files[+n], sha = f && f.parts && f.parts[+part];
  if (!sha || filesProblem(files)) return say('Not found', 404);
  const size = Math.min(PART, f.size - part * PART);
  if (Number(request.headers.get('content-length')) !== size) return say('Wrong size', 400);
  const data = await request.arrayBuffer(), is = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (data.byteLength !== size || is !== sha) return say('Not the piece that was announced', 400);
  await env.BACKUPS.put(keyOf(id, n, +part), data, { expirationTtl: KEEP });
  const now = await env.DB.prepare('UPDATE ig_posts SET got = got || ? WHERE id = ? RETURNING got').bind(`${n}.${+part},`, id).first();
  if (!now || !complete(files, now.got)) return say('Saved', 200);
  await env.DB.prepare("UPDATE ig_posts SET status = 'waiting' WHERE id = ? AND status = 'draft' AND post_at IS NOT NULL").bind(id).run();
  return say('Complete', 200);
}

// ------------------------------------------------------------ the page
const COLUMNS = 'by_claude, id, kind, caption, post_at, status, error, permalink, posted_at';
// tools: what this shares with worker.js. Everything under /api/admin/instagram; only called for the owner.
export function instagramAdmin({ now, json, err, readJson, randomBytes, logError }) {
  const newId = () => btoa(String.fromCharCode(...randomBytes(16))).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
  async function view(env) {
    if (!secretOf(env)) return json({ on: false, posts: [] });
    const [me, { results }] = await Promise.all([
      tokenOf(env).then(token => account(env, token)).catch(e => ({ problem: e.badKey ? BAD_KEY : e.message })),
      env.DB.prepare(`SELECT ${COLUMNS} FROM ig_posts WHERE status != 'draft' ORDER BY status = 'posted', CASE WHEN status = 'posted' THEN -posted_at ELSE post_at END LIMIT 60`).all(),
    ]);
    return json({ on: true, username: me.username, problem: me.problem, posts: results });
  }
  async function create(request, env) {
    const b = await readJson(request), caption = String(b.caption || '').trim(), problem = filesProblem(b.files) || captionProblem(caption);
    if (problem) return err(problem);
    const files = b.files.map(f => ({ type: f.type, size: f.size })), id = newId(), cover = Math.max(0, Math.min(900000, Math.round(+b.cover || 0)));
    await env.DB.prepare('INSERT INTO ig_posts (id, kind, caption, files, cover, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, isVideo(files[0]) ? 'reel' : files.length > 1 ? 'swipe' : 'picture', caption, JSON.stringify(files), cover, now()).run();
    return json({ id, part: PART });
  }
  async function putPart(request, env, id, n, part) {
    const p = await env.DB.prepare("SELECT files FROM ig_posts WHERE id = ? AND status = 'draft'").bind(id).first(), f = p && JSON.parse(p.files)[n];
    if (!f || part >= partsOf(f.size)) return err('Not found.', 404);
    const size = Math.min(PART, f.size - part * PART), data = await request.arrayBuffer();
    if (data.byteLength !== size) return err('A piece of the file got lost. Please try again.');
    await env.BACKUPS.put(keyOf(id, n, part), data, { expirationTtl: KEEP });
    await env.DB.prepare('UPDATE ig_posts SET got = got || ? WHERE id = ?').bind(`${n}.${part},`, id).run();
    return json({ ok: true });
  }
  // at: when to post (ms), or nothing for now.
  async function send(request, env, id) {
    const b = await readJson(request), t = now(), at = b.at ? Math.ceil(+b.at / (5 * MINUTE)) * 5 * MINUTE : t;
    if ((b.at && !(+b.at > t)) || !(at <= t + LIMITS.ahead)) return err('Choose a time in the next 60 days.');
    const p = await env.DB.prepare("SELECT files, got FROM ig_posts WHERE id = ? AND status = 'draft'").bind(id).first();
    if (!p) return err('Not found.', 404);
    if (!complete(JSON.parse(p.files), p.got)) return err('The file didn’t arrive completely. Please try again.');
    await env.DB.prepare("UPDATE ig_posts SET status = 'waiting', post_at = ? WHERE id = ? AND status = 'draft'").bind(at, id).run();
    return json({ ok: true, at });
  }
  const one = async (env, id) => { const p = await env.DB.prepare(`SELECT ${COLUMNS} FROM ig_posts WHERE id = ?`).bind(id).first(); return p ? json(p) : err('Not found.', 404); };

  return async function instagramApi(request, env, path, later) {
    if (!env.BACKUPS) return err('The storage is not connected.', 503);
    await ensure(env);
    const method = request.method, m = path.slice('/api/admin/instagram'.length).match(/^\/([A-Za-z0-9_-]{22})(?:\/(send|step|retry|(\d)\/(\d\d?)))?$/);
    if (path === '/api/admin/instagram' && method === 'GET') return view(env);
    if (!secretOf(env)) return err('Instagram is not connected yet.', 503);
    if (path === '/api/admin/instagram' && method === 'POST') return create(request, env);
    if (!m) return err('Not found.', 404);
    const [, id, what, n, part] = m;
    if (n !== undefined) return method === 'PUT' ? putPart(request, env, id, +n, +part) : err('Not found.', 404);
    if (!what && method === 'DELETE') {
      const p = await env.DB.prepare("DELETE FROM ig_posts WHERE id = ? AND status IN ('draft', 'waiting', 'failed') RETURNING id, files").bind(id).first();
      if (!p) return err('This post is going out right now or is already on Instagram.', 409);
      await dropFiles(env, p);
      return json({ ok: true });
    }
    if (method !== 'POST') return err('Not found.', 404);
    if (what === 'send') return send(request, env, id);
    if (what === 'retry') {
      await env.DB.prepare("UPDATE ig_posts SET status = 'waiting', post_at = ?, tries = 0, lock_until = 0, error = NULL WHERE id = ? AND status = 'failed'").bind(now(), id).run();
      return one(env, id);
    }
    if (what === 'step') {
      const p = await env.DB.prepare('SELECT post_at FROM ig_posts WHERE id = ?').bind(id).first();
      if (p && p.post_at && p.post_at <= now()) { const work = step(env, id, now(), logError); later(work); await work; } // it goes on if the page is closed
      return one(env, id);
    }
    return err('Not found.', 404);
  };
}
