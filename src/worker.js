import { Chess, normalizeMove } from 'chessops/chess';
import { REPORT_THEMES } from './tactic-names.js';
import { LOOK_AT } from './lost-games.js';
import { trialNotice } from './trial-notices.js';
import { freeNotice, proClock } from './free-pro.js';
import { setSparkChoice, sparkChoice, sparkCount, sparkFile, sparkAsks, sparkGame, sparkQuestion, withoutSpark } from './spark.js';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci, makeUci } from 'chessops/util';
import { parseSan, makeSan } from 'chessops/san';
import { parsePgn, startingPosition } from 'chessops/pgn';
import { cleanCoach } from './coach-avatar.js';
import { BETA_PATH, beta } from './beta.js';
import { newsList, updateNews } from './chess-news.js';
import { coachGames, coachMoves, famousLike, forgetQuestion, gameGoing, gamesWith, isPlayer, keepQuestion, moveCount, openingGames, pairGames, playerGames, saveCheck, unanswered } from './ask-coach-server.js';
import { reportReply, contactReply } from './report-replies.js';
import { complaintCleanup, complaintEmail, complaintList } from './complaint-email.js';
import { RUNGS } from './ladder-data.js';
import LESSONS from './lesson-data.json';
import { lessonOpenFor } from './lesson-access.js';
import { rivalOf } from './bot-name.js';
import { notFoundHtml, restingHtml } from './not-found.js';
import { CHALLENGES } from './endgame-lessons.js';
import { OPENINGS } from './openings.js';
import { LAST_GAMES, counts as findCounts } from './elo-find.js';
import { PAST, PAST_MIN_PLIES, PAST_PLIES, pastRanges } from './past-self.js';
import { trapById, trapOpen } from './traps-core.js';
import { studyOfPart, studyOpen } from './opening-study-core.js';
import { mateById, mateOpen } from './mates-core.js';
import { wonIn, savedIn } from './won-core.js';
import { stepById, climbed } from './endgame-ladder-core.js';
import { addDays, hasBegun } from './daily.js';
import { COURSE, applyEvent, cleanState, landFor, newState, placeOfLesson, topicLock } from './school-core.js';
import { BOTS } from './bots.js';
import { STORY, islandsWon } from './story-data.js';
import { cleanBest } from './guess-core.js';
import { ensureQuests, openChest, questsData } from './quests-server.js';
import { passportData } from './passport-server.js';
import { FIRST_YEAR, yearData } from './year-data.js';
import { COLOURS as CLUB_COLOURS, ICONS as CLUB_ICONS } from './clubs.js';
import { closeSeasons, clubPoints, ensureLeagueTables, leagueOf, leaguePage } from './leagues.js';
import { PUZZLE_ID, ensurePlayerPuzzles, playerPuzzles } from './player-puzzles.js';
import { DUEL_ID, adoptDuels, duelCleanup, duels } from './duels.js';
import { BURST, BURST_TIME, IN_A_GAME, PAUSE, REACTIONS } from './reactions.js';
import { getLetter, tellAboutLetters, writeLetter } from './letter-server.js';
import { countUse, dashboardData, indiaDay } from './dashboard.js';
import { findPayments } from './payment-lookup.js';
import { rivalry } from './rivals-core.js';
import { b64u, encryptPush, goodKeys } from './web-push.js';
import { nameProblem, roomTextProblem, tourNameProblem } from './text-check.js';
import { usualStart } from './brilliant-count.js';
import { readGoogleToken } from './google-token.js';
import { passkeys } from './passkeys.js';
import { resetCleanup, resetEmails, resetMode } from './reset-email.js';
import { CARDS_A_DAY, LEARNED, answered } from './mistake-cards.js';
// CheckBlitz — accounts, invite codes and admin, running on Cloudflare Pages (advanced mode).
// Needs a D1 binding named DB (Pages project > Settings > Bindings).

const SESSION_COOKIE = 'rr_session';
const SESSION_DAYS = 30;
// Free-plan Workers get ~10 ms CPU per request; 20k rounds is ~3 ms. Hashes store their own round count.
const PBKDF2_ITERATIONS = 20000;
const MAX_FAILED = 10;
const LOCK_MINUTES = 15;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// ------------------------------------------------------------ helpers
const now = () => Date.now();
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const err = (message, status = 400) => json({ error: message }, status);
const redirect = (to, headers = {}) => new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', ...headers } });

function b64(bytes) { let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s); }
function unb64(str) { return Uint8Array.from(atob(str), c => c.charCodeAt(0)); }
function randomBytes(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
async function sha256(text) { return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))); }
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i]; return r === 0;
}
// Stored format: "<iterations>$<base64 hash>".
async function hashPassword(password, saltB64, iterations = PBKDF2_ITERATIONS) {
  const salt = saltB64 ? unb64(saltB64) : randomBytes(16);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return { hash: iterations + '$' + b64(bits), salt: b64(salt) };
}
// An account made with Google has this in place of a hash until its player chooses a password: no password fits it.
const NO_PASSWORD = 'none';
async function checkPassword(password, stored, saltB64) {
  if (stored === NO_PASSWORD) { await hashPassword(password); return false; } // takes as long as a wrong password
  const [it, h] = String(stored).includes('$') ? String(stored).split('$') : ['100000', stored];
  const { hash } = await hashPassword(password, saltB64, parseInt(it, 10));
  return safeEqual(unb64(hash.split('$')[1]), unb64(h));
}
function makeCode() {
  const r = randomBytes(8);
  let s = ''; for (const b of r) s += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return s.slice(0, 4) + '-' + s.slice(4);
}
const normCode = c => String(c || '').trim().toUpperCase().replace(/\s+/g, '');

function getCookie(request, name) {
  const h = request.headers.get('cookie') || '';
  for (const part of h.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}
function sessionCookie(token, maxAgeSec) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

async function readJson(request) {
  const ct = request.headers.get('content-type') || '';
  if (!ct.includes('application/json')) throw new Error('Expected JSON');
  let b; try { b = await request.json(); } catch (e) { throw new Error('Expected JSON'); }
  if (!b || typeof b !== 'object') throw new Error('Expected JSON');
  return b;
}
// Blocks cross-site form posts: JSON content type + same-origin check.
function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  return origin === new URL(request.url).origin;
}

// ------------------------------------------------------------ sessions
// Asks for the password again before a sensitive change. Ten wrong tries lock these changes for a while, so a device left
// logged in can't be used to guess the password. Returns an error response, or null if it's right.
async function confirmPassword(env, userId, password, wrong) {
  // The try is counted before the password is looked at, so many at the same moment don't get past the limit.
  const t = now(), key = 'p:' + userId, [tries] = await countTry(env, [key], t, LOCK_MINUTES * 60000);
  if (tries > MAX_FAILED) { await uncount(env, [key], t); return err('Too many attempts. Try again in a few minutes.', 429); }
  const u = await env.DB.prepare('SELECT password_hash, password_salt FROM users WHERE id = ?').bind(userId).first();
  if (u.password_hash === NO_PASSWORD) return err('Your account has no password yet. Choose one in Settings first.', 403);
  if (!(await checkPassword(password, u.password_hash, u.password_salt))) return err(wrong, 403);
  await env.DB.prepare('DELETE FROM recover_log WHERE k = ?').bind(key).run();
  return null;
}
async function currentUser(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const th = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.role, u.disabled, u.created_at, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`
  ).bind(th).first();
  if (!row) return null;
  if (row.disabled || row.expires_at < now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(th).run();
    return null;
  }
  return { id: row.id, username: row.username, role: row.role, joined: row.created_at };
}
async function startSession(env, userId) {
  const token = b64(randomBytes(32)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
  const t = now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .bind(await sha256(token), userId, t, t + SESSION_DAYS * 86400000),
  ]);
  return sessionCookie(token, SESSION_DAYS * 86400);
}

// ------------------------------------------------------------ counting tries (log-in, recovery codes)
// Tries are counted per network, never by locking the account: otherwise anyone could keep a player out by typing wrong
// passwords. Networks and names are kept as a hash, for a day.
const TRIES_LOG = 'CREATE TABLE IF NOT EXISTS recover_log (k TEXT NOT NULL, t INTEGER NOT NULL)';
let triesReady = false;
const shortHash = async text => (await sha256(text)).slice(0, 24);
// One home with IPv6 has a whole block of addresses: its first four groups name the network.
function networkOf(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::'), a = head.split(':').filter(Boolean), b = (tail || '').split(':').filter(Boolean);
  return (tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b]).slice(0, 4).join(':');
}
// Adds one try to each of these keys and says how many each has had in the last `ms`, this one included.
async function countTry(env, keys, t, ms) {
  if (!triesReady) { await env.DB.batch([env.DB.prepare(TRIES_LOG), env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_recover_log ON recover_log(k, t)')]); triesReady = true; }
  const list = JSON.stringify(keys);
  const [, , { results }] = await env.DB.batch([
    env.DB.prepare('DELETE FROM recover_log WHERE t < ?').bind(t - 86400000),
    env.DB.prepare('INSERT INTO recover_log (k, t) SELECT value, ? FROM json_each(?)').bind(t, list),
    env.DB.prepare('SELECT k, COUNT(*) AS n FROM recover_log WHERE t > ? AND k IN (SELECT value FROM json_each(?)) GROUP BY k').bind(t - ms, list),
  ]);
  return keys.map(k => (results.find(r => r.k === k) || { n: 0 }).n);
}
// Takes one try back. One row for each key: others may have tried in the same millisecond, and theirs still count.
const uncount = (env, keys, t) => env.DB.prepare('DELETE FROM recover_log WHERE rowid IN (SELECT MAX(rowid) FROM recover_log WHERE t = ? AND k IN (SELECT value FROM json_each(?)) GROUP BY k)').bind(t, JSON.stringify(keys)).run();

// ------------------------------------------------------------ API: accounts
// Makes a player's account and logs them in. To stop floods of accounts: at most 10 new accounts per network per hour, and
// 300 a day in all. One network gets no more than 72 of those, so that it can't use them up for everyone. googleId: the Google account it is made with, if it is; the two are saved together or not at all.
const SIGNUPS_AN_HOUR = 10, SIGNUPS_A_DAY = 72, SIGNUPS_A_DAY_ALL = 300;
async function openAccount(env, request, body, username, { hash, salt }, googleId = null) {
  const t = now();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS signup_log (ip_hash TEXT NOT NULL, t INTEGER NOT NULL)').run();
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const ipHash = (await sha256('signup:' + ip)).slice(0, 32);
  // The place is taken first and counted at the same moment, so several requests at once can't all slip through.
  const took = await env.DB.prepare('INSERT INTO signup_log (ip_hash, t) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM signup_log WHERE ip_hash = ?1 AND t > ?3) < ?4 AND (SELECT COUNT(*) FROM signup_log WHERE ip_hash = ?1 AND t > ?5) < ?6')
    .bind(ipHash, t, t - 3600 * 1000, SIGNUPS_AN_HOUR, t - 86400 * 1000, SIGNUPS_A_DAY).run();
  const giveBack = () => env.DB.prepare('DELETE FROM signup_log WHERE rowid = ?').bind(took.meta.last_row_id).run();
  if (!took.meta.changes) {
    const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM signup_log WHERE ip_hash = ? AND t > ?').bind(ipHash, t - 86400 * 1000).first();
    return err(n >= SIGNUPS_A_DAY ? 'Lots of people are signing up today. Please try again tomorrow.' : 'Too many new accounts from your network. Please try again in an hour.', 429);
  }
  const day = await env.DB.prepare('SELECT COUNT(*) AS n FROM signup_log WHERE t > ?').bind(t - 86400 * 1000).first();
  if (day && day.n > SIGNUPS_A_DAY_ALL) { await giveBack(); return err('Lots of people are signing up today. Please try again tomorrow.', 429); }
  let userId;
  try {
    const [res] = await env.DB.batch([
      env.DB.prepare('INSERT INTO users (username, password_hash, password_salt, role, invite_code, created_at, last_login_at) VALUES (?, ?, ?, ?, NULL, ?, ?)').bind(username, hash, salt, 'player', t, t),
      ...(googleId ? [env.DB.prepare('INSERT INTO google_accounts (google_id, user_id, created_at) SELECT ?, id, ? FROM users WHERE username = ?').bind(googleId, t, username)] : []),
    ]);
    userId = res.meta.last_row_id;
  } catch (e) { await giveBack(); return err(/google_accounts/.test(e && e.message) ? GOOGLE_AGAIN : 'That username is already taken.'); }
  await env.DB.prepare('DELETE FROM signup_log WHERE t < ?').bind(t - 2 * 86400 * 1000).run();
  await startTrial(env, userId);
  await afterSignup(env, request, body, userId);
  await adoptFriendGames(env, request, userId);
  const cookie = await startSession(env, userId);
  return json({ ok: true, recoveryCode: await newRecoveryCode(env, userId), user: { id: userId, username, role: 'player' } }, 200, { 'set-cookie': cookie });
}
async function signup(request, env) {
  const body = await readJson(request);
  const username = String(body.username || '').trim();
  const password = String(body.password || '');
  const code = normCode(body.code);
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) return err('Username must be 3–20 letters, numbers, _ or -.');
  if (password.length < 8) return err('Password must be at least 8 characters.');
  if (password.length > 200) return err('Password can’t be longer than 200 characters.');
  if (body.website) return err('Sign-up failed.'); // a hidden field only bots fill in
  const invite = code ? await env.DB.prepare('SELECT role FROM invite_codes WHERE code = ?').bind(code).first() : null;
  const bad = nameProblem(username, !!invite && invite.role === 'admin');
  if (bad) return err(bad);

  if (await nameTaken(env, username)) return err('That username is already taken.');

  const t = now();
  // Sign-up is open to everyone. An invite code is optional (admin codes still give the admin role).
  if (!code) return openAccount(env, request, body, username, await hashPassword(password));
  // Claim one use of the code atomically.
  const claim = await env.DB.prepare(
    `UPDATE invite_codes SET uses = uses + 1 WHERE code = ? AND revoked = 0 AND uses < max_uses AND (expires_at IS NULL OR expires_at > ?)`
  ).bind(code, t).run();
  if (!invite || !claim.meta || claim.meta.changes !== 1) return err('That invite code is not valid, already used, or expired.');

  const { hash, salt } = await hashPassword(password);
  let userId;
  try {
    const res = await env.DB.prepare(
      'INSERT INTO users (username, password_hash, password_salt, role, invite_code, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(username, hash, salt, invite.role, code, t, t).run();
    userId = res.meta.last_row_id;
  } catch (e) {
    await env.DB.prepare('UPDATE invite_codes SET uses = uses - 1 WHERE code = ? AND uses > 0').bind(code).run();
    return err('That username is already taken.');
  }
  await startTrial(env, userId);
  await afterSignup(env, request, body, userId);
  await adoptFriendGames(env, request, userId);
  const cookie = await startSession(env, userId);
  return json({ ok: true, recoveryCode: await newRecoveryCode(env, userId), user: { id: userId, username, role: invite.role } }, 200, { 'set-cookie': cookie });
}

async function login(request, env) {
  const body = await readJson(request);
  const username = String(body.username || '').trim();
  const password = String(body.password || '');
  const generic = 'Wrong username or password.';
  if (!username || !password) return err(generic, 401);
  // From one network: 10 tries for one name, 60 for all names together (a whole class may share it). When a name is being
  // guessed from many networks, each gets only 3 tries for it, which still lets its owner in from home.
  const t = now(), net = await shortHash('login:' + networkOf(request)), name = await shortHash('name:' + username.toLowerCase());
  const here = `l:${net}:${name}`, all = [`l:${net}`, `n:${name}`];
  const [tries, netTries, nameTries] = await countTry(env, [here, ...all], t, LOCK_MINUTES * 60000);
  if (tries > (nameTries > 60 ? 3 : MAX_FAILED) || netTries > 60) {
    // A try that is turned away doesn't count: the wait ends however often its owner tries, and one name can't use up the whole network's 60.
    await uncount(env, [here, ...all], t);
    return err('Too many attempts. Try again in a few minutes.', 429);
  }
  const u = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
  if (!u) { await hashPassword(password); return err(generic, 401); }
  if (!(await checkPassword(password, u.password_hash, u.password_salt))) return err(generic, 401);
  await env.DB.prepare('DELETE FROM recover_log WHERE k IN (?, ?)').bind(here, 'p:' + u.id).run(); await uncount(env, all, t); // it was right, so it doesn't count
  if (u.disabled) return err('This account has been disabled.', 403);
  // They came with a Google account that is new here and said that this is their account: the password was right, so connect the two.
  if (body.google) { const { googleId, bad } = await googleAccount(request, env, body.google), no = bad || await connectGoogle(env, u.id, googleId); if (no) return no; }
  return logIn(request, env, u);
}
// A new password, chosen with a code or an email link: wrong tries with the old one no longer count, on any network.
const clearTries = async (env, u) => env.DB.prepare("DELETE FROM recover_log WHERE k = ?1 OR k LIKE 'l:%:' || ?2").bind('p:' + u.id, await shortHash('name:' + u.username.toLowerCase())).run();
async function logIn(request, env, u) {
  await env.DB.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?').bind(now(), u.id).run();
  await adoptFriendGames(env, request, u.id);
  const cookie = await startSession(env, u.id);
  return json({ ok: true, user: { id: u.id, username: u.username, role: u.role } }, 200, { 'set-cookie': cookie });
}

// ------------------------------------------------------------ sign in with Google
// On when GOOGLE_CLIENT_ID is set (wrangler.jsonc). Google's button gives the page a signed token (src/google-button.js),
// and src/google-token.js checks it. All that is kept is a one-way code of the Google account's number: no name, no email
// address. An account here is never found by its email address, only connected by someone who knows its password.
const GOOGLE_TABLE = 'CREATE TABLE IF NOT EXISTS google_accounts (google_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, created_at INTEGER NOT NULL)';
const GOOGLE_AGAIN = 'Please press the Google button again.';
const GOOGLE_COOKIE = 'cb_google';
let googleTable = false;
async function ensureGoogle(env) {
  if (googleTable) return;
  await env.DB.prepare(GOOGLE_TABLE).run();
  googleTable = true;
}
// The token has to be made for this browser: Google puts the nonce in it, which only fits this browser's cookie.
const googleNonce = secret => sha256('google-nonce:' + secret);
async function googleInfo(request, env) {
  if (!env.GOOGLE_CLIENT_ID) return json({ clientId: '' });
  await ensureGoogle(env);
  const user = await currentUser(request, env);
  const old = getCookie(request, GOOGLE_COOKIE), secret = /^[A-Za-z0-9_-]{43}$/.test(old || '') ? old : b64(randomBytes(32)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
  const mine = user ? await env.DB.prepare('SELECT password_hash != ?2 AS password, EXISTS (SELECT 1 FROM google_accounts WHERE user_id = ?1) AS linked FROM users WHERE id = ?1').bind(user.id, NO_PASSWORD).first() : null;
  return json({ clientId: env.GOOGLE_CLIENT_ID, nonce: await googleNonce(secret), ...(mine ? { linked: !!mine.linked, password: !!mine.password } : {}) }, 200,
    { 'set-cookie': `${GOOGLE_COOKIE}=${secret}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=86400` });
}
// Which Google account is this token for? Gives { googleId }, or { bad } with what to answer.
async function googleAccount(request, env, token) {
  if (!env.GOOGLE_CLIENT_ID) return { bad: err('Not found.', 404) };
  await ensureGoogle(env);
  const secret = getCookie(request, GOOGLE_COOKIE);
  let who;
  try { who = secret && await readGoogleToken(String(token || ''), { clientId: env.GOOGLE_CLIENT_ID, nonce: await googleNonce(secret), testKeys: env.TEST_GOOGLE_KEYS && JSON.parse(env.TEST_GOOGLE_KEYS) }); }
  catch (e) { await logError(env, 'server', 'google sign-in', e && e.message, e && e.stack); return { bad: err('Google can’t be reached right now. Please try again.', 503) }; }
  if (!who) return { bad: err(GOOGLE_AGAIN, 403) };
  return { googleId: await sha256('google:' + who.sub), iat: who.iat };
}
const googlePlayer = (env, googleId) => env.DB.prepare('SELECT u.id, u.username, u.role, u.disabled FROM google_accounts g JOIN users u ON u.id = g.user_id WHERE g.google_id = ?').bind(googleId).first();
// Gives an error response, or null when the two are connected.
async function connectGoogle(env, userId, googleId) {
  await env.DB.prepare('INSERT OR IGNORE INTO google_accounts (google_id, user_id, created_at) VALUES (?, ?, ?)').bind(googleId, userId, now()).run();
  const theirs = await googlePlayer(env, googleId);
  if (!theirs) return err('This CheckBlitz account is connected to another Google account. Log in without Google, and disconnect that one in Settings first.', 409);
  return theirs.id === userId ? null : err('That Google account is already connected to another CheckBlitz account.', 409);
}
async function googleAction(request, env, what) {
  const body = await readJson(request);
  if (what === 'login' || what === 'signup') {
    const { googleId, bad } = await googleAccount(request, env, body.google);
    if (bad) return bad;
    const u = await googlePlayer(env, googleId);
    if (u) return u.disabled ? err('This account has been disabled.', 403) : logIn(request, env, u); // also when the answer to their sign-up got lost
    if (what === 'login') return json({ ok: true, isNew: true });
    const username = String(body.username || '').trim();
    if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) return err('Username must be 3–20 letters, numbers, _ or -.');
    if (body.website) return err('Sign-up failed.'); // a hidden field only bots fill in
    const rude = nameProblem(username, false);
    if (rude) return err(rude);
    if (await nameTaken(env, username)) return err('That username is already taken.');
    return openAccount(env, request, body, username, { hash: NO_PASSWORD, salt: '' }, googleId);
  }
  const user = await currentUser(request, env);
  if (!user) return err('Not logged in.', 401);
  if (what === 'connect') {
    const { googleId, bad } = await googleAccount(request, env, body.google);
    return bad || await confirmPassword(env, user.id, String(body.password || ''), 'That password is not right.') || await connectGoogle(env, user.id, googleId) || json({ ok: true });
  }
  if (what === 'disconnect') { // only with a password, so nobody shuts themselves out
    if (!env.GOOGLE_CLIENT_ID) return err('Not found.', 404);
    await ensureGoogle(env);
    const wrong = await confirmPassword(env, user.id, String(body.password || ''), 'That password is not right.');
    if (wrong) return wrong;
    await env.DB.prepare('DELETE FROM google_accounts WHERE user_id = ?').bind(user.id).run();
    return json({ ok: true });
  }
  // The first password of an account made with Google. Google is asked again just before, so someone at a device that was
  // left logged in can't do it.
  const next = String(body.next || '');
  if (next.length < 8) return err('Password must be at least 8 characters.');
  if (next.length > 200) return err('Password can’t be longer than 200 characters.');
  const { googleId, iat, bad } = await googleAccount(request, env, body.google);
  if (bad) return bad;
  const owner = await googlePlayer(env, googleId);
  if (!owner || owner.id !== user.id) return err('That is not the Google account you log in with.', 403);
  if (now() - iat > 15 * 60000) return err(GOOGLE_AGAIN, 403);
  const { hash, salt } = await hashPassword(next);
  const [set] = await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ? AND password_hash = ?').bind(hash, salt, user.id, NO_PASSWORD),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, await sha256(getCookie(request, SESSION_COOKIE))),
  ]);
  return set.meta.changes ? json({ ok: true }) : err('Your account already has a password.', 409);
}
// The log-in page and Settings when the button is on. Google's window has to be able to answer the page, and its script and
// button come from another site: the cross-origin isolation headers would block both. These pages don't use the engine.
// Without a version, a browser never goes on with a copy it saved with the old headers (src/sw.js).
function withGoogle(env, res) {
  if (!env.GOOGLE_CLIENT_ID || !res.ok) return res;
  res.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  for (const h of ['Cross-Origin-Embedder-Policy', 'x-page-version']) res.headers.delete(h);
  return res;
}

async function logout(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
}

async function changePassword(request, env, user) {
  const body = await readJson(request);
  const current = String(body.current || ''), next = String(body.next || '');
  if (next.length < 8 || next.length > 200) return err('New password must be at least 8 characters.');
  const wrong = await confirmPassword(env, user.id, current, 'Current password is wrong.');
  if (wrong) return wrong;
  const fresh = await hashPassword(next);
  // Every other device is logged out, in case someone else knew the old password.
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').bind(fresh.hash, fresh.salt, user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, await sha256(getCookie(request, SESSION_COOKIE))),
  ]);
  return json({ ok: true });
}

// ------------------------------------------------------------ changing your username
// Everything a player owns is stored under their account number, so a new name shows everywhere at once. Old names
// stay with the account: nobody else can take one and pass as that player, and old invite and profile links still work.
const NAME_CHANGES = 3, NAME_CHANGE_DAYS = 30;
let nameTable = false;
async function ensureNameTable(env) {
  if (nameTable) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS username_changes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, old_name TEXT NOT NULL COLLATE NOCASE, changed_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_username_changes_name ON username_changes(old_name)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_username_changes_user ON username_changes(user_id, changed_at)'),
  ]);
  nameTable = true;
}
// Is this name used, now or before, by someone other than `userId`?
async function nameTaken(env, name, userId = 0) {
  await ensureNameTable(env);
  return !!(await env.DB.prepare('SELECT 1 FROM users WHERE username = ?1 AND id != ?2 UNION ALL SELECT 1 FROM username_changes WHERE old_name = ?1 AND user_id != ?2 LIMIT 1').bind(name, userId).first());
}
// The id of the player with the name ?2, or who used to have it: a page can still show the old one.
const NAMED = 'COALESCE((SELECT id FROM users WHERE username = ?2), (SELECT user_id FROM username_changes WHERE old_name = ?2 LIMIT 1))';
// The active player with this name, or who used to have it.
async function playerByName(env, name) {
  const cols = 'SELECT u.id, u.username, u.role, u.created_at FROM users u';
  const u = await env.DB.prepare(cols + ' WHERE u.username = ? AND u.disabled = 0').bind(name).first();
  if (u) return u;
  await ensureNameTable(env);
  return env.DB.prepare(cols + ' JOIN username_changes c ON c.user_id = u.id WHERE c.old_name = ? AND u.disabled = 0 LIMIT 1').bind(name).first();
}
async function changeUsername(request, env, user) {
  const body = await readJson(request);
  const username = String(body.username || '').trim();
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) return err('Username must be 3–20 letters, numbers, _ or -.');
  if (username === user.username) return err('That is already your username.');
  const bad = nameProblem(username, user.role === 'admin'); // names chosen before this check was made stay as they are
  if (bad) return err(bad);
  const wrong = await confirmPassword(env, user.id, String(body.password || ''), 'That password is not right.');
  if (wrong) return wrong;
  if (await nameTaken(env, username, user.id)) return err('That username is already taken.');
  const t = now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM username_changes WHERE user_id = ? AND changed_at > ?').bind(user.id, t - NAME_CHANGE_DAYS * 86400000).first();
  if (recent.n >= NAME_CHANGES) return err(`You can change your username ${NAME_CHANGES} times in ${NAME_CHANGE_DAYS} days. Please try again later.`, 429);
  try {
    // Counted again in the same step, for changes sent at the same moment.
    const left = `(SELECT COUNT(*) FROM username_changes WHERE user_id = ?1 AND changed_at > ?2) < ${NAME_CHANGES}`, since = t - NAME_CHANGE_DAYS * 86400000;
    const [done] = await env.DB.batch([
      env.DB.prepare(`UPDATE users SET username = ?3 WHERE id = ?1 AND ${left}`).bind(user.id, since, username),
      env.DB.prepare(`INSERT INTO username_changes (user_id, old_name, changed_at) SELECT ?1, ?3, ?4 WHERE ${left}`).bind(user.id, since, user.username, t),
    ]);
    if (!done.meta.changes) return err(`You can change your username ${NAME_CHANGES} times in ${NAME_CHANGE_DAYS} days. Please try again later.`, 429);
    // Rooms and clubs that are open on someone's screen show the new name too.
    await ensureRoomTables(env);
    await env.DB.prepare('UPDATE rooms SET ver = ver + 1, redo = redo + 1 WHERE id IN (SELECT room_id FROM room_members WHERE user_id = ?)').bind(user.id).run();
  } catch (e) {
    if (/UNIQUE/i.test(e && e.message)) return err('That username is already taken.'); // someone took it a moment ago
    throw e;
  }
  return json({ ok: true, username });
}

// ------------------------------------------------------------ friends, blocking and reports
// Everything is stored by account number, so it survives a change of username. Players find each other only by exact
// username, and a request carries no text, so a stranger can't write to anyone. Nobody is told when they are
// declined, removed, blocked or reported: a request that was declined, or sent to someone who blocked you, goes on
// looking "sent" to the person who sent it.
// Tables are created on first use, so no manual migration is needed.
const FRIENDS_MAX = 200, REQUESTS_A_DAY = 20, REQUEST_AGAIN_DAYS = 30, BLOCKS_MAX = 500, REPORTS_A_DAY = 5;
const REPORT_REASONS = ['cheating', 'username', 'behaviour', 'pretending', 'other']; // names in src/profile.html and src/admin.html
let socialReady = false;
async function ensureSocialTables(env) {
  if (socialReady) return;
  await env.DB.batch([
    // One row per pair of friends, the lower account number first.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS friends (a_id INTEGER NOT NULL, b_id INTEGER NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (a_id, b_id))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_friends_b ON friends(b_id)'),
    // One row per sender and receiver. Declined and cancelled requests are kept, so they can't be sent over and over.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS friend_requests (from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, t INTEGER NOT NULL, declined_at INTEGER, cancelled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (from_id, to_id))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_id)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS blocks (user_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, blocked_id))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked_id)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS player_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, reporter_id INTEGER, target_id INTEGER NOT NULL, target_name TEXT NOT NULL, reason TEXT NOT NULL, note TEXT, done INTEGER NOT NULL DEFAULT 0)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_player_reports_by ON player_reports(reporter_id, t)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS friend_challenges (game_id TEXT PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, t INTEGER NOT NULL, declined_at INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_friend_challenges_from ON friend_challenges(from_id, t)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_friend_challenges_to ON friend_challenges(to_id, t)'),
  ]);
  // Reports about a message in a room: which message, and a copy of it with the few before it (JSON).
  for (const c of ['msg_id INTEGER', 'context TEXT']) try { await env.DB.prepare('ALTER TABLE player_reports ADD COLUMN ' + c).run(); } catch (e) { /* already there */ }
  socialReady = true;
}
// Requests waiting for this player's answer. Ones from people they blocked stay hidden.
const INCOMING_SQL = `FROM friend_requests r JOIN users u ON u.id = r.from_id AND u.disabled = 0
  WHERE r.to_id = ?1 AND r.declined_at IS NULL AND r.cancelled = 0 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = ?1 AND b.blocked_id = r.from_id)`;
async function requestCount(env, userId) {
  await ensureSocialTables(env);
  return (await env.DB.prepare('SELECT COUNT(*) AS n ' + INCOMING_SQL).bind(userId).first()).n;
}
async function friendsData(env, user) {
  await ensureSocialTables(env);
  const all = q => env.DB.prepare(q).bind(user.id).all().then(r => r.results.map(u => u.username));
  const [friends, incoming, outgoing, blocked, games, live] = await Promise.all([
    all('SELECT u.username FROM friends f JOIN users u ON u.id = CASE WHEN f.a_id = ?1 THEN f.b_id ELSE f.a_id END WHERE (f.a_id = ?1 OR f.b_id = ?1) AND u.disabled = 0 ORDER BY u.username COLLATE NOCASE'),
    all(`SELECT u.username ${INCOMING_SQL} ORDER BY r.t DESC LIMIT 100`),
    all('SELECT u.username FROM friend_requests r JOIN users u ON u.id = r.to_id AND u.disabled = 0 WHERE r.from_id = ?1 AND r.cancelled = 0 ORDER BY r.t DESC LIMIT 200'),
    all('SELECT u.username FROM blocks b JOIN users u ON u.id = b.blocked_id AND u.disabled = 0 WHERE b.user_id = ?1 ORDER BY u.username COLLATE NOCASE'),
    friendGames(env, user.id),
    liveFriends(env, user.id),
  ]);
  return { friends, incoming, outgoing, blocked, ...games, live };
}
// How the viewer stands with another player, for the buttons on their profile.
async function relationTo(env, userId, otherId) {
  await ensureSocialTables(env);
  const r = await env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM friends WHERE a_id = MIN(?1, ?2) AND b_id = MAX(?1, ?2)) AS friend,
    EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ?1 AND to_id = ?2 AND cancelled = 0) AS sent,
    EXISTS (SELECT 1 FROM friend_requests WHERE from_id = ?2 AND to_id = ?1 AND cancelled = 0 AND declined_at IS NULL) AS received,
    EXISTS (SELECT 1 FROM blocks WHERE user_id = ?1 AND blocked_id = ?2) AS blocked`).bind(userId, otherId).first();
  return r.blocked ? 'blocked' : r.friend ? 'friend' : r.received ? 'received' : r.sent ? 'sent' : 'none';
}
// Before two players are put in a game together: an error response if either has blocked the other, or null.
// The person who was blocked only hears that they can't join.
async function blockedApart(env, user, otherIds, refusal) {
  const ids = [...new Set(otherIds)].filter(id => id && id !== user.id);
  if (!ids.length) return null;
  await ensureSocialTables(env);
  const { results } = await env.DB.prepare(`SELECT b.user_id, u.username FROM blocks b JOIN users u ON u.id = b.blocked_id
    WHERE (b.user_id = ?1 AND b.blocked_id IN (SELECT value FROM json_each(?2))) OR (b.blocked_id = ?1 AND b.user_id IN (SELECT value FROM json_each(?2)))`).bind(user.id, JSON.stringify(ids)).all();
  if (!results.length) return null;
  const mine = results.find(r => r.user_id === user.id);
  return err(mine ? `You blocked ${mine.username}. Unblock them on your Friends page to play together.` : refusal, 403);
}
async function hasBlocked(env, userId, otherId) {
  await ensureSocialTables(env);
  return !!(await env.DB.prepare('SELECT 1 FROM blocks WHERE user_id = ? AND blocked_id = ?').bind(userId, otherId).first());
}
async function blockPlayer(env, user, other) {
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM blocks WHERE user_id = ?').bind(user.id).first();
  if (n.n >= BLOCKS_MAX) return err(`You can block up to ${BLOCKS_MAX} players.`, 409);
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO blocks (user_id, blocked_id, t) VALUES (?, ?, ?)').bind(user.id, other.id, now()),
    env.DB.prepare('DELETE FROM friends WHERE a_id = MIN(?1, ?2) AND b_id = MAX(?1, ?2)').bind(user.id, other.id),
    // Kept as cancelled: blocking and unblocking is no way round a "no" or the daily limit.
    env.DB.prepare('UPDATE friend_requests SET cancelled = 1 WHERE from_id = ? AND to_id = ?').bind(user.id, other.id),
  ]);
  await cancelChallenges(env, BETWEEN_SQL, user.id, other.id);
  return null;
}
const TOO_MANY_REQUESTS = 'You’ve sent a lot of friend requests today. Please try again tomorrow.', TOO_MANY_REPORTS = 'You’ve sent a lot of reports today. Please try again tomorrow.';
async function sendFriendRequest(env, user, other) {
  const rel = await relationTo(env, user.id, other.id), t = now();
  if (rel === 'blocked') return err(`You blocked ${other.username}. Unblock them first.`, 409);
  if (rel === 'friend' || rel === 'sent') return null;
  if (rel === 'received') return acceptFriend(env, user, other); // they asked first
  const n = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM friend_requests WHERE from_id = ?1 AND t > ?2) AS today,
    (SELECT COUNT(*) FROM friends WHERE a_id = ?1 OR b_id = ?1) AS friends`).bind(user.id, t - DAY).first();
  if (n.friends >= FRIENDS_MAX) return err(`You can have up to ${FRIENDS_MAX} friends.`, 409);
  if (n.today >= REQUESTS_A_DAY) return err(TOO_MANY_REQUESTS, 429);
  // Asking again after a "no" only reaches the other player once some time has passed.
  // Counted again in the same moment, so that many sent at once don't get past the limit.
  const r = await env.DB.prepare(`INSERT INTO friend_requests (from_id, to_id, t) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM friend_requests WHERE from_id = ?1 AND t > ?5) < ${REQUESTS_A_DAY} ON CONFLICT (from_id, to_id) DO UPDATE SET t = excluded.t, cancelled = 0,
    declined_at = CASE WHEN declined_at < ?4 THEN NULL ELSE declined_at END`).bind(user.id, other.id, t, t - REQUEST_AGAIN_DAYS * DAY, t - DAY).run();
  return r.meta.changes ? null : err(TOO_MANY_REQUESTS, 429);
}
async function acceptFriend(env, user, other) {
  const waiting = `FROM friend_requests r WHERE r.from_id = ?2 AND r.to_id = ?1 AND r.declined_at IS NULL AND r.cancelled = 0
    AND NOT EXISTS (SELECT 1 FROM blocks WHERE (user_id = ?1 AND blocked_id = ?2) OR (user_id = ?2 AND blocked_id = ?1))`;
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM friends WHERE a_id = ?1 OR b_id = ?1').bind(user.id).first();
  if (n.n >= FRIENDS_MAX) return err(`You can have up to ${FRIENDS_MAX} friends.`, 409);
  const [added] = await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO friends (a_id, b_id, since) SELECT MIN(?1, ?2), MAX(?1, ?2), ?3 ${waiting}`).bind(user.id, other.id, now()),
    // Only once they are friends: a request that was turned down stays turned down.
    env.DB.prepare('DELETE FROM friend_requests WHERE ((from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1)) AND EXISTS (SELECT 1 FROM friends WHERE a_id = MIN(?1, ?2) AND b_id = MAX(?1, ?2))').bind(user.id, other.id),
  ]);
  return added.meta.changes || (await relationTo(env, user.id, other.id)) === 'friend' ? null : err('That request is no longer there.', 409);
}
async function friendsAction(request, env, user) {
  const b = await readJson(request);
  const other = await playerByName(env, String(b.name || '').trim().slice(0, 40));
  if (!other) return err('No player with that name.', 404);
  if (other.id === user.id) return err('That’s you!');
  await ensureSocialTables(env);
  let bad = null;
  if (b.action === 'add') bad = await sendFriendRequest(env, user, other);
  else if (b.action === 'accept') bad = await acceptFriend(env, user, other);
  else if (b.action === 'decline') await env.DB.prepare('UPDATE friend_requests SET declined_at = ? WHERE from_id = ? AND to_id = ? AND declined_at IS NULL').bind(now(), other.id, user.id).run();
  else if (b.action === 'cancel') await env.DB.prepare('UPDATE friend_requests SET cancelled = 1 WHERE from_id = ? AND to_id = ?').bind(user.id, other.id).run();
  else if (b.action === 'remove') {
    await env.DB.prepare('DELETE FROM friends WHERE a_id = MIN(?1, ?2) AND b_id = MAX(?1, ?2)').bind(user.id, other.id).run();
    await cancelChallenges(env, BETWEEN_SQL, user.id, other.id);
  }
  else if (b.action === 'block') bad = await blockPlayer(env, user, other);
  // Requests they sent while blocked go too, so unblocking doesn't bring up an old one.
  else if (b.action === 'unblock') await env.DB.batch([
    env.DB.prepare('DELETE FROM friend_requests WHERE from_id = ?2 AND to_id = ?1 AND EXISTS (SELECT 1 FROM blocks WHERE user_id = ?1 AND blocked_id = ?2)').bind(user.id, other.id),
    env.DB.prepare('DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?').bind(user.id, other.id),
  ]);
  else return err('Unknown action.');
  return bad || json({ ok: true, name: other.username, relation: await relationTo(env, user.id, other.id), ...(await friendsData(env, user)) });
}
// ------------------------------------------------------------ challenging a friend from the friends list
// A challenge is an ordinary online game (see "play friends online") that only one friend can join, for a day.
// It is quiet on purpose: no pop-up, sound or push message, only a small dot on the account button and a line in its
// menu. Someone who says "not now" isn't given away: the challenge goes on looking unanswered to the person who sent it.
const CHALLENGES_OPEN = 3, CHALLENGES_AN_HOUR = 30, CHALLENGES_SAME_AN_HOUR = 5;
const ARE_FRIENDS_SQL = 'EXISTS (SELECT 1 FROM friends f WHERE f.a_id = MIN(c.from_id, c.to_id) AND f.b_id = MAX(c.from_id, c.to_id))';
const BETWEEN_SQL = '((from_id = ?2 AND to_id = ?3) OR (from_id = ?3 AND to_id = ?2))';
const cancelChallenges = async (env, where, ...args) => {
  await ensureExtraTables(env);
  await env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Cancelled', updated_at = ?1, ver = ver + 1
    WHERE status = 'waiting' AND id IN (SELECT game_id FROM friend_challenges WHERE ${where})`).bind(now(), ...args).run();
};
// Challenges waiting between this player and their friends, and challenge games being played now.
async function friendGames(env, userId) {
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(`SELECT c.game_id, c.from_id, c.declined_at, u.username, o.status, o.variant, o.base_ms, o.inc_ms
    FROM friend_challenges c JOIN online_games o ON o.id = c.game_id JOIN users u ON u.id = CASE WHEN c.from_id = ?1 THEN c.to_id ELSE c.from_id END AND u.disabled = 0
    WHERE (c.from_id = ?1 OR c.to_id = ?1) AND ${ARE_FRIENDS_SQL} AND ((o.status = 'waiting' AND c.t > ?2) OR (o.status = 'active' AND o.updated_at > ?2)) ORDER BY c.t DESC LIMIT 50`).bind(userId, now() - DAY).all();
  const game = g => ({ id: g.game_id, name: g.username, variant: g.variant, base: g.base_ms, inc: g.inc_ms });
  return {
    challenges: results.filter(g => g.status === 'waiting' && (g.from_id === userId || !g.declined_at)).map(g => ({ ...game(g), mine: g.from_id === userId })),
    playing: results.filter(g => g.status === 'active').map(game),
  };
}
// For the account menu on every page: friends who want to play, and a friend who has just said yes to this player.
async function friendNews(env, userId) {
  await ensureSocialTables(env);
  await ensureExtraTables(env);
  await ensureRoomTables(env);
  const [any, { results }, joined] = await Promise.all([
    env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM friends WHERE a_id = ?1 OR b_id = ?1) AS n,
      EXISTS (SELECT 1 FROM online_games WHERE (white_id = ?1 OR black_id = ?1) AND creator_id = ?1 AND status = 'waiting' AND created_at > ?2) AS link`).bind(userId, now() - DAY).first(),
    env.DB.prepare(`SELECT c.game_id, u.username, o.status FROM friend_challenges c JOIN online_games o ON o.id = c.game_id
      JOIN users u ON u.id = CASE WHEN c.from_id = ?1 THEN c.to_id ELSE c.from_id END AND u.disabled = 0
      WHERE ${ARE_FRIENDS_SQL} AND c.t > ?2 AND ((c.to_id = ?1 AND c.declined_at IS NULL AND o.status = 'waiting')
        OR (c.from_id = ?1 AND o.status = 'active' AND instr(o.moves, ' ') = 0 AND o.updated_at > ?3)) ORDER BY c.t DESC LIMIT 20`).bind(userId, now() - DAY, now() - 3600000).all(),
    // Someone opened this player's link and is waiting for them. (Room games are shown in the
    // room. Rematches and tournament games start with both players, so they have no change, ver, for someone joining.)
    env.DB.prepare(`SELECT o.id AS game_id, COALESCE(u.username, 'Your friend') AS username FROM online_games o LEFT JOIN users u ON u.id = CASE WHEN o.white_id = ?1 THEN o.black_id ELSE o.white_id END
      WHERE (o.white_id = ?1 OR o.black_id = ?1) AND o.creator_id = ?1 AND o.status = 'active' AND instr(o.moves, ' ') = 0 AND o.ver > (o.moves != '') AND o.updated_at > ?2
      AND NOT EXISTS (SELECT 1 FROM room_games g WHERE g.game_id = o.id) AND NOT EXISTS (SELECT 1 FROM friend_challenges c WHERE c.game_id = o.id) ORDER BY o.updated_at DESC LIMIT 1`).bind(userId, now() - 3600000).first(),
  ]);
  const ready = results.find(r => r.status === 'active') || joined;
  // friends: whether open pages should keep looking for news.
  return { friends: !!(any.n || any.link), waiting: results.filter(r => r.status === 'waiting').map(r => r.username), ready: ready ? { id: ready.game_id, name: ready.username } : null };
}
async function friendChallenge(request, env, user) {
  const b = await readJson(request), t = now();
  const other = await playerByName(env, String(b.name || '').trim().slice(0, 40));
  if (!other) return err('No player with that name.', 404);
  if (other.id === user.id) return err('You can’t play yourself.');
  await ensureExtraTables(env);
  const rel = await relationTo(env, user.id, other.id);
  if (rel !== 'friend') return err(rel === 'blocked' ? `You blocked ${other.username}. Unblock them first.` : `${other.username} isn’t in your friends list.`, 403);
  const { results } = await env.DB.prepare(`SELECT c.*, o.status, o.ver FROM friend_challenges c JOIN online_games o ON o.id = c.game_id
    WHERE (c.from_id = ?1 OR (c.from_id = ?2 AND c.to_id = ?1)) AND c.t > ?3 ORDER BY c.t DESC`).bind(user.id, other.id, t - DAY).all();
  // They challenged you first: then you both want to play, so that game starts.
  const theirs = results.find(c => c.from_id === other.id && c.status === 'waiting' && !c.declined_at);
  if (theirs) return onlineAction(new Request(request.url), env, user, theirs.game_id, 'join');
  const mine = results.filter(c => c.from_id === user.id), open = mine.filter(c => c.status === 'waiting'), hour = mine.filter(c => c.t > t - 3600000);
  if (!open.some(c => c.to_id === other.id)) { // tapping twice sends one challenge
    const full = () => err(`You can challenge ${CHALLENGES_OPEN} friends at a time. Cancel one first.`, 409);
    if (open.length >= CHALLENGES_OPEN) return full();
    if (hour.length >= CHALLENGES_AN_HOUR || hour.filter(c => c.to_id === other.id).length >= CHALLENGES_SAME_AN_HOUR) return err('That’s a lot of challenges. Please try again later.', 429);
    const g = newOnlineGame(env, user, b);
    // One they sent that you said "not now" to makes way for yours.
    await cancelChallenges(env, 'from_id = ?2 AND to_id = ?3', other.id, user.id);
    // Counted again in the same step, for challenges sent at the same moment; without the challenge its game goes too.
    const waiting = "SELECT c.to_id FROM friend_challenges c JOIN online_games o ON o.id = c.game_id WHERE c.from_id = ?2 AND c.t > ?5 AND o.status = 'waiting'";
    const [, sent] = await env.DB.batch([g.insert,
      env.DB.prepare(`INSERT INTO friend_challenges (game_id, from_id, to_id, t) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM (${waiting})) < ${CHALLENGES_OPEN} AND ?3 NOT IN (${waiting})`).bind(g.id, user.id, other.id, t, t - DAY),
      env.DB.prepare('DELETE FROM online_games WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM friend_challenges WHERE game_id = ?1)').bind(g.id)]);
    if (!sent.meta.changes && !(await env.DB.prepare(`SELECT 1 FROM friend_challenges c JOIN online_games o ON o.id = c.game_id WHERE c.from_id = ? AND c.to_id = ? AND c.t > ? AND o.status = 'waiting'`).bind(user.id, other.id, t - DAY).first())) return full();
  }
  return json({ ok: true, name: other.username, ...(await friendsData(env, user)) });
}
// Cancel your own challenge, or say "not now" to a friend's.
async function friendChallengeEnd(request, env, user) {
  const id = String((await readJson(request)).game || '').slice(0, 20);
  await ensureSocialTables(env);
  await cancelChallenges(env, 'game_id = ?2 AND from_id = ?3', id, user.id);
  await env.DB.prepare('UPDATE friend_challenges SET declined_at = ? WHERE game_id = ? AND to_id = ? AND declined_at IS NULL').bind(now(), id, user.id).run();
  return json({ ok: true, ...(await friendsData(env, user)) });
}
// ------------------------------------------------------------ rivals: two friends' games against each other (/rivals)
// Only for two players who are friends right now. Everyone else gets the same answer, whether they were removed or blocked,
// or the account is gone or never existed. Friends again later: their games are still there, so the score is too.
async function rival(env, user, name) {
  await ensureSocialTables(env);
  await ensureExtraTables(env);
  const other = await playerByName(env, String(name || '').trim().slice(0, 40));
  if (!other || other.id === user.id || (await relationTo(env, user.id, other.id)) !== 'friend') return json({ error: 'This page is for you and someone in your friends list.', gone: true }, 403);
  // The same games as in Stats: finished ones in which both players moved.
  const [{ results }, now] = await Promise.all([
    env.DB.prepare(`SELECT id, white_id = ?1 AS white, result, termination, length(moves) - length(replace(moves, ' ', '')) + 1 AS plies, updated_at AS t FROM online_games
      WHERE ((white_id = ?1 AND black_id = ?2) OR (white_id = ?2 AND black_id = ?1)) AND status = 'finished' AND instr(moves, ' ') > 0 ORDER BY updated_at, created_at`).bind(user.id, other.id).all(),
    friendGames(env, user.id),
  ]);
  const score = rivalry(results.map(g => ({ ...g, white: !!g.white }))), best = score.best;
  if (best) {
    const [g, copy] = await Promise.all([
      env.DB.prepare('SELECT moves, start_fen FROM online_games WHERE id = ?').bind(best.id).first(),
      env.DB.prepare("SELECT id FROM games WHERE user_id = ? AND CASE WHEN json_valid(extra) THEN json_extract(extra, '$.online') END = ? LIMIT 1").bind(user.id, best.id).first(),
    ]);
    Object.assign(best, { moves: g.moves, startFen: g.start_fen, saved: copy ? copy.id : null });
  }
  const between = list => list.find(g => g.name === other.username) || null, on = between(now.playing);
  return json({ name: other.username, ...score, playing: on && on.id, challenge: between(now.challenges) });
}
async function challengeOf(env, gameId) {
  await ensureSocialTables(env);
  return env.DB.prepare(`SELECT c.*, u.username AS to_name, ${ARE_FRIENDS_SQL} AS friends FROM friend_challenges c JOIN users u ON u.id = c.to_id WHERE c.game_id = ?`).bind(gameId).first();
}
// Runs with the timed jobs: challenges nobody answered lapse after a day.
async function challengeCleanup(env) {
  await ensureSocialTables(env);
  await cancelChallenges(env, 't < ?2', now() - DAY);
  await env.DB.prepare('DELETE FROM friend_challenges WHERE t < ?').bind(now() - 7 * DAY).run();
}
// Reports go to the admin page. The reported player is not told.
async function reportPlayer(request, env, user) {
  const b = await readJson(request);
  const other = await playerByName(env, String(b.name || '').trim().slice(0, 40));
  if (!other) return err('No player with that name.', 404);
  if (other.id === user.id) return err('You can’t report yourself.');
  if (!REPORT_REASONS.includes(b.reason)) return err('Please choose a reason.');
  const note = String(b.note || '').trim();
  if (note.length > 500) return err('Please keep the details under 500 characters.');
  await ensureSocialTables(env);
  const t = now();
  const n = await env.DB.prepare('SELECT COUNT(*) AS today, COALESCE(SUM(target_id = ?2 AND done = 0 AND reason = ?4), 0) AS same FROM player_reports WHERE reporter_id = ?1 AND (t > ?3 OR (target_id = ?2 AND done = 0 AND reason = ?4))')
    .bind(user.id, other.id, t - DAY, b.reason).first();
  if (n.same) return err('You already reported this player for that. It’s waiting to be looked at.', 409);
  if (n.today >= REPORTS_A_DAY) return err(TOO_MANY_REPORTS, 429);
  const made = await env.DB.prepare(`INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note) SELECT ?1, ?2, ?3, ?4, ?5, ?6
    WHERE (SELECT COUNT(*) FROM player_reports WHERE reporter_id = ?2 AND t > ?7) < ${REPORTS_A_DAY}`).bind(t, user.id, other.id, other.username, b.reason, note || null, t - DAY).run();
  if (!made.meta.changes) return err(TOO_MANY_REPORTS, 429);
  const bad = b.block ? await blockPlayer(env, user, other) : null;
  const blocked = !!b.block && !bad;
  return json({ ok: true, blocked, reply: reportReply(b.reason, 'player', blocked), relation: await relationTo(env, user.id, other.id) });
}
async function adminReports(env) {
  await ensureRoomTables(env);
  await ensurePlayerPuzzles(env);
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(`SELECT r.id, r.t, r.reason, r.note, r.done, r.context, r.target_name, m.id AS msg, m.removed AS msg_removed, (SELECT 1 FROM rooms c WHERE c.id = json_extract(r.context, '$.club')) AS club_open, (SELECT 1 FROM player_puzzles p WHERE p.id = json_extract(r.context, '$.puzzle') AND p.hidden = 0) AS puzzle_open, (SELECT 1 FROM game_shares s WHERE s.token = json_extract(r.context, '$.share')) AS share_open, t.username AS target, t.disabled, b.username AS reporter,
      (SELECT COUNT(DISTINCT x.reporter_id) FROM player_reports x WHERE x.target_id = r.target_id) AS reporters
    FROM player_reports r LEFT JOIN users t ON t.id = r.target_id LEFT JOIN users b ON b.id = r.reporter_id LEFT JOIN room_messages m ON m.id = r.msg_id ORDER BY r.done, r.t DESC LIMIT 100`).all();
  const open = await env.DB.prepare('SELECT COUNT(*) AS n FROM player_reports WHERE done = 0').first();
  return json({ reports: results, open: open.n });
}
async function adminReportAction(request, env) {
  await ensureRoomTables(env);
  const b = await readJson(request), id = parseInt(b.id, 10);
  if (b.action === 'unsend') await env.DB.batch([ // takes the reported message out of its room
    env.DB.prepare('UPDATE rooms SET ver = ver + 1, redo = redo + 1 WHERE id = (SELECT m.room_id FROM player_reports r JOIN room_messages m ON m.id = r.msg_id WHERE r.id = ?)').bind(id),
    env.DB.prepare('UPDATE room_messages SET removed = 1 WHERE id = (SELECT msg_id FROM player_reports WHERE id = ?)').bind(id),
  ]);
  if (b.action === 'close') { // deletes the club that was reported
    const c = await env.DB.prepare("SELECT c.id FROM player_reports r JOIN rooms c ON c.id = json_extract(r.context, '$.club') WHERE r.id = ?").bind(id).first();
    if (c) await env.DB.batch(deleteRooms(env, 'id = ?2', c.id));
  }
  if (b.action === 'puzzle') { // takes the reported puzzle off the site
    await ensurePlayerPuzzles(env);
    await env.DB.prepare("UPDATE player_puzzles SET hidden = 1 WHERE id = (SELECT json_extract(context, '$.puzzle') FROM player_reports WHERE id = ?)").bind(id).run();
  }
  if (b.action === 'share') { // takes the page of the reported game off the site; the game itself stays with its player
    await ensureExtraTables(env); await ensureShareImages(env);
    const token = "(SELECT json_extract(context, '$.share') FROM player_reports WHERE id = ?1)";
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM share_images WHERE token = ${token}`).bind(id),
      env.DB.prepare(`UPDATE game_shares SET token = '${SHARE_OFF}' || game_id WHERE token = ${token}`).bind(id),
    ]);
  }
  if (b.action === 'done') await env.DB.prepare('UPDATE player_reports SET done = 1 WHERE id = ?').bind(id).run();
  else if (b.action === 'delete') await env.DB.prepare('DELETE FROM player_reports WHERE id = ?').bind(id).run();
  return adminReports(env);
}

// ------------------------------------------------------------ API: admin
async function adminListCodes(env) {
  const { results } = await env.DB.prepare(
    `SELECT c.code, c.role, c.note, c.max_uses, c.uses, c.revoked, c.expires_at, c.created_at,
            (SELECT group_concat(u.username, ', ') FROM users u WHERE u.invite_code = c.code) AS used_by
     FROM invite_codes c ORDER BY c.created_at DESC LIMIT 500`
  ).all();
  return json({ codes: results });
}
async function adminCreateCodes(request, env, user) {
  const body = await readJson(request);
  const count = Math.min(50, Math.max(1, parseInt(body.count, 10) || 1));
  const maxUses = Math.min(1000, Math.max(1, parseInt(body.max_uses, 10) || 1));
  const days = parseInt(body.expires_days, 10);
  const expires = days > 0 ? now() + Math.min(days, 3650) * 86400000 : null;
  const role = body.role === 'admin' ? 'admin' : 'player';
  const note = String(body.note || '').slice(0, 120) || null;
  const t = now();
  const codes = [];
  const stmts = [];
  for (let i = 0; i < count; i++) {
    const code = makeCode();
    codes.push(code);
    stmts.push(env.DB.prepare(
      'INSERT INTO invite_codes (code, role, note, max_uses, uses, revoked, expires_at, created_by, created_at) VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?)'
    ).bind(code, role, note, maxUses, expires, user.id, t));
  }
  await env.DB.batch(stmts);
  return json({ ok: true, codes });
}
async function adminRevokeCode(env, code) {
  await env.DB.prepare('UPDATE invite_codes SET revoked = 1 WHERE code = ?').bind(normCode(code)).run();
  return json({ ok: true });
}
async function adminListUsers(env) {
  const { results } = await env.DB.prepare(
    'SELECT id, username, role, disabled, invite_code, created_at, last_login_at FROM users ORDER BY created_at DESC LIMIT 1000'
  ).all();
  return json({ users: results });
}
async function adminUpdateUser(request, env, admin, id) {
  const body = await readJson(request);
  const uid = parseInt(id, 10);
  if (uid === admin.id) return err("You can't change your own account here.");
  const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(uid).first();
  if (!target) return err('User not found.', 404);
  const stmts = [];
  if (typeof body.disabled === 'boolean') {
    // What they wrote in rooms disappears from open pages too.
    await ensureRoomTables(env);
    stmts.push(env.DB.prepare('UPDATE rooms SET ver = ver + 1, redo = redo + 1 WHERE id IN (SELECT room_id FROM room_members WHERE user_id = ?)').bind(uid));
    stmts.push(env.DB.prepare('UPDATE users SET disabled = ? WHERE id = ?').bind(body.disabled ? 1 : 0, uid));
    if (body.disabled) stmts.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid));
  }
  if (body.role === 'admin' || body.role === 'player') {
    stmts.push(env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(body.role, uid));
  }
  if (typeof body.new_password === 'string') {
    if (body.new_password.length < 8) return err('Password must be at least 8 characters.');
    const fresh = await hashPassword(body.new_password);
    stmts.push(env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, failed_logins = 0, locked_until = NULL WHERE id = ?').bind(fresh.hash, fresh.salt, uid));
    stmts.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid));
  }
  if (!stmts.length) return err('Nothing to change.');
  await env.DB.batch(stmts);
  return json({ ok: true });
}
const TOUR_HEIR = 'SELECT p.user_id FROM tournament_players p JOIN users u ON u.id = p.user_id AND u.disabled = 0 WHERE p.t_id = tournaments.id AND p.user_id != ?1 ORDER BY p.joined_at LIMIT 1';
const ORDINARY_TOUR = 'id NOT IN (SELECT t_id FROM team_battles) AND id NOT IN (SELECT t_id FROM arenas)';
const GONE = 'Deleted player';
// What an admin sees with a report: the lines of a player whose account is gone are taken out, as their chat is.
function withoutPlayer(context, names) {
  let c; try { c = JSON.parse(context); } catch (e) { return context; }
  if (!c || !(names.includes(c.creator) || (c.lines || []).some(l => names.includes(l.who)))) return context;
  return JSON.stringify({ ...c, creator: names.includes(c.creator) ? GONE : c.creator, lines: (c.lines || []).filter(l => !names.includes(l.who)) });
}
async function adminDeleteUser(env, admin, id) {
  const uid = parseInt(id, 10);
  if (uid === admin.id) return err("You can't delete your own account.");
  await ensureRoomTables(env);
  await ensureSocialTables(env);
  await ensureTourTables(env);
  await cancelChallenges(env, 'from_id = ?2 OR to_id = ?2', uid);
  // Everything a player saves is in a table with a user_id, so all of those are cleared, also ones added later.
  // Payments stay: they are the record of money received.
  const { results } = await env.DB.prepare(`SELECT m.name, EXISTS (SELECT 1 FROM pragma_table_info(m.name) WHERE name = 'user_id') AS theirs
    FROM sqlite_master m WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND m.name NOT LIKE '\\_cf%' ESCAPE '\\'`).all();
  const tables = new Set(results.map(r => r.name)), theirs = results.filter(r => r.theirs && !['pro_orders', 'errors'].includes(r.name)).map(r => r.name);
  const clear = (table, sql) => (tables.has(table) ? [env.DB.prepare(sql).bind(uid)] : []);
  const GAMES = 'SELECT id FROM games WHERE user_id = ?1';
  // Their name also stands in what others keep: the games they played together, reports about somebody else, and the name a tournament gets by itself.
  const named = [await env.DB.prepare('SELECT username AS n FROM users WHERE id = ?').bind(uid).first(), ...(tables.has('username_changes') ? (await env.DB.prepare('SELECT old_name AS n FROM username_changes WHERE user_id = ?').bind(uid).all()).results : [])].filter(Boolean).map(r => r.n);
  const reports = (await env.DB.prepare('SELECT id, context FROM player_reports WHERE target_id != ? AND context IS NOT NULL').bind(uid).all()).results.map(r => ({ id: r.id, old: r.context, context: withoutPlayer(r.context, named) })).filter(r => r.context !== r.old);
  await env.DB.batch([
    ...['white', 'black'].map(c => env.DB.prepare(`UPDATE games SET extra = json_set(extra, '$.opponent', ?2, '$.names.${c}', ?2)
      WHERE user_id IN (SELECT ${c === 'white' ? 'black' : 'white'}_id FROM online_games WHERE ${c}_id = ?1) AND player_color != '${c}' AND json_valid(extra) AND json_extract(extra, '$.online') IN (SELECT id FROM online_games WHERE ${c}_id = ?1)`).bind(uid, GONE)),
    ...reports.map(r => env.DB.prepare('UPDATE player_reports SET context = ? WHERE id = ?').bind(r.context, r.id)),
    ...(tables.has('tournaments') ? named.map(n => env.DB.prepare("UPDATE tournaments SET name = 'Tournament' WHERE creator_id = ? AND name = ?").bind(uid, `${n}'s tournament`)) : []),
    // Their games still going are called off, so nobody waits for a move and tournaments can finish.
    env.DB.prepare("UPDATE online_games SET status = 'aborted', termination = 'Cancelled', updated_at = ?1, ver = ver + 1 WHERE status IN ('waiting', 'active') AND (white_id = ?2 OR black_id = ?2)").bind(now(), uid),
    // A tournament they made goes on with whoever joined first, or nobody could start or end it. With nobody in it, it goes.
    ...(tables.has('team_battles') && tables.has('arenas') ? [
      env.DB.prepare(`UPDATE tournaments SET creator_id = (${TOUR_HEIR}) WHERE creator_id = ?1 AND status != 'finished' AND ${ORDINARY_TOUR} AND EXISTS (${TOUR_HEIR})`).bind(uid),
      env.DB.prepare(`DELETE FROM tournaments WHERE creator_id = ?1 AND status = 'joining' AND ${ORDINARY_TOUR}`).bind(uid)] : []),
    env.DB.prepare('UPDATE rooms SET ver = ver + 1, redo = redo + 1 WHERE id IN (SELECT room_id FROM room_members WHERE user_id = ?)').bind(uid),
    // A club goes on with its longest-serving helper, if it has one.
    env.DB.prepare(`UPDATE rooms SET creator_id = (${CLUB_HEIR}) WHERE creator_id = ?1 AND club IS NOT NULL AND EXISTS (${CLUB_HEIR})`).bind(uid),
    ...deleteRooms(env, 'creator_id = ?2', uid),
    cancelRoomGames(env, 'from_id = ?2 OR to_id = ?2').bind(now(), uid),
    // What hangs on their saved games goes before the games do.
    ...(tables.has('spark_games') ? [withoutSpark(env, uid)] : []),
    ...clear('game_notes', `DELETE FROM game_notes WHERE game_id IN (${GAMES})`),
    ...clear('share_images', 'DELETE FROM share_images WHERE token IN (SELECT token FROM game_shares WHERE user_id = ?1)'),
    ...clear('gotw', `DELETE FROM gotw WHERE game_id IN (${GAMES})`),
    ...clear('puzzle_duel_players', 'DELETE FROM puzzle_duel_players WHERE duel_id IN (SELECT id FROM puzzle_duels WHERE user_id = ?1)'), // everyone's results in the duels they made
    ...clear('team_gone', 'INSERT OR IGNORE INTO team_gone (t_id, gone_id, team) SELECT p.t_id, p.user_id, p.team FROM tournament_players p JOIN tournaments t ON t.id = p.t_id WHERE p.user_id = ?1 AND p.team IS NOT NULL AND t.status != \'joining\''),
    ...theirs.map(t => env.DB.prepare(`DELETE FROM "${t}" WHERE user_id = ?`).bind(uid)),
    env.DB.prepare('DELETE FROM friends WHERE a_id = ?1 OR b_id = ?1').bind(uid),
    env.DB.prepare('DELETE FROM friend_challenges WHERE from_id = ?1 OR to_id = ?1').bind(uid),
    env.DB.prepare('DELETE FROM friend_requests WHERE from_id = ?1 OR to_id = ?1').bind(uid),
    env.DB.prepare('DELETE FROM blocks WHERE blocked_id = ?').bind(uid),
    env.DB.prepare('DELETE FROM player_reports WHERE target_id = ?').bind(uid),
    env.DB.prepare('UPDATE player_reports SET reporter_id = NULL WHERE reporter_id = ?').bind(uid),
    ...clear('errors', 'UPDATE errors SET user_id = NULL WHERE user_id = ?'),
    ...clear('referrals', 'DELETE FROM referrals WHERE referrer_id = ?'),
    ...clear('pro_orders', "DELETE FROM pro_orders WHERE user_id = ? AND status = 'created'"),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(uid),
    // Games and puzzle battles against someone who is still here are theirs too, so those stay, without this player's name.
    // So do games against a guest, who may still be looking at one, and those that count in a tournament.
    env.DB.prepare(`DELETE FROM online_games WHERE (white_id = ?1 OR black_id = ?1) AND COALESCE(white_id, 0) >= 0 AND COALESCE(black_id, 0) >= 0
      AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id IN (white_id, black_id)) ${tables.has('tournament_games') ? 'AND id NOT IN (SELECT game_id FROM tournament_games)' : ''}`).bind(uid),
    env.DB.prepare('DELETE FROM room_games WHERE (from_id = ?1 OR to_id = ?1) AND game_id NOT IN (SELECT id FROM online_games)').bind(uid),
    ...clear('puzzle_battles', 'DELETE FROM puzzle_battles WHERE (creator_id = ?1 OR opponent_id = ?1) AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id IN (creator_id, opponent_id))'),
  ]);
  return json({ ok: true });
}


// ------------------------------------------------------------ API: games, stats, leaderboard
const VARIANT_IDS = ['standard', 'chess960', 'crazyhouse', 'kingofthehill', 'threecheck', 'atomic', 'antichess', 'horde', 'racingkings', 'bughouse',
  'crazyhouse960', 'threecheck960', 'kingofthehill960', 'atomic960', 'antichess960', 'pawnsonly', 'noqueens', 'rooksonly', 'minorsonly', 'nocastling'];
const PRESET_IDS = ['beginner', 'casual', 'intermediate', 'club', 'master', 'grandmaster', 'max'];
const REAL_PRESET = /^e([1-9]|[12]\d|3[01])00$/; // e100 to e3100, as in src/app.js
const str = (v, max) => (v == null ? null : String(v).slice(0, max));

// Can this result be real? Checked for normal chess and Chess960, by playing the moves again: a win needs a won position or
// a clock that can have run out. A game that fails is still saved, but it doesn't count for a rating, the weekly boards or the game of the week.
function realResult(b) {
  const timed = /^\d{1,3}(\.\d+)?\+\d{1,3}$/.test(b.time_control || '') && b.moves.length >= 10;
  if (b.variant !== 'standard' && b.variant !== 'chess960') return b.result === 'loss' || b.moves.length > 1;
  try {
    const pos = Chess.fromSetup(parseFen(b.start_fen).unwrap()).unwrap(), seen = new Map(), key = () => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
    let three = false;
    seen.set(key(), 1);
    for (const u of b.moves) {
      const m = normalizeMove(pos, parseUci(u)); if (!pos.isLegal(m)) return false;
      pos.play(m); const k = key(), n = (seen.get(k) || 0) + 1; seen.set(k, n); if (n >= 3) three = true;
    }
    const out = pos.outcome();
    if (out) return b.result === (!out.winner ? 'draw' : out.winner === b.player_color ? 'win' : 'loss');
    if (b.result === 'loss') return true; // resigned, or out of time
    // A draw: the same position three times, fifty moves, or the time ran out against a side that can't mate.
    if (b.result === 'draw') return three || pos.halfmoves >= 100 || timed && ['white', 'black'].some(c => pos.hasInsufficientMaterial(c));
    return timed;
  } catch (e) { return false; }
}
// Rated games start from the normal position (the page never sends a rated game from another one).
const STANDARD_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w ';
const normalStart = b => (b.variant === 'standard' ? /^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w / : b.variant === 'chess960' ? /^[nbrqk]{8}\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/[NBRQK]{8} w / : /./).test(b.start_fen);
// For SQL: leaves out the games a player picked to add, from before logging in or from "Fix my game" (see saveGame).
const COUNTED = `COALESCE(extra, '') NOT LIKE '%"visitor":true%' AND COALESCE(extra, '') NOT LIKE '%"fix":true%'`;
const NOT_PAST = `COALESCE(extra, '') NOT LIKE '%"past":"%'`; // a game against your past self: in the lists and totals, but not for the streak, the goals or a board
const NOT_REAL = '"unproven":true'; // in `extra` of a game that failed
const GAMES_A_DAY = 500; // far more than anyone can play: it stops a script from filling the database
const SAVE_AGAIN = 60 * 86400000; // how long a saved game's key is looked for: a page can keep a game for weeks while it is offline
// Results from a time without internet arrive late. `late` in what the page sends is how long ago it ended, in milliseconds
// (an age and not a date, because a device's clock can be wrong). They count from the moment they arrive, so nobody can fill in
// a day they missed for a streak. And one that ended before this week began is left out of this week's boards, so wins can't be
// saved up for a good week or a weekly target played in advance. This table holds only those.
const LATE_TABLE = 'CREATE TABLE IF NOT EXISTS late_results (kind TEXT NOT NULL, id INTEGER NOT NULL, ended INTEGER NOT NULL, PRIMARY KEY (kind, id))';
let lateTable = false;
async function ensureLate(env) { if (!lateTable) { await env.DB.prepare(LATE_TABLE).run(); lateTable = true; } }
// A result from the future means the clock was changed in between: nobody knows when it ended, so it counts as an old one.
const endedAt = late => typeof late !== 'number' || !isFinite(late) ? now() : late < -600000 ? 0 : now() - Math.max(0, late);
async function markLate(env, kind, id, ended) {
  if (ended >= weekStart()) return;
  await ensureLate(env);
  await env.DB.prepare('INSERT OR IGNORE INTO late_results (kind, id, ended) VALUES (?, ?, ?)').bind(kind, id, Math.round(ended)).run();
}
// For a weekly board's SQL: leaves out what ended before `start`. Call ensureLate first.
const inWeek = (kind, id, start) => `NOT EXISTS (SELECT 1 FROM late_results l WHERE l.kind = '${kind}' AND l.id = ${id} AND l.ended < ${Number(start)})`;
async function saveGame(request, env, user) {
  const b = await readJson(request);
  if (!VARIANT_IDS.includes(b.variant)) return err('Unknown variant.');
  if (!['win', 'loss', 'draw'].includes(b.result)) return err('Bad result.');
  if (!['white', 'black'].includes(b.player_color)) return err('Bad colour.');
  if (!Array.isArray(b.moves) || b.moves.length > 1000 || !b.moves.every(m => typeof m === 'string' && /^[a-hA-HPNBRQKpnbrqk@1-8]{4,5}$/.test(m))) return err('Bad moves.');
  const startFen = str(b.start_fen, 120);
  if (!startFen) return err('Missing start position.');
  // key: the page's own mark for this finished game, kept in `extra`. When the answer to a save was lost and the page
  // sends the game again, it gets the game that is already there instead of a second one.
  let extra = b.extra, mark = null;
  if (typeof b.key === 'string' && /^[\w-]{8,64}$/.test(b.key)) try {
    extra = JSON.stringify(Object.assign({ key: b.key }, JSON.parse(b.extra || '{}'), { key: b.key }));
    mark = `"key":"${b.key}"`;
  } catch (e) { /* unreadable: saved as it is */ }
  const real = realResult(b);
  // Played before logging in (unsaved.js), a lost game that was won in "Fix my game" (the player picks which of those to add), or a game
  // against their own past self, so
  // they are in the list of games and in its totals, but don't count for a rating, a board, a league, a quest or the streak.
  let x = {}; try { x = JSON.parse(extra || '{}') || {}; } catch (e) {}
  const added = b.visitor === true || x.fix === true || !!PAST[x.past];
  if (added) extra = JSON.stringify({ ...(b.visitor === true ? { visitor: true } : {}), ...x, unproven: true });
  // A game that arrives late, after a time without internet, counts from today (see late_results). For the coach it keeps the day it was played.
  if (typeof b.late === 'number' && b.late > 600000 && b.late < SAVE_AGAIN) try { extra = JSON.stringify({ ...JSON.parse(extra || '{}'), ended: now() - Math.round(b.late) }); } catch (e) { /* unreadable: saved as it is */ }
  if (!real && b.preset) try { extra = JSON.stringify({ ...JSON.parse(extra || '{}'), unproven: true }); } catch (e) { /* the same */ }
  // Only normal chess and Chess960 count for the main rating, and only the other games for their own. LIKE (RATED_SQL) doesn't see
  // capitals, so neither does this.
  const main = b.variant === 'standard' || b.variant === 'chess960', counts = real && normalStart(b) && !added;
  if (extra) extra = String(extra).replace(/"(v?rated)":true/gi, (all, k) => counts && (k === 'rated' ? main : k === 'vrated' && !main) ? all : `"${k.toLowerCase()}":false`);
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM games WHERE user_id = ? AND created_at > ?').bind(user.id, now() - DAY).first();
  if (today.n >= GAMES_A_DAY && !(mark && await env.DB.prepare('SELECT 1 FROM games WHERE user_id = ? AND created_at > ? AND instr(extra, ?)').bind(user.id, now() - SAVE_AGAIN, mark).first()))
    return err(`You can save ${GAMES_A_DAY} games a day. Please come back tomorrow.`, 429);
  const res = await env.DB.prepare(
    `INSERT INTO games (user_id, variant, pos_id, start_fen, moves, player_color, preset, variety, result, termination, time_control, opening, pgn, ply_count, created_at, extra)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ?17 IS NULL OR NOT EXISTS (SELECT 1 FROM games WHERE user_id = ?1 AND created_at > ?18 AND instr(extra, ?17))`
  ).bind(user.id, b.variant, Number.isInteger(b.pos_id) ? b.pos_id : null, startFen, b.moves.join(' '), b.player_color,
    PRESET_IDS.includes(b.preset) || REAL_PRESET.test(b.preset || '') ? b.preset : null, str(b.variety, 20), b.result, str(b.termination == null ? null : String(b.termination).replace(/[<>&"]/g, ''), 60),
    str(b.time_control, 12), str(b.opening, 60), str(b.pgn, 30000), b.moves.length, now(), str(extra, 60000), mark, now() - SAVE_AGAIN).run();
  const blind = res.meta.changes && /"bf":([1-5])[,}]/.exec(b.extra || ''); // a blindfold training game, counted once: when it is first saved
  if (blind) await addBlindfold(env, user, +blind[1], b.result);
  const id = res.meta.changes ? res.meta.last_row_id : (await env.DB.prepare('SELECT id FROM games WHERE user_id = ? AND created_at > ? AND instr(extra, ?) ORDER BY id LIMIT 1').bind(user.id, now() - SAVE_AGAIN - 60000, mark).first()).id;
  await markLate(env, 'game', id, endedAt(b.late));
  // For a player who lets Spark learn from their games (src/spark.js). Not saving that must never get in the way of the game.
  if (res.meta.changes && real && !added && b.preset && b.variant === 'standard' && normalStart(b)) {
    const ago = [b.late, b.took].every(n => typeof n === 'number' && n >= 0) ? b.late + b.took : null;
    try { await sparkGame(env, user.id, b, ago === null ? null : now() - ago); } catch (e) { await logError(env, 'server', 'spark game', e && e.message, e && e.stack); }
  }
  await invitedFriendPlayed(env, user.id);
  let rating = null, variantRating = null;
  if (/"rated":true/.test(extra || '')) {
    const r = await userRating(env, user.id);
    const last = r.history[r.history.length - 1];
    if (last && last.id === id) rating = { before: last.r - last.d, after: last.r, games: r.games, provisional: r.provisional };
  }
  if (/"vrated":true/.test(extra || '')) {
    const v = (await variantRatings(env, user.id)).find(x => x.variant === b.variant);
    if (v && v.last && v.last.id === id) variantRating = !FREE_RATINGS.has(b.variant) && !(await planOf(env, user)).pro ? { variant: b.variant, locked: true } : { variant: b.variant, before: v.last.r - v.last.d, after: v.last.r, games: v.games, provisional: v.provisional };
  }
  return json({ ok: true, id, rating, variantRating });
}
// ------------------------------------------------------------ CheckBlitz rating vs the bots
// Elo against the bot's rating, replayed from the user's rated games in order. Starts at 1000; K = 60 for the
// first 10 games (provisional), 32 up to 30 games, then 20. Stockfish Max counts as 3200.
const RATING_START = 1000;
const botElo = p => p === 'max' ? 3200 : /^e\d+$/.test(p || '') ? parseInt(p.slice(1), 10) : null;
function ratingFrom(rows) {
  let r = RATING_START, n = 0, peak = null, best = null;
  const history = [];
  for (const g of rows) {
    const o = botElo(g.preset);
    if (!o) continue;
    const k = n < 10 ? 60 : n < 30 ? 32 : 20;
    const e = 1 / (1 + Math.pow(10, (o - r) / 400));
    const sc = g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0;
    const before = r;
    r = Math.max(100, Math.round(r + k * (sc - e)));
    n++;
    history.push({ id: g.id, t: g.created_at, r, d: r - before, opp: o, res: g.result });
    if (n >= 10) peak = Math.max(peak || 0, r);
    if (sc === 1 && (!best || o > best.opp)) best = { opp: o, id: g.id };
  }
  return { rating: r, games: n, provisional: n < 10, peak, bestWin: best, history };
}
const RATED_SQL = `SELECT id, user_id, preset, result, created_at FROM games WHERE extra LIKE '%"rated":true%'`;
// A separate rating for each variant (fair games against a Stockfish level in that variant).
// Ganesh, 26 December 2026: playing every kind of chess is free. Of the ratings, these four are free and the others are Pro;
// of the kinds of moves, only Brilliant and Speculative are Pro. The same on Stats and on every profile: it goes by who is looking.
const FREE_RATINGS = new Set(['standard', 'chess960', 'atomic', 'atomic960']);
const ratingsFor = (pro, list) => list.map(v => pro || FREE_RATINGS.has(v.variant) ? v : { variant: v.variant, games: v.games, locked: true });
const movesFor = (pro, M) => pro ? M : { ...M, brilliant: null, counts: { ...M.counts, brilliant: null, speculative: null }, locked: true };
async function variantRatings(env, userId) {
  const { results } = await env.DB.prepare(`SELECT id, user_id, preset, result, created_at, variant FROM games WHERE user_id = ? AND extra LIKE '%"vrated":true%' ORDER BY created_at, id`).bind(userId).all();
  const by = new Map();
  for (const g of results) { if (!by.has(g.variant)) by.set(g.variant, []); by.get(g.variant).push(g); }
  return [...by.entries()].map(([variant, rows]) => { const r = ratingFrom(rows); return { variant, rating: r.rating, games: r.games, provisional: r.provisional, peak: r.peak, last: r.history.length ? r.history[r.history.length - 1] : null }; })
    .sort((a, b) => b.games - a.games);
}
async function userRating(env, userId) {
  const { results } = await env.DB.prepare(RATED_SQL + ' AND user_id = ? ORDER BY created_at, id').bind(userId).all();
  return ratingFrom(results);
}
// ------------------------------------------------------------ daily streak, goals and badges
// A day counts for the streak when the player finishes a game or tries a puzzle that day (in their own time zone).
const DAY = 86400000;
const GOALS = [
  { id: 'game', label: 'Finish a game', need: 1 },
  { id: 'puzzles', label: 'Solve 5 puzzles', need: 5 },
  { id: 'win', label: 'Win a game', need: 1 },
];
async function progress(env, user, url) { return json(await progressData(env, user, url)); }
async function progressData(env, user, url) {
  let tz = parseInt(url.searchParams.get('tz') || '0', 10);
  if (!(tz >= -840 && tz <= 840)) tz = 0; // minutes, as from Date.getTimezoneOffset()
  const dayOf = t => Math.floor((Number(t) - tz * 60000) / DAY);
  await env.DB.prepare(DAILY_TABLE).run();
  const [gm, pz, rated, dailies] = await Promise.all([
    env.DB.prepare(`SELECT created_at, result, variant, preset, NOT (${COUNTED} AND ${NOT_PAST}) AS added, start_fen, player_color,
      CASE WHEN json_valid(extra) THEN COALESCE(json_extract(extra, '$.takebacks'), 0) OR COALESCE(json_extract(extra, '$.hints'), 0) OR COALESCE(json_extract(extra, '$.coach'), 0) OR COALESCE(json_extract(extra, '$.evalShown'), 0) OR COALESCE(json_extract(extra, '$.odds'), 'none') != 'none' ELSE 0 END AS helped FROM games WHERE user_id = ?`).bind(user.id).all(),
    env.DB.prepare('SELECT created_at, ok FROM puzzle_attempts WHERE user_id = ?').bind(user.id).all(),
    env.DB.prepare(RATED_SQL + ' AND user_id = ? ORDER BY created_at, id').bind(user.id).all(),
    env.DB.prepare('SELECT day FROM daily_puzzle WHERE user_id = ?').bind(user.id).all(),
  ]);
  const days = new Map(); // day -> { game, puzzles, win, active }
  const get = d => { if (!days.has(d)) days.set(d, { game: 0, puzzles: 0, win: 0 }); return days.get(d); };
  let games = 0, wins = 0, solved = 0;
  for (const g of gm.results) { if (g.added) { games++; if (g.result === 'win') wins++; continue; } const x = get(dayOf(g.created_at)); x.game++; games++; if (g.result === 'win') { x.win++; wins++; } }
  for (const p of pz.results) { const x = get(dayOf(p.created_at)); if (p.ok) { x.puzzles++; solved++; } else x.tried = (x.tried || 0) + 1; }
  for (const p of dailies.results) get(dayNum(p.day)); // the daily puzzle keeps the streak too; its day is the player's own date
  const today = dayOf(Date.now());
  const active = d => days.has(d);
  let streak = 0, d = active(today) ? today : today - 1;
  while (active(d)) { streak++; d--; }
  const sorted = [...days.keys()].sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  for (const k of sorted) { run = prev !== null && k === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = k; }
  const perfect = [...days.values()].filter(x => GOALS.every(g => (x[g.id] || 0) >= g.need)).length;
  const t = days.get(today) || { game: 0, puzzles: 0, win: 0 };
  const goals = GOALS.map(g => ({ ...g, have: Math.min(g.need, t[g.id] || 0), done: (t[g.id] || 0) >= g.need }));
  const R = ratingFrom(rated.results);
  const bestWin = R.bestWin ? R.bestWin.opp : 0, peak = R.peak || 0;
  const todayKey = new Date(Date.now() - tz * 60000).toISOString().slice(0, 10);
  const [F, invited, DP, X] = await Promise.all([featureStats(env, user.id), friendsInvited(env, user.id), dailyStreak(env, user.id, todayKey), extraStats(env, user.id)]);
  const th = t => (F.themes[t] || { solved: 0 }).solved;
  const B = (id, icon, name, desc, have, need) => ({ id, icon, name, desc, have: Math.min(have, need), need, earned: have >= need });
  const badges = [
    B('first-game', '♟️', 'First game', 'Finish a game', games, 1),
    B('first-win', '🏆', 'First win', 'Win a game', wins, 1),
    B('games-10', '🎯', 'Regular', 'Finish 10 games', games, 10),
    B('games-50', '💪', 'Dedicated', 'Finish 50 games', games, 50),
    B('games-100', '💯', 'Centurion', 'Finish 100 games', games, 100),
    B('streak-3', '🔥', 'On fire', 'Keep a 3-day streak', best, 3),
    B('streak-7', '📅', 'Week warrior', 'Keep a 7-day streak', best, 7),
    B('streak-30', '🌟', 'Unstoppable', 'Keep a 30-day streak', best, 30),
    B('beat-1000', '⚔', 'Bot beater', 'Win a rated game against the 1000 bot or stronger', bestWin >= 1000 ? 1 : 0, 1),
    B('beat-1500', '🗡', 'Giant slayer', 'Win a rated game against the 1500 bot or stronger', bestWin >= 1500 ? 1 : 0, 1),
    B('beat-2000', '🐉', 'Dragon slayer', 'Win a rated game against the 2000 bot or stronger', bestWin >= 2000 ? 1 : 0, 1),
    B('rating-1200', '📈', 'Climber', 'Reach a 1200 rating (after 10 rated games)', peak >= 1200 ? 1 : 0, 1),
    B('rating-1500', '🚀', 'High flyer', 'Reach a 1500 rating (after 10 rated games)', peak >= 1500 ? 1 : 0, 1),
    B('rating-1800', '👑', 'Royalty', 'Reach an 1800 rating (after 10 rated games)', peak >= 1800 ? 1 : 0, 1),
    B('puzzles-50', '🧩', 'Puzzle solver', 'Solve 50 puzzles', solved, 50),
    B('puzzles-500', '🧠', 'Puzzle master', 'Solve 500 puzzles', solved, 500),
    B('daily-7', '🗓', 'Daily solver', 'Solve the daily puzzle 7 days in a row', DP.best, 7),
    B('daily-30', '🧩', 'Puzzle habit', 'Solve the daily puzzle 30 days in a row', DP.best, 30),
    B('perfect-1', '✅', 'Perfect day', 'Complete all daily goals in one day', perfect, 1),
    B('perfect-7', '🏅', 'Perfect week', 'Complete all daily goals on 7 days', perfect, 7),
    // Lessons, tactics, blindfold and reviews.
    B('lesson-1', '📘', 'First lesson', 'Finish a lesson', F.lessons, 1),
    B('lessons-10', '📚', 'Student', 'Finish 10 lessons', F.lessons, 10),
    B('lessons-all', '🎓', 'Graduate', `Finish all ${LESSON_COUNT} lessons`, F.lessons, LESSON_COUNT),
    B('fork-25', '🍴', 'Fork master', 'Solve 25 fork puzzles', th('fork'), 25),
    B('pin-25', '📌', 'Pin master', 'Solve 25 pin puzzles', th('pin'), 25),
    B('mate-50', '☠', 'Mate finder', 'Solve 50 checkmate puzzles', th('mate'), 50),
    B('blind-1', '🙈', 'Blind trust', 'Win a blindfold training game', F.bfWins, 1),
    B('blind-5', '👁', "Mind's eye", 'Win at blindfold level 5', F.bfTop >= 5 ? 1 : 0, 1),
    B('review-10', '🔍', 'Self-critic', 'Review 10 of your games', F.reviews, 10),
    B('brilliant-1', '!!', 'Brilliant!', 'Play a brilliant move (found in a game review)', F.brilliant, 1),
    // Friends who joined with your invite link.
    B('stars-1', '⭐', 'Speedy finisher', 'Earn your first star in the endgame challenges', X.stars, 1),
    B('stars-12', '🌠', 'Endgame racer', 'Earn 12 stars in the endgame challenges', X.stars, 12),
    B('stars-24', '🏁', 'Endgame champion', 'Get 3 stars in all 8 endgame challenges', X.threeStars, 8),
    B('vision-15', '👀', 'Sharp eyes', 'Score 15 in a vision trainer drill', X.vision, 15),
    B('vision-30', '🦅', 'Eagle eyes', 'Score 30 in a vision trainer drill', X.vision, 30),
    B('quiz-10', '📖', 'Opening spotter', 'Score 10 in the opening quiz', X.quiz, 10),
    B('quiz-20', '🎓', 'Opening expert', 'Score 20 in the opening quiz', X.quiz, 20),
    B('battle-1', '⚔', 'Battle winner', 'Win a puzzle battle against a friend', X.battlesWon, 1),
    B('battle-10', '🛡', 'Battle hero', 'Win 10 puzzle battles', X.battlesWon, 10),
    B('tour-1', '🎪', 'Tournament player', 'Play in a friend tournament until the end', X.toursPlayed, 1),
    B('tour-win', '🥇', 'Tournament winner', 'Win (or share first place in) a friend tournament', X.toursWon, 1),
    B('invite-1', '🤝', 'Recruiter', 'A friend joins CheckBlitz with your invite link', invited, 1),
    B('invite-3', '📣', 'Club builder', '3 friends join with your invite link', invited, 3),
    B('invite-10', '🏛', 'Chess ambassador', '10 friends join with your invite link', invited, 10),
  ];
  // This week (the last 7 days, today included) compared with the 7 days before.
  const weekStart = today - 6, prevStart = today - 13;
  const perDay = Array.from({ length: 7 }, (_, i) => ({ day: weekStart + i, games: 0, puzzles: 0 }));
  const wk = { games: 0, wins: 0, draws: 0, losses: 0, puzzles: 0, prevGames: 0, prevPuzzles: 0, bestWin: null, variants: {} };
  for (const g of gm.results) {
    const d = dayOf(g.created_at);
    if (d >= weekStart) {
      wk.games++; perDay[d - weekStart].games++;
      if (g.result === 'win') {
        wk.wins++;
        const o = botElo(g.preset);
        if (o && !g.added && !g.helped && usualStart(g.variant, g.start_fen, g.player_color) && (!wk.bestWin || o > wk.bestWin.opp)) wk.bestWin = { opp: o, variant: g.variant, t: Number(g.created_at) };
      } else if (g.result === 'draw') wk.draws++; else wk.losses++;
      wk.variants[g.variant] = (wk.variants[g.variant] || 0) + 1;
    } else if (d >= prevStart) wk.prevGames++;
  }
  for (const p of pz.results) {
    const d = dayOf(p.created_at);
    if (!p.ok) continue;
    if (d >= weekStart) { wk.puzzles++; perDay[d - weekStart].puzzles++; } else if (d >= prevStart) wk.prevPuzzles++;
  }
  const weekMs = (weekStart * DAY) + tz * 60000;
  wk.ratingChange = R.history.filter(h => Number(h.t) >= weekMs).reduce((a, h) => a + h.d, 0);
  wk.ratedGames = R.history.filter(h => Number(h.t) >= weekMs).length;
  wk.activeDays = perDay.filter(x => days.has(x.day)).length; // the same days as the streak: a puzzle that was missed counts too
  wk.topVariant = Object.entries(wk.variants).sort((a, b) => b[1] - a[1])[0] || null;
  wk.perDay = perDay.map(x => ({ games: x.games, puzzles: x.puzzles, weekday: new Date(x.day * DAY + 12 * 3600000).getUTCDay() }));
  delete wk.variants;
  return ({ streak, bestStreak: best, todayDone: active(today), daily: DP, goals, perfectDays: perfect, badges, week: wk,
    totals: { games, wins, solved, activeDays: days.size } });
}
// ------------------------------------------------------------ daily puzzle streak
// One row per day the player finished the daily puzzle (without "Show solution"). "day" is the player's own
// calendar date (YYYY-MM-DD), so the streak follows their time zone; the server only accepts today ±1 day.
const DAILY_TABLE = 'CREATE TABLE IF NOT EXISTS daily_puzzle (user_id INTEGER NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))';
const dayNum = key => Math.floor(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / DAY);
const validDay = (key, back = 1) => /^\d{4}-\d{2}-\d{2}$/.test(key || '') && dayNum(key) - Math.floor(now() / DAY) <= 1 && Math.floor(now() / DAY) - dayNum(key) <= back;
async function dailyStreak(env, userId, today) {
  await env.DB.prepare(DAILY_TABLE).run();
  const { results } = await env.DB.prepare('SELECT day FROM daily_puzzle WHERE user_id = ? ORDER BY day').bind(userId).all();
  const days = new Set(results.map(r => dayNum(r.day)));
  let best = 0, run = 0, prev = null;
  for (const d of [...days].sort((a, b) => a - b)) { run = prev !== null && d === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  const t = dayNum(today);
  let streak = 0, d = days.has(t) ? t : t - 1;
  while (days.has(d)) { streak++; d--; }
  return { streak, best, doneToday: days.has(t), total: days.size };
}
async function dailyPuzzleApi(request, env, user) {
  const url = new URL(request.url);
  if (request.method === 'GET') {
    const today = url.searchParams.get('today');
    if (!validDay(today)) return err('Bad date.');
    return json(await dailyStreak(env, user.id, today));
  }
  const b = await readJson(request);
  if (!validDay(b.today, 7)) return err('Bad date.'); // up to a week back: solved without internet and sent once it was there
  await env.DB.prepare(DAILY_TABLE).run();
  if (b.solved) await env.DB.prepare('INSERT OR IGNORE INTO daily_puzzle (user_id, day, t) VALUES (?, ?, ?)').bind(user.id, b.today, now()).run();
  return json(await dailyStreak(env, user.id, b.today));
}
// ------------------------------------------------------------ lessons and the weekly report
let featureTablesReady = false;
async function ensureFeatureTables(env) {
  if (featureTablesReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS lesson_done (user_id INTEGER NOT NULL, lesson_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, lesson_id))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS puzzle_theme_stats (user_id INTEGER NOT NULL, theme TEXT NOT NULL, played INTEGER NOT NULL DEFAULT 0, solved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, theme))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS blindfold_stats (user_id INTEGER NOT NULL, level INTEGER NOT NULL, wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, level))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS reviewed_games (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, reviewed_at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS review_counts (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, brilliant INTEGER NOT NULL, great INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))'),
  ]);
  featureTablesReady = true;
}
const LESSON_IDS = new Set(LESSONS.map(l => l.id));
async function lessonsDone(env, user) {
  await ensureFeatureTables(env);
  const { results } = await env.DB.prepare('SELECT lesson_id FROM lesson_done WHERE user_id = ?').bind(user.id).all();
  return json({ done: results.map(r => r.lesson_id) });
}
async function lessonDone(request, env, user) {
  const b = await readJson(request);
  const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).map(String).slice(0, 200).filter(x => LESSON_IDS.has(x));
  if (!ids.length) return json({ ok: true }); // nothing here is a lesson (any more)
  const tier = (await planOf(env, user)).pro ? 'pro' : 'free', open = ids.filter(id => lessonOpenFor(LESSONS.find(l => l.id === id), tier));
  if (!open.length) return json({ ok: true });
  await ensureFeatureTables(env);
  await env.DB.batch(open.map(id => env.DB.prepare('INSERT OR IGNORE INTO lesson_done (user_id, lesson_id, created_at) VALUES (?, ?, ?)').bind(user.id, id, now())));
  return json({ ok: true });
}
// Extra numbers for the newer badges (lessons, tactics, blindfold, reviews).
async function featureStats(env, userId) {
  await ensureFeatureTables(env);
  const one = (sql) => env.DB.prepare(sql).bind(userId).first();
  const [ls, th, bf, rv, br] = await Promise.all([
    one('SELECT COUNT(*) AS n FROM lesson_done WHERE user_id = ?'),
    env.DB.prepare('SELECT theme, played, solved FROM puzzle_theme_stats WHERE user_id = ?').bind(userId).all(),
    one('SELECT COALESCE(SUM(wins), 0) AS wins, COALESCE(MAX(CASE WHEN wins > 0 THEN level END), 0) AS top FROM blindfold_stats WHERE user_id = ?'),
    one('SELECT COUNT(*) AS n FROM reviewed_games WHERE user_id = ?'),
    one('SELECT COALESCE(SUM(brilliant), 0) AS n FROM review_counts WHERE user_id = ?'),
  ]);
  const themes = Object.fromEntries(th.results.map(r => [r.theme, { played: r.played, solved: r.solved }]));
  return { lessons: ls.n, themes, bfWins: bf.wins, bfTop: bf.top, reviews: rv.n, brilliant: br.n };
}
// Tactics with at least 5 puzzles tried: weak = below the player's overall puzzle score, strong = at or above it.
function tacticScores(themes, overall) {
  const bar = overall === null ? 60 : overall;
  const tried = Object.entries(themes).filter(([t, v]) => REPORT_THEMES[t] && v.played >= 5)
    .map(([t, v]) => ({ theme: t, name: REPORT_THEMES[t][0], lesson: REPORT_THEMES[t][1], played: v.played, solved: v.solved, pct: Math.round(100 * v.solved / v.played) }));
  return {
    weakest: tried.filter(x => x.pct < bar).sort((a, b) => a.pct - b.pct || b.played - a.played).slice(0, 3),
    strongest: tried.filter(x => x.pct >= bar).sort((a, b) => b.pct - a.pct || b.played - a.played).slice(0, 3),
  };
}
async function report(env, user, url) {
  let tz = parseInt(url.searchParams.get('tz') || '0', 10);
  if (!(tz >= -840 && tz <= 840)) tz = 0;
  const P = await progressData(env, user, url);
  const F = await featureStats(env, user.id);
  const dayOf = t => Math.floor((Number(t) - tz * 60000) / DAY);
  const today = dayOf(Date.now()), weekMs = ((today - 6) * DAY) + tz * 60000;
  const [pz, ls, rv, mk, rated] = await Promise.all([
    env.DB.prepare('SELECT ok, rating_after, created_at FROM puzzle_attempts WHERE user_id = ? ORDER BY id').bind(user.id).all(),
    env.DB.prepare('SELECT lesson_id FROM lesson_done WHERE user_id = ? AND created_at >= ?').bind(user.id, weekMs).all(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM reviewed_games WHERE user_id = ? AND reviewed_at >= ?').bind(user.id, weekMs).first(),
    env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(solved), 0) AS fixed FROM mistakes WHERE user_id = ? AND created_at >= ?').bind(user.id, weekMs).first().catch(() => ({ n: 0, fixed: 0 })),
    env.DB.prepare(RATED_SQL + ' AND user_id = ? ORDER BY created_at, id').bind(user.id).all(),
  ]);
  const R = ratingFrom(rated.results), cards = (await cardsLeft(env, user, new Date(today * DAY).toISOString().slice(0, 10)).catch(() => ({ today: 0 }))).today;
  // Puzzle rating: the last rating before this week compared with the latest.
  const rows = pz.results, before = rows.filter(r => Number(r.created_at) < weekMs), inWeek = rows.filter(r => Number(r.created_at) >= weekMs);
  // Added up puzzle by puzzle. One puzzle moves it by 60 at most, so a bigger step is the level test, or a visitor's own rating
  // coming along with a new account: a new start, not a gain or a loss.
  let was = before.length ? before[before.length - 1].rating_after : 1200, change = 0;
  for (const r of inWeek) { if (Math.abs(r.rating_after - was) <= 61) change += r.rating_after - was; was = r.rating_after; }
  const puzzles = { tried: inWeek.length, solved: inWeek.filter(r => r.ok).length, ratingNow: rows.length ? rows[rows.length - 1].rating_after : null, change };
  // Tactics: all-time results per theme, weakest first (at least 5 tried).
  const overall = rows.length ? Math.round(100 * rows.filter(r => r.ok).length / rows.length) : null;
  const { weakest, strongest } = tacticScores(F.themes, overall);
  // What to practise next: a few concrete suggestions from the numbers above.
  const todo = [];
  if (weakest[0] && overall !== null && weakest[0].pct < overall) todo.push({ icon: '🧩', text: `${weakest[0].name} are your weakest tactic (${weakest[0].pct}% solved, against ${overall}% overall). Do the lesson, then 10 puzzles on it.`, link: weakest[0].lesson ? '/lessons?l=' + weakest[0].lesson : '/puzzles?mode=themes&theme=' + weakest[0].theme, label: weakest[0].lesson ? 'Open the lesson' : 'Practise' });
  if (P.week.games && !rv.n) todo.push({ icon: '🔍', text: `You played ${P.week.games} game${P.week.games === 1 ? '' : 's'} this week but reviewed none. Reviewing shows your mistakes and turns them into puzzles.`, link: '/stats', label: 'Your games' });
  if (cards && (await planOf(env, user)).pro) todo.push({ icon: '🧠', text: `${cards} mistake${cards === 1 ? '' : 's'} from your games ${cards === 1 ? 'is' : 'are'} ready to try again today.`, link: '/puzzles?mode=mistakes', label: 'My mistakes' });
  if (puzzles.tried < 20) todo.push({ icon: '⚡', text: `Only ${puzzles.tried} puzzle${puzzles.tried === 1 ? '' : 's'} this week. Five a day is a great habit for spotting tactics.`, link: '/puzzles', label: 'Puzzles' });
  if (F.lessons < LESSON_COUNT) todo.push({ icon: '🎓', text: `You've finished ${F.lessons} of ${LESSON_COUNT} lessons. The next one only takes a few minutes.`, link: '/lessons', label: 'Lessons' });
  return json({
    week: P.week, streak: P.streak, bestStreak: P.bestStreak, rating: { now: R.rating, games: R.games, provisional: R.provisional },
    puzzles, overall, weakest, strongest, lessonsThisWeek: ls.results.length, lessonsTotal: F.lessons,
    reviews: rv.n, mistakes: { new: mk.n, fixed: mk.fixed },
    badges: P.badges.filter(b => b.earned).length, badgeTotal: P.badges.length, todo: todo.slice(0, 4),
  });
}
// The coach's Sunday letter: read it, or have it written (src/letter-server.js). It comes with the player's own coach.
async function letter(request, env, user) {
  const got = request.method === 'POST'
    ? await writeLetter(env, user, now(), await readJson(request), (await planOf(env, user)).pro, { RATED_SQL, ratingFrom, tacticScores })
    : await getLetter(env, user, now(), new URL(request.url).searchParams.get('week'));
  return got ? json({ ...got, coach: (await (await getCoach(env, user)).json()).coach }) : err('There is no letter from that week.', 404);
}
// ------------------------------------------------------------ profile page
async function profile(env, viewer, name, url) {
  const u = await playerByName(env, String(name || '').slice(0, 40));
  if (!u) return err('No player with that name.', 404);
  const [P, R, V, tot, recent, pz] = await Promise.all([
    progressData(env, u, url), userRating(env, u.id), variantRatings(env, u.id),
    env.DB.prepare(`SELECT COUNT(*) AS games, COALESCE(SUM(result = 'win'), 0) AS wins, COALESCE(SUM(result = 'draw'), 0) AS draws, COALESCE(SUM(result = 'loss'), 0) AS losses FROM games WHERE user_id = ?`).bind(u.id).first(),
    env.DB.prepare('SELECT id, variant, player_color, preset, result, termination, opening, ply_count, created_at, extra FROM games WHERE user_id = ? ORDER BY created_at DESC LIMIT 10').bind(u.id).all(),
    env.DB.prepare('SELECT rating, solved, best_streak FROM puzzle_stats WHERE user_id = ?').bind(u.id).first(),
  ]);
  const bestWins = R.history.filter(h => h.res === 'win').sort((a, b) => b.opp - a.opp || b.t - a.t).slice(0, 5).map(h => ({ opp: h.opp, t: h.t, id: h.id }));
  if (bestWins.length) {
    const { results } = await env.DB.prepare('SELECT id, preset, extra FROM games WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(bestWins.map(w => w.id))).all();
    for (const w of bestWins) { const g = results.find(x => x.id === w.id); if (g) w.against = botNameOf(g.preset, g.extra, viewer.id === u.id); }
  }
  await ensureExtraTables(env);
  const shares = await env.DB.prepare('SELECT game_id, token FROM game_shares WHERE user_id = ?').bind(u.id).all();
  const shareOf = Object.fromEntries(shares.results.map(x => [x.game_id, shareToken(x)]));
  const isMe = viewer.id === u.id, { pro } = await planOf(env, viewer);
  // Names of games are only shown to the player who gave them.
  const names = isMe ? (await env.DB.prepare('SELECT game_id, name FROM game_names WHERE user_id = ?').bind(u.id).all()).results : [];
  const nameOf = Object.fromEntries(names.map(x => [x.game_id, x.name]));
  return json({
    username: u.username, joined: u.created_at, me: isMe, relation: isMe ? null : await relationTo(env, viewer.id, u.id),
    rating: { rating: R.rating, games: R.games, provisional: R.provisional, peak: R.peak, history: R.history.map(h => h.r) },
    variantRatings: ratingsFor(pro, V.map(({ last, ...v }) => v)), totals: tot,
    puzzles: pz ? { rating: Math.round(pz.rating), solved: pz.solved, bestStreak: pz.best_streak } : null,
    streak: P.streak, bestStreak: P.bestStreak, daily: P.daily, badges: P.badges.filter(b => b.earned).map(({ id, icon, name, desc }) => ({ id, icon, name, desc })), badgeTotal: P.badges.length,
    moves: movesFor(pro, await brilliantTotals(env, u.id)), league: await leagueOf(env, u.id),
    bestWins: bestWins.map(w => ({ ...w, name: nameOf[w.id] || null })), recent: recent.results.map(({ extra, ...g }) => ({ ...g, name: nameOf[g.id] || null, against: botNameOf(g.preset, extra, isMe), opponent: opponentOf(extra) && (isMe ? opponentOf(extra) : 'a friend'), ...(isMe ? {} : { termination: publicEnding(g.termination), opening: publicOpening(g.opening) }), share: shareOf[g.id] || null, id: isMe || viewer.role === 'admin' ? g.id : null })),
  });
}
// The friend's name, for a game played against a person (null for games against Stockfish).
// The name of the bot in a saved game. A coach's name was typed by the player, so only they see it.
function botNameOf(preset, extra, own) {
  let ex = {}; try { ex = JSON.parse(extra || '{}') || {}; } catch (e) {}
  return rivalOf(preset, own ? ex : { ...ex, coachName: ex.bot === 'coach' ? 'Coach' : undefined });
}
function opponentOf(extra) { try { return (JSON.parse(extra || '{}') || {}).opponent || null; } catch (e) { return null; } }
// Is the game with this key (saveGame) saved already? { id } or { id: null }.
async function gameWithKey(env, user, key) {
  if (!/^[\w-]{8,64}$/.test(key)) return err('Bad key.');
  const g = await env.DB.prepare('SELECT id FROM games WHERE user_id = ? AND instr(extra, ?) ORDER BY id LIMIT 1').bind(user.id, `"key":"${key}"`).first();
  return json({ id: g ? g.id : null });
}
async function listGames(env, user) {
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(
    `SELECT g.id, g.variant, g.pos_id, g.player_color, g.preset, g.result, g.termination, g.time_control, g.opening, g.ply_count, g.created_at, g.extra, n.name
     FROM games g LEFT JOIN game_names n ON n.game_id = g.id WHERE g.user_id = ? ORDER BY g.created_at DESC LIMIT 100`
  ).bind(user.id).all();
  for (const g of results) {
    g.opponent = opponentOf(g.extra); g.against = botNameOf(g.preset, g.extra, true);
    let ex = {}; try { ex = JSON.parse(g.extra || '{}') || {}; } catch (e) {}
    g.bot = { bot: ex.bot, coachName: ex.coachName, ladder: ex.ladder, story: ex.story, legend: ex.legend, past: ex.past, find: !!ex.find }; // which bot, for its name (src/bot-name.js)
    delete g.extra;
  }
  return json({ games: results });
}
// ------------------------------------------------------------ public pages for famous games (for search engines)
// /games lists every famous game and top-event game; /games/<id>-<names> shows one, readable without an account.
const PUBLIC_SOURCES = "('famous', 'broadcast')";
const htmlEsc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// "Kasparov, Garry" -> "Garry Kasparov" (only for the usual "Surname, First names" form)
function personName(n) {
  n = String(n || '?').trim().replace('Fran\u0437ois', 'François'); // game 160 came with a Russian letter in Philidor's name
  const m = n.match(/^([^,]+),\s*([^,]+)$/);
  return m ? `${m[2].trim()} ${m[1].trim()}` : n;
}
const slugify = t => String(t).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const hasNames = g => personName(g.white) !== '?' || personName(g.black) !== '?'; // two games in the list have no players at all
const gamePath = g => `/games/${g.id}-${slugify(`${personName(g.white)} vs ${personName(g.black)} ${g.year || ''}`)}`;
const resultWords = r => r === '1-0' ? 'White won' : r === '0-1' ? 'Black won' : r === '1/2-1/2' ? 'Draw' : 'Result unknown';
async function gameTemplate(env, request) {
  const res = await page(env, request, '/gamepage');
  return res.text();
}
function fillTemplate(tpl, head, content, title) {
  return tpl.replace(/<title>[^<]*<\/title>/, () => `<title>${htmlEsc(title)}</title>`).replace('<!--HEAD-->', () => head).replace('<!--CONTENT-->', () => content);
}
const pageHeaders = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600', 'x-public-page': '1' };
// Who played whom in every public game, for the list, the sitemap and "More games with these players". Reading it costs a row per game, and search
// engines open thousands of game pages, so it is kept for six hours instead of being read for every page: the database allows only so many rows a day.
const LIST_HOURS = 6;
let publicGames = null;
async function publicGameList(env) {
  if (publicGames && now() - publicGames.t < LIST_HOURS * 3600000) return publicGames.list;
  const key = new Request('https://games.cache/public-list-2'), kept = await caches.default.match(key).catch(() => null);
  if (kept) { publicGames = await kept.json(); return publicGames.list; }
  const { results } = await env.DB.prepare(`SELECT id, source, white, black, white_elo, black_elo, year, result, event FROM db_games WHERE source IN ${PUBLIC_SOURCES} ORDER BY id`).all();
  publicGames = { t: now(), list: results };
  await caches.default.put(key, new Response(JSON.stringify(publicGames), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${LIST_HOURS * 3600}` } })).catch(() => {});
  return results;
}
const byYear = (a, b) => (a.year || 0) - (b.year || 0) || a.id - b.id;
async function gamePage(env, request, id) {
  const g = await env.DB.prepare(`SELECT id, source, white, black, white_elo, black_elo, result, date, year, event, site, eco, opening, moves, ply FROM db_games WHERE id = ? AND source IN ${PUBLIC_SOURCES}`).bind(id).first();
  if (!g) return notFoundPage('This game doesn’t exist, or it isn’t here any more.');
  const url = new URL(request.url), want = gamePath(g);
  if (url.pathname !== want) return Response.redirect(url.origin + want, 301);
  const W = personName(g.white), B = personName(g.black), moves = (g.moves || '').split(' ').filter(Boolean);
  const nMoves = Math.ceil(moves.length / 2);
  const title = `${W} vs ${B}${g.year ? ', ' + g.year : ''} · CheckBlitz`;
  const desc = `${W} vs ${B}${g.event ? ', ' + g.event : ''}${g.year ? ' (' + g.year + ')' : ''}. ${resultWords(g.result)} in ${nMoves} moves${g.opening ? '. Opening: ' + g.opening : ''}. Play through every move on CheckBlitz.`;
  const canon = 'https://checkblitz.com' + want;
  // More games with the same players (helps people and search engines find related games).
  const same = new Set([g.white, g.black]);
  const more = (await publicGameList(env)).filter(m => m.id !== g.id && (same.has(m.white) || same.has(m.black))).sort(byYear).slice(0, 10);
  let mv = '';
  moves.forEach((san, i) => { if (i % 2 === 0) mv += `<span class="n">${i / 2 + 1}.</span>`; mv += `<span class="m">${htmlEsc(san)}</span> `; });
  const elo = e => e ? `<span class="elo">${e}</span>` : '';
  const ld = { '@context': 'https://schema.org', '@type': 'Game', name: `${W} vs ${B}`, description: desc, url: canon };
  const head = `<meta name="description" content="${htmlEsc(desc)}">
<link rel="canonical" href="${canon}">
<meta property="og:type" content="article"><meta property="og:site_name" content="CheckBlitz">
<meta property="og:title" content="${htmlEsc(title)}"><meta property="og:description" content="${htmlEsc(desc)}"><meta property="og:url" content="${canon}">
<meta property="og:image" content="https://checkblitz.com/landing/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
  const content = `<p class="small"><a href="/games">← All famous games</a></p>
<h1>${htmlEsc(W)} vs ${htmlEsc(B)}</h1>
<p class="sub">${htmlEsc([g.event, g.year].filter(Boolean).join(' · '))}${g.result ? ' · <b>' + htmlEsc(g.result) + '</b> (' + resultWords(g.result) + ')' : ''} · ${nMoves} moves</p>
<div class="layout">
  <div>
    <div class="pl" id="pl-top"></div>
    <div class="board" id="board"></div>
    <div class="pl" id="pl-bot"></div>
    <div hidden><div id="pl-white-src"><span>♔ ${htmlEsc(W)}${elo(g.white_elo)}</span></div><div id="pl-black-src"><span>♚ ${htmlEsc(B)}${elo(g.black_elo)}</span></div></div>
    <div class="ctrl"><button id="b-first" title="Start">⏮</button><button id="b-prev" title="Back (←)">◀</button><button id="b-next" title="Forward (→)">▶</button><button id="b-last" title="End">⏭</button><button id="b-flip" title="Flip board">⇅</button></div>
  </div>
  <div>
    <div class="card"><div class="acts">
      <a class="main" href="/board?dbgame=${g.id}">🔍 Review with Stockfish</a>
      <a href="/gif?game=${g.id}">🎞 Make a video or GIF</a>
      <a href="/board">♟️ Play a bot</a>
    </div><p class="muted small" style="margin:8px 0 0">Reviewing needs a free account (new accounts start with Pro for free).</p></div>
    <div class="card"><h2>Moves</h2><div class="moves" id="moves">${mv || '<span class="muted">No moves recorded.</span>'}</div></div>
    <div class="card"><h2>About this game</h2><div class="facts">
      <b>White</b><span>${htmlEsc(W)}${g.white_elo ? ' (' + g.white_elo + ')' : ''}</span>
      <b>Black</b><span>${htmlEsc(B)}${g.black_elo ? ' (' + g.black_elo + ')' : ''}</span>
      ${g.event ? `<b>Event</b><span>${htmlEsc(g.event)}</span>` : ''}
      ${g.year ? `<b>Year</b><span>${g.year}</span>` : ''}
      ${g.opening ? `<b>Opening</b><span>${htmlEsc(g.opening)}${g.eco ? ' (' + htmlEsc(g.eco) + ')' : ''}</span>` : ''}
      <b>Result</b><span>${htmlEsc(g.result || '?')} · ${resultWords(g.result)}</span>
    </div></div>
    ${more.length ? `<div class="card more"><h2>More games with these players</h2>${more.map(m => `<a href="${gamePath(m)}">${htmlEsc(personName(m.white))} vs ${htmlEsc(personName(m.black))} <span>${m.year || ''} · ${htmlEsc(m.result || '')}</span></a>`).join('')}</div>` : ''}
  </div>
</div>
<script type="application/json" id="game-data">${JSON.stringify({ id: g.id, moves: g.moves || '' }).replace(/</g, '\\u003c')}</script>`;
  return new Response(fillTemplate(await gameTemplate(env, request), head, content, title), { headers: pageHeaders });
}
async function gamesIndex(env, request) {
  const results = (await publicGameList(env)).filter(hasNames).sort((a, b) => (b.source === 'broadcast') - (a.source === 'broadcast') || byYear(a, b));
  const groups = new Map();
  for (const g of results) {
    const k = g.source === 'broadcast' ? '🏆 Recent top events' : !g.year ? 'Year unknown' : g.year < 1800 ? 'Before 1800' : `${Math.floor(g.year / (g.year < 1900 ? 50 : 10)) * (g.year < 1900 ? 50 : 10)}s`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(g);
  }
  const title = 'Famous chess games: play through every move · CheckBlitz';
  const desc = `${results.length} famous chess games from the 1600s to today, including World Championship games. Play through every move, free.`;
  const head = `<meta name="description" content="${htmlEsc(desc)}">
<link rel="canonical" href="https://checkblitz.com/games">
<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${htmlEsc(title)}"><meta property="og:description" content="${htmlEsc(desc)}">
<meta property="og:url" content="https://checkblitz.com/games"><meta property="og:image" content="https://checkblitz.com/landing/og.jpg"><meta name="twitter:card" content="summary_large_image">`;
  let list = '';
  for (const [k, gs] of groups) {
    list += `<h3>${htmlEsc(k)}</h3>`;
    for (const g of gs) list += `<a href="${gamePath(g)}"${g.event ? ` data-e="${htmlEsc(g.event)}"` : ''}><span class="y">${g.year || ''}</span><span>${htmlEsc(personName(g.white))} vs ${htmlEsc(personName(g.black))}</span><span class="r">${htmlEsc(g.result || '')}</span></a>`;
  }
  const content = `<h1>Famous chess games</h1>
<p class="sub">${results.length} games, from the oldest recorded games to this year’s top events. Tap one to play through it move by move.</p>
<input id="filter" placeholder="Search players, years or events…" autocomplete="off"><div class="muted small" id="shown"></div>
<div class="list">${list}</div>`;
  return new Response(fillTemplate(await gameTemplate(env, request), head, content, title), { headers: pageHeaders });
}
async function gamesSitemap(env) {
  const results = await publicGameList(env);
  const urls = ['https://checkblitz.com/games', ...results.filter(hasNames).map(g => 'https://checkblitz.com' + gamePath(g))];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${htmlEsc(u)}</loc></url>`).join('\n')}\n</urlset>\n`,
    { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
// ------------------------------------------------------------ weekly "Beat the bot" challenge
// Each week (Monday to Sunday, India time) has a target bot. Your score is your quickest win against it:
// a rated game of normal chess, counted in your moves. Everyone can take part and see their own result;
// the full leaderboard is for Pro.
const WEEK_TARGETS = ['e800', 'e1000', 'e600', 'e1200', 'e900', 'e1100', 'e700', 'e1300'];
const IST = 5.5 * 3600e3, WEEK = 7 * 86400000;
function challengeWeek(t = Date.now()) {
  const d = new Date(t + IST);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day) - IST;
  const n = Math.floor((start + IST - Date.UTC(2024, 0, 1)) / WEEK); // 1 Jan 2024 was a Monday
  return { n, start, end: start + WEEK, target: WEEK_TARGETS[((n % WEEK_TARGETS.length) + WEEK_TARGETS.length) % WEEK_TARGETS.length] };
}
async function challengeApi(env, user) {
  const w = challengeWeek();
  await ensureLate(env);
  const { results } = await env.DB.prepare(`SELECT g.id, g.user_id, u.username, u.role, g.ply_count, g.created_at FROM games g JOIN users u ON u.id = g.user_id
    WHERE g.preset = ? AND g.variant = 'standard' AND g.result = 'win' AND g.created_at >= ? AND g.created_at < ? AND g.extra LIKE '%"rated":true%' AND u.disabled = 0 AND ${inWeek('game', 'g.id', w.start)}
    ORDER BY g.ply_count, g.created_at`).bind(w.target, w.start, w.end).all();
  const best = new Map();
  for (const g of results) if (!best.has(g.user_id)) best.set(g.user_id, g);
  const board = [...best.values()].map((g, i) => ({ rank: i + 1, username: g.username, moves: Math.ceil(g.ply_count / 2), at: g.created_at, me: !!user && g.user_id === user.id, id: g.user_id === (user && user.id) ? g.id : undefined }));
  const plan = user ? await planOf(env, user) : { pro: false };
  const mine = board.find(r => r.me) || null;
  const { n: games } = user ? await env.DB.prepare(`SELECT COUNT(*) AS n FROM games WHERE user_id = ? AND preset = ? AND variant = 'standard' AND created_at >= ? AND created_at < ? AND extra LIKE '%"rated":true%' AND ${inWeek('game', 'games.id', w.start)}`)
    .bind(user.id, w.target, w.start, w.end).first() : { n: 0 };
  return json({
    week: w.n, start: w.start, end: w.end, target: w.target, elo: parseInt(w.target.slice(1), 10), players: board.length, others: [...best.values()].filter(g => g.role !== 'admin').length,
    guest: !user, pro: !!plan.pro, mine, tries: games,
    leaderboard: plan.pro ? board.slice(0, 25) : null,
  });
}
// ------------------------------------------------------------ notifications (web push)
// People can switch on two kinds, each by itself: a daily "your puzzle is ready" (push_subs), and "it's your move" in games
// against friends (turn_alerts, further down). A browser has one address for both. The key pair that signs them (VAPID) is
// made once and kept in the database (nothing to configure).
let pushTables = false;
async function ensurePushTables(env) {
  if (pushTables) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS push_keys (id INTEGER PRIMARY KEY, public_key TEXT NOT NULL, private_jwk TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id INTEGER, created_at INTEGER NOT NULL, last_sent TEXT)'),
  ]);
  pushTables = true;
}
async function vapidKeys(env) {
  await ensurePushTables(env);
  let k = await env.DB.prepare('SELECT public_key, private_jwk FROM push_keys WHERE id = 1').first();
  if (!k) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = b64u(await crypto.subtle.exportKey('raw', pair.publicKey));
    const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
    await env.DB.prepare('INSERT OR IGNORE INTO push_keys (id, public_key, private_jwk) VALUES (1, ?, ?)').bind(pub, jwk).run();
    k = await env.DB.prepare('SELECT public_key, private_jwk FROM push_keys WHERE id = 1').first();
  }
  return k;
}
// Notifications are sent by the browser makers' own servers (Chrome and Samsung, Firefox, Safari, Edge). Any other address
// isn't a browser's. TEST_PUSH is only set by the automatic tests, which stand in for such a server.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|(.+\.)?push\.services\.mozilla\.com|(.+\.)?push\.apple\.com|(.+\.)?notify\.windows\.com)$/;
function pushHost(env, endpoint) {
  if (env.TEST_PUSH && endpoint.startsWith(env.TEST_PUSH)) return true;
  try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.test(u.hostname); } catch (e) { return false; }
}
const goodEndpoint = (env, ep) => /^https?:\/\/[^\s]{10,1000}$/.test(ep) && pushHost(env, ep);
// This site's signature for one push service, good for 12 hours. Apple asks not to make a new one more than once an hour.
const pushSigned = new Map();
async function pushSignature(env, aud) {
  const t = Math.floor(now() / 1000), k = await vapidKeys(env), had = pushSigned.get(aud);
  if (had && had.key === k.public_key && had.until > t + 3600) return had.header;
  const key = await crypto.subtle.importKey('jwk', JSON.parse(k.private_jwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = o => b64u(new TextEncoder().encode(JSON.stringify(o))), until = t + 12 * 3600;
  const said = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud, exp: until, sub: 'https://checkblitz.com' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(said));
  const header = `vapid t=${said}.${b64u(sig)}, k=${k.public_key}`;
  pushSigned.set(aud, { key: k.public_key, until, header });
  return header;
}
// Returns the push service's answer: 2xx is sent, 404 and 410 mean the address is gone, 0 is no answer.
async function sendPush(env, endpoint, headers, body) {
  try {
    const Authorization = await pushSignature(env, new URL(endpoint).origin);
    const r = await fetch(endpoint, { method: 'POST', headers: { ...headers, Authorization, ...(body ? { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream' } : { 'Content-Length': '0' }) }, body, signal: AbortSignal.timeout(5000) });
    return r.status;
  } catch (e) { return 0; }
}
async function pushSubscribe(request, env, user) {
  const b = await readJson(request);
  const ep = String(b.endpoint || '');
  if (!goodEndpoint(env, ep)) return err('Daily reminders don’t work in this browser. Please try Chrome, Firefox, Edge or Safari.');
  // A day's tries from one network, for a whole school's worth of browsers.
  const [n] = await countTry(env, ['p:' + await shortHash('push:' + networkOf(request))], now(), DAY);
  if (n > 100) return err('Too many reminders were switched on from your network today. Please try again tomorrow.', 429);
  await ensurePushTables(env);
  await env.DB.prepare('INSERT INTO push_subs (endpoint, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id')
    .bind(ep, user ? user.id : null, now()).run();
  return json({ ok: true });
}
async function pushUnsubscribe(request, env) {
  const b = await readJson(request);
  await ensurePushTables(env);
  await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(String(b.endpoint || '')).run();
  return json({ ok: true });
}
// Send today's reminder to people who haven't had it yet (at most 40 per run, to stay inside Cloudflare's limits).
async function sendDailyReminders(env) {
  await ensurePushTables(env);
  const today = dayKey();
  const { results } = await env.DB.prepare('SELECT endpoint FROM push_subs WHERE last_sent IS NULL OR last_sent < ? ORDER BY created_at LIMIT 40').bind(today).all();
  let sent = 0, gone = 0;
  for (const { endpoint } of results) {
    if (!pushHost(env, endpoint)) { await env.DB.prepare('UPDATE push_subs SET last_sent = ? WHERE endpoint = ?').bind(today, endpoint).run(); continue; } // saved before addresses were checked: passed over
    const status = await sendPush(env, endpoint, { TTL: '43200', Urgency: 'normal' });
    if (status === 404 || status === 410) { await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run(); gone++; }
    else { await env.DB.prepare('UPDATE push_subs SET last_sent = ? WHERE endpoint = ?').bind(today, endpoint).run(); if (status >= 200 && status < 300) sent++; }
  }
  return { sent, gone, tried: results.length };
}
// ------------------------------------------------------------ "It's your move" (web push)
// A player can ask for a notification when a friend has moved, on each phone or computer by itself. What it says is only
// that it is their move: no name, no move and no position, because it can show on a locked screen.
// None is sent while they are looking at the game on any device (the page says so every few seconds, see play.js), and
// one waits ALERT_WAIT first: in a fast game they have answered by then. A device that is logged out gets none.
// ALERT_WAIT is longer than SEEN_FOR, so someone whose phone died with the game open is told too. Both fit in the 30
// seconds Cloudflare allows after an answer.
const ALERT_WAIT = 18000, SEEN_FOR = 16000, ALERT_DEVICES = 10, ALERT_GAMES_AN_HOUR = 10;
let turnTables = false;
async function ensureTurnTables(env) {
  if (turnTables) return;
  await env.DB.batch([
    // session: the login it was switched on with. seen_game and seen_at: the game this player last had open, and when.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS turn_alerts (endpoint TEXT PRIMARY KEY, user_id INTEGER NOT NULL, session TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL, seen_game TEXT, seen_at INTEGER NOT NULL DEFAULT 0)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_turn_alerts_user ON turn_alerts(user_id)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS turn_sent (user_id INTEGER NOT NULL, game_id TEXT NOT NULL, ply INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))'),
  ]);
  turnTables = true;
}
const sessionOf = request => sha256(getCookie(request, SESSION_COOKIE) || '');
async function turnAlertsOn(request, env, user) {
  const b = await readJson(request), ep = String(b.endpoint || ''), { p256dh, auth } = b.keys || {};
  if (!goodEndpoint(env, ep) || !goodKeys(String(p256dh || ''), String(auth || ''))) return err('Alerts don’t work in this browser. Please try Chrome, Firefox, Edge or Safari.');
  const [n] = await countTry(env, ['p:' + await shortHash('push:' + networkOf(request))], now(), DAY);
  if (n > 100) return err('Alerts were switched on too often from your network today. Please try again tomorrow.', 429);
  await ensureTurnTables(env);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO turn_alerts (endpoint, user_id, session, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, session = excluded.session, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at, seen_at = 0`).bind(ep, user.id, await sessionOf(request), p256dh, auth, now()),
    env.DB.prepare('DELETE FROM turn_alerts WHERE user_id = ?1 AND endpoint NOT IN (SELECT endpoint FROM turn_alerts WHERE user_id = ?1 ORDER BY created_at DESC LIMIT ?2)').bind(user.id, ALERT_DEVICES),
  ]);
  return json({ ok: true });
}
async function turnAlertsOff(request, env) {
  const ep = String((await readJson(request)).endpoint || '');
  await ensureTurnTables(env);
  await env.DB.prepare('DELETE FROM turn_alerts WHERE endpoint = ?').bind(ep).run();
  return json({ ok: true });
}
// Which notifications this browser gets. A player who logged out and in again gets their alerts back here.
async function pushState(request, env, user) {
  const ep = String((await readJson(request)).endpoint || '');
  await ensurePushTables(env); await ensureTurnTables(env);
  const daily = await env.DB.prepare('SELECT 1 FROM push_subs WHERE endpoint = ?').bind(ep).first();
  const other = await env.DB.prepare('SELECT 1 FROM turn_alerts WHERE endpoint = ? AND user_id != ?').bind(ep, user ? user.id : 0).first();
  const turn = user && await env.DB.prepare('SELECT session FROM turn_alerts WHERE endpoint = ? AND user_id = ?').bind(ep, user.id).first();
  if (turn) { const s = await sessionOf(request); if (turn.session !== s) await env.DB.prepare('UPDATE turn_alerts SET session = ? WHERE endpoint = ?').bind(s, ep).run(); }
  return json({ daily: !!daily, turns: !!turn, other: !!other }); // other: somebody else who uses this browser has alerts here
}
// The page is showing this game, or (away) no longer is.
async function gameSeen(env, user, id, away) {
  await ensureTurnTables(env);
  if (away) await env.DB.prepare('UPDATE turn_alerts SET seen_at = 0 WHERE user_id = ? AND seen_game = ?').bind(user.id, id).run();
  else await env.DB.prepare('UPDATE turn_alerts SET seen_game = ?, seen_at = ? WHERE user_id = ?').bind(id, now(), user.id).run();
}
// Runs after a move, or after a friend joined, when that has been answered. actorId: whoever did it (none for a guest).
async function turnAlert(env, id, actorId, wait = ALERT_WAIT) {
  await ensureTurnTables(env);
  const plies = g => (g.moves ? g.moves.split(' ').length : 0);
  const g = await onlineLoad(env, id);
  if (!g || g.status !== 'active') return;
  const [to, other] = plies(g) % 2 ? [g.black_id, g.white_id] : [g.white_id, g.black_id];
  if (!to || isGuestId(to) || to === actorId) return;
  const devices = async () => (await env.DB.prepare('SELECT a.* FROM turn_alerts a JOIN sessions s ON s.token_hash = a.session AND s.user_id = a.user_id AND s.expires_at > ? WHERE a.user_id = ?').bind(now(), to).all()).results;
  if (!(await devices()).length || await hasBlocked(env, to, other)) return;
  await new Promise(ok => setTimeout(ok, wait));
  const [g2, list] = await Promise.all([onlineLoad(env, id), devices()]), t = now();
  if (!g2 || g2.status !== 'active' || plies(g2) !== plies(g)) return; // answered, or over
  if (!list.length || list.some(d => d.seen_game === id && d.seen_at > t - SEEN_FOR)) return;
  const c = clocksNow(g2, t), left = g2.base_ms && g2.turn_since ? c[c.turn] : DAY;
  if (left < 5000) return;
  const hour = await env.DB.prepare('SELECT COUNT(*) AS n FROM turn_sent WHERE user_id = ? AND t > ? AND game_id != ?').bind(to, t - 3600000, id).first();
  if (hour.n >= ALERT_GAMES_AN_HOUR) return;
  // One for each move. The wait above keeps a fast game from becoming a row of alerts: whoever is back at the board gets none.
  const mine = await env.DB.prepare(`INSERT INTO turn_sent (user_id, game_id, ply, t) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (user_id, game_id) DO UPDATE SET ply = excluded.ply, t = excluded.t WHERE ply != excluded.ply`).bind(to, id, plies(g), t).run();
  if (!mine.meta.changes) return;
  const message = JSON.stringify({ kind: 'turn', game: id, start: !plies(g) });
  await Promise.all(list.map(async d => {
    // Topic: a newer one for the same game takes the place of one that hasn't been delivered yet.
    const status = await sendPush(env, d.endpoint, { TTL: String(Math.ceil(left / 1000)), Urgency: 'high', Topic: id }, await encryptPush(message, d.p256dh, d.auth));
    if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM turn_alerts WHERE endpoint = ?').bind(d.endpoint).run();
    else if (status < 200 || status > 299) await logError(env, 'server', 'turn alert', `The push service answered ${status}`, new URL(d.endpoint).hostname);
  }));
}
// Forgets which games were alerted about, and devices whose login ended over 90 days ago for good.
async function turnCleanup(env) {
  await ensureTurnTables(env);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM turn_sent WHERE t < ?').bind(now() - 7 * DAY),
    env.DB.prepare('DELETE FROM turn_alerts WHERE created_at < ? AND session NOT IN (SELECT token_hash FROM sessions)').bind(now() - 90 * DAY),
  ]);
}
// ------------------------------------------------------------ public leaderboards (one page, everyone can see it)
// Admins and disabled accounts are left out. ⭐ marks Pro players.
async function leaderboardsApi(env, user) {
  const me = user ? user.username : null;
  const mark = rows => rows.map(r => ({ ...r, me: r.username === me }));
  const [puz, rush3, rush5, survival, daily, games, ch, pros] = await Promise.all([
    env.DB.prepare(`SELECT u.username, ROUND(p.rating) AS rating, p.played FROM puzzle_stats p JOIN users u ON u.id = p.user_id
      WHERE u.role != 'admin' AND u.disabled = 0 AND p.played >= 20 ORDER BY p.rating DESC LIMIT 15`).all(),
    env.DB.prepare(`SELECT u.username, p.rush3_best AS score FROM puzzle_stats p JOIN users u ON u.id = p.user_id
      WHERE u.role != 'admin' AND u.disabled = 0 AND p.rush3_best > 0 ORDER BY p.rush3_best DESC LIMIT 10`).all(),
    env.DB.prepare(`SELECT u.username, p.rush5_best AS score FROM puzzle_stats p JOIN users u ON u.id = p.user_id
      WHERE u.role != 'admin' AND u.disabled = 0 AND p.rush5_best > 0 ORDER BY p.rush5_best DESC LIMIT 10`).all(),
    (async () => { await ensureSurvival(env); return env.DB.prepare(`SELECT u.username, s.best AS score FROM puzzle_survival s JOIN users u ON u.id = s.user_id
      WHERE u.role != 'admin' AND u.disabled = 0 AND s.best > 0 ORDER BY s.best DESC, s.updated_at LIMIT 10`).all(); })(),
    (async () => { await env.DB.prepare(DAILY_TABLE).run();
      return env.DB.prepare(`SELECT u.username, d.day FROM daily_puzzle d JOIN users u ON u.id = d.user_id
        WHERE u.role != 'admin' AND u.disabled = 0 AND d.day >= ? ORDER BY u.username, d.day`).bind(new Date(Date.now() - 400 * DAY).toISOString().slice(0, 10)).all(); })(),
    leaderboard(env).then(r => r.json()),
    challengeApi(env, null).then(r => r.json()).catch(() => null),
    (async () => { await ensurePlanTables(env); return env.DB.prepare('SELECT u.username FROM pro_plans p JOIN users u ON u.id = p.user_id WHERE p.pro_until > ?').bind(now()).all(); })(),
  ]);
  // Current daily-puzzle streaks (a streak still counts if today's puzzle isn't done yet).
  const today = dayNum(new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10));
  const byUser = new Map();
  for (const r of daily.results) { if (!byUser.has(r.username)) byUser.set(r.username, new Set()); byUser.get(r.username).add(dayNum(r.day)); }
  const streaks = [];
  for (const [username, days] of byUser) {
    // The days are the players' own dates: west of India it can still be yesterday, so the day before that counts too,
    // and east of India it can already be tomorrow.
    let d = days.has(today + 1) ? today + 1 : days.has(today) ? today : days.has(today - 1) ? today - 1 : today - 2, n = 0;
    while (days.has(d)) { n++; d--; }
    if (n > 0) streaks.push({ username, streak: n });
  }
  streaks.sort((a, b) => b.streak - a.streak);
  const rated = games.players.filter(p => p.rating != null && p.rated_games >= 5).slice(0, 15).map(p => ({ username: p.username, rating: p.rating, games: p.rated_games }));
  let challenge = null;
  if (ch) {
    const w = challengeWeek();
    await ensureLate(env);
    const { results } = await env.DB.prepare(`SELECT u.username, MIN(g.ply_count) AS ply FROM games g JOIN users u ON u.id = g.user_id
      WHERE g.preset = ? AND g.variant = 'standard' AND g.result = 'win' AND g.created_at >= ? AND g.created_at < ? AND g.extra LIKE '%"rated":true%' AND u.disabled = 0 AND u.role != 'admin' AND ${inWeek('game', 'g.id', w.start)}
      GROUP BY u.id ORDER BY ply, MIN(g.created_at) LIMIT 3`).bind(w.target, w.start, w.end).all();
    challenge = { elo: ch.elo, players: ch.others, top: mark(results.map(r => ({ username: r.username, moves: Math.ceil(r.ply / 2) }))) };
  }
  if (proFree(env)) pros.results = [rated, puz.results, streaks, rush3.results, rush5.results, survival.results, challenge ? challenge.top : []].flat().map(r => ({ username: r.username })); // everyone on this page
  return json({
    pro: [...new Set(pros.results.map(r => r.username))],
    games: mark(rated), puzzles: mark(puz.results), streaks: mark(streaks.slice(0, 10)),
    rush3: mark(rush3.results), rush5: mark(rush5.results), survival: mark(survival.results), challenge,
  }, 200, { 'cache-control': 'no-store' });
}
// ------------------------------------------------------------ puzzles from the YouTube Shorts
// An admin makes a puzzle from a position in a video: title, YouTube link, the position (FEN) and the solution
// (moves in normal notation, solver first). Each gets a page, /v/<id>, to link in the video description.
// Nothing else on the site links to these pages.
let videoTable = false;
async function ensureVideoTable(env) {
  if (videoTable) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS video_puzzles (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, video TEXT NOT NULL,
    fen TEXT NOT NULL, moves TEXT NOT NULL, created_at INTEGER NOT NULL, views INTEGER NOT NULL DEFAULT 0, solves INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0)`).run();
  videoTable = true;
}
function youtubeId(u) {
  u = String(u || '').trim();
  const m = u.match(/(?:youtu\.be\/|youtube\.com\/(?:shorts\/|watch\?(?:.*&)?v=|embed\/|live\/))([A-Za-z0-9_-]{11})/) || u.match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}
// Check a solution: legal moves from the position, solver first, ending on the solver's move. Returns UCI moves.
function checkSolution(fen, sanText) {
  const setup = parseFen(String(fen || '').trim());
  if (setup.isErr) return { error: 'That position (FEN) isn’t valid. Copy it from the analysis board.' };
  const start = Chess.fromSetup(setup.value);
  if (start.isErr) return { error: 'That position isn’t a legal chess position.' };
  const pos = start.value, startFen = makeFen(pos.toSetup()), ucis = [];
  const sans = String(sanText || '').replace(/\d+\.(\.\.)?/g, ' ').split(/\s+/).filter(t => t && t !== '…' && t !== '...');
  if (!sans.length) return { error: 'Add the solution moves, for example: Qxf7+ Kxf7 Bc4#' };
  if (sans.length % 2 === 0) return { error: 'The solution should end with the solver’s move (an odd number of moves: your move, their reply, your move…).' };
  for (const s of sans) {
    const m = parseSan(pos, s);
    if (!m) return { error: `“${s}” isn’t a legal move in that position.` };
    ucis.push(makeUci(m)); pos.play(m);
  }
  return { moves: ucis.join(' '), fen: startFen };
}
async function adminVideoPuzzles(request, env, method) {
  await ensureVideoTable(env);
  if (method === 'POST') {
    const b = await readJson(request);
    const title = String(b.title || '').trim().slice(0, 100), video = youtubeId(b.video);
    if (!title) return err('Give the puzzle a title.');
    if (!video) return err('That doesn’t look like a YouTube link. Paste the Short’s link (youtube.com/shorts/…).');
    const sol = checkSolution(b.fen, b.solution);
    if (sol.error) return err(sol.error);
    const r = await env.DB.prepare('INSERT INTO video_puzzles (title, video, fen, moves, created_at) VALUES (?, ?, ?, ?, ?)').bind(title, video, sol.fen, sol.moves, now()).run();
    const id = r.meta.last_row_id;
    return json({ ok: true, id, link: 'https://checkblitz.com/v/' + id });
  }
  const { results } = await env.DB.prepare('SELECT id, title, video, views, solves, hidden, created_at FROM video_puzzles ORDER BY id DESC LIMIT 200').all();
  return json({ puzzles: results });
}
async function videoPuzzlePage(env, request, id) {
  await ensureVideoTable(env);
  const v = await env.DB.prepare('SELECT * FROM video_puzzles WHERE id = ? AND hidden = 0').bind(id).first();
  if (!v) return notFoundPage('This puzzle doesn’t exist, or it isn’t here any more.');
  await env.DB.prepare('UPDATE video_puzzles SET views = views + 1 WHERE id = ?').bind(id).run();
  const side = (v.fen.split(' ')[1] || 'w') === 'w' ? 'White' : 'Black';
  const n = Math.ceil(v.moves.split(' ').length / 2);
  const canon = 'https://checkblitz.com/v/' + v.id, watch = 'https://www.youtube.com/shorts/' + v.video;
  const title = `${v.title} · Chess puzzle · CheckBlitz`;
  const desc = `Chess puzzle from a Rook_Replay Short: ${side} to play and win${n > 1 ? ` in ${n} moves` : ''}. Solve it, then watch the video.`;
  const head = `<meta name="description" content="${htmlEsc(desc)}">
<link rel="canonical" href="${canon}">
<meta property="og:type" content="article"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${htmlEsc(v.title)}">
<meta property="og:description" content="${htmlEsc(desc)}"><meta property="og:url" content="${canon}">
<meta property="og:image" content="https://img.youtube.com/vi/${v.video}/hqdefault.jpg"><meta name="twitter:card" content="summary_large_image">`;
  const content = `<h1>${htmlEsc(v.title)}</h1>
<p class="sub">From a Rook_Replay Short · <b>${side} to play</b>${n > 1 ? ` · ${n} moves to find` : ''}</p>
<div class="layout">
  <div><div id="board"></div></div>
  <div>
    <div class="card"><div class="status" id="status">Loading…</div>
      <div class="ctrl2"><button id="b-hint" type="button">💡 Hint</button><button id="b-answer" type="button">Show answer</button><button id="b-again" type="button">↺ Retry</button></div>
      <div id="after" hidden></div></div>
    <div class="card"><h2>The video</h2>
      <a class="yt" href="${watch}" target="_blank" rel="noopener"><img src="https://img.youtube.com/vi/${v.video}/hqdefault.jpg" alt="${htmlEsc(v.title)} (YouTube Short)" loading="lazy"><span>▶ Watch the Short on YouTube</span></a>
      <p class="muted small" style="margin:8px 0 0">Try the puzzle first, then watch the video to see the idea explained.</p></div>
  </div>
</div>
<script type="application/json" id="vp-data">${JSON.stringify({ id: v.id, fen: v.fen, moves: v.moves.split(' '), watch }).replace(/</g, '\\u003c')}</script>`;
  const tpl = await (await page(env, request, '/vpuzzle')).text();
  return new Response(fillTemplate(tpl, head, content, title), { headers: pageHeaders });
}
// ------------------------------------------------------------ puzzles made by players (/puzzle-maker and /p/<id>)
// Called when needed, because some of these helpers are further down.
const PP = () => playerPuzzles({ json, err, readJson, cleanLine, roomTextProblem, newToken, htmlEsc, fillTemplate, page, blockPlayer, blockedApart, ensureSocialTables, REPORT_REASONS, REPORTS_A_DAY });
const PP_PAGE = new RegExp(`^/p/(${PUZZLE_ID})$`), PP_API = new RegExp(`^/api/player-puzzles/(${PUZZLE_ID})(?:/(tried|report))?$`);
// ------------------------------------------------------------ puzzle duels (/duel and /duel/<id>)
const DU = () => duels({ json, err, readJson, newToken, htmlEsc, fillTemplate, page, blockedApart, ensureSocialTables, friendGuest, newFriendGuest });
const DU_PAGE = new RegExp(`^/duel(?:/(${DUEL_ID}))?$`), DU_API = new RegExp(`^/api/duels/(${DUEL_ID})(?:/(start|move|giveup))?$`);
// ------------------------------------------------------------ plans: Free and Pro
// Free accounts get daily limits on some features; Pro (and admins) have none. Days reset at midnight India time.
// Pro is given with codes that an admin creates (until online payments are set up).
// Guests have no account, so their (smaller) limits are kept in their browser by the pages themselves.
const FREE_LIMITS = { review: 5, puzzle: 15, rush: 5, survival: 5, weak: 1, gif: 3 }; // gif: GIFs and videos together
const FREE_REPERTOIRE_LINES = 3; // per colour
const dayKey = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
// Pro free for everyone, for now (src/free-pro.js). Never while people can pay for it.
const proFree = env => env.PRO_FREE === 'on' && !paymentsOn(env);
let planTables = false, clockStopped = null;
const proNow = () => clockStopped || now(); // for Pro days: they are not used up while Pro is free for everyone. After ensurePlanTables.
async function ensurePlanTables(env) {
  if (planTables) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pro_plans (user_id INTEGER PRIMARY KEY, pro_until INTEGER NOT NULL, updated_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS usage (user_id INTEGER NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, day, kind, ref))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pro_codes (code TEXT PRIMARY KEY, days INTEGER NOT NULL, note TEXT, created_by INTEGER, created_at INTEGER NOT NULL, used_by INTEGER, used_at INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pro_trials (user_id INTEGER PRIMARY KEY, started_at INTEGER NOT NULL, ends_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pro_orders (order_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, plan TEXT NOT NULL, amount INTEGER NOT NULL, days INTEGER NOT NULL, status TEXT NOT NULL, payment_id TEXT UNIQUE, created_at INTEGER NOT NULL, paid_at INTEGER)'),
    // One row for each Razorpay payment that gave Pro or was refunded. until_at: when the player's Pro ended right after this payment.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pro_payments (payment_id TEXT PRIMARY KEY, order_id TEXT, until_at INTEGER, refunded_at INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pro_free (id INTEGER PRIMARY KEY, since INTEGER NOT NULL)'),
    // Who invited whom (from a friend's invite link).
    env.DB.prepare('CREATE TABLE IF NOT EXISTS referrals (user_id INTEGER PRIMARY KEY, referrer_id INTEGER NOT NULL, created_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_referrals_by ON referrals(referrer_id)'),
    // Players who already got their Pro days for inviting friends (one row each, so it can only happen once).
    env.DB.prepare('CREATE TABLE IF NOT EXISTS referral_rewards (user_id INTEGER PRIMARY KEY, days INTEGER NOT NULL, claim TEXT NOT NULL, created_at INTEGER NOT NULL)'),
    // The same for the second reward (paid at 10 friends when it was new, hence the name; those players keep it).
    env.DB.prepare('CREATE TABLE IF NOT EXISTS ambassador_rewards (user_id INTEGER PRIMARY KEY, days INTEGER NOT NULL, claim TEXT NOT NULL, created_at INTEGER NOT NULL)'),
  ]);
  await ensureNotices(env);
  clockStopped = await proClock(env, proFree(env), now());
  planTables = true;
}
// Every new account: a note of the friend who invited them (from /invite/<name>). (The Pro trial is startTrial.)
async function afterSignup(env, request, body, userId) {
  try {
    await ensurePlanTables(env);
    const t = now();
    const stmts = [];
    const refName = String(body.ref || getCookie(request, 'cb_ref') || '').trim();
    if (/^[A-Za-z0-9_-]{3,20}$/.test(refName)) {
      const ref = await playerByName(env, refName);
      if (ref && ref.id !== userId) stmts.push(env.DB.prepare('INSERT OR IGNORE INTO referrals (user_id, referrer_id, created_at) VALUES (?, ?, ?)').bind(userId, ref.id, t));
    }
    if (stmts.length) await env.DB.batch(stmts);
  } catch (e) { /* never block a sign-up */ }
}
async function friendsInvited(env, userId) {
  await ensurePlanTables(env);
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?').bind(userId).first();
  return r ? r.n : 0;
}
// Invite 5 friends, get 7 days of Pro; invite another 10 (15 in all), get 7 more. Each once per player. A friend counts once they have finished a game, so empty
// accounts don't. (Nothing is checked about networks or devices: brothers, sisters and classmates share those.)
const INVITE_REWARDS = [
  { table: 'referral_rewards', friends: 5, days: 7, title: '🤝 You got 7 days of Pro' },
  { table: 'ambassador_rewards', friends: 15, days: 7, title: '🤝 You got 7 more days of Pro' },
];
const FRIENDS_PLAYED_SQL = 'SELECT COUNT(*) FROM referrals r JOIN users u ON u.id = r.user_id WHERE r.referrer_id = ?1 AND u.disabled = 0 AND EXISTS (SELECT 1 FROM games g WHERE g.user_id = r.user_id AND g.moves != \'\')';
// Gives each reward that is due. The three writes happen together or not at all, and the last two only when this call's
// own row went in, so two games ending at the same moment can't pay twice.
async function rewardInviter(env, userId) {
  await ensurePlanTables(env);
  const got = await env.DB.prepare(`SELECT ${INVITE_REWARDS.map((w, i) => `EXISTS (SELECT 1 FROM ${w.table} WHERE user_id = ?1) AS w${i}`).join(', ')}`).bind(userId).first();
  const open = INVITE_REWARDS.filter((w, i) => !got['w' + i]);
  if (!open.length) return;
  const { n } = await env.DB.prepare(`SELECT (${FRIENDS_PLAYED_SQL}) AS n`).bind(userId).first();
  for (const w of open) if (n >= w.friends) await giveInviteReward(env, userId, w);
}
async function giveInviteReward(env, userId, w) {
  await ensureNotices(env);
  const t = now(), claim = crypto.randomUUID(), ms = w.days * 86400000;
  const mine = `WHERE EXISTS (SELECT 1 FROM ${w.table} WHERE user_id = ?1 AND claim = ?2)`;
  await env.DB.batch([
    // Admins always have Pro, so there is nothing to give them.
    env.DB.prepare(`INSERT OR IGNORE INTO ${w.table} (user_id, claim, days, created_at) SELECT id, ?2, ?3, ?4 FROM users WHERE id = ?1 AND role != 'admin' AND disabled = 0`).bind(userId, claim, w.days, t),
    // Added after any Pro or trial time they still have, so no day is lost.
    env.DB.prepare(`INSERT INTO pro_plans (user_id, pro_until, updated_at) SELECT ?1, ?3 + ?4, ?5 ${mine}
      ON CONFLICT (user_id) DO UPDATE SET pro_until = MAX(pro_until, ?3) + ?4, updated_at = ?5`).bind(userId, claim, proNow(), ms, t),
    env.DB.prepare(`INSERT INTO notices (user_id, kind, title, body, created_at) SELECT ?1, 'invite', ?3, ?4, ?5 ${mine}`)
      .bind(userId, claim, w.title, `${w.friends} friends you invited are playing on CheckBlitz. Thank you!${proFree(env) ? ' Pro is free for everyone right now, so your days are saved for later.' : ''}`, t),
  ]);
}
// After a player finishes a game: it may be the one that completes their inviter's 5 or 15 friends.
async function invitedFriendPlayed(env, userId) {
  try {
    await ensurePlanTables(env);
    const r = await env.DB.prepare('SELECT referrer_id FROM referrals WHERE user_id = ?').bind(userId).first();
    if (r) await rewardInviter(env, r.referrer_id);
  } catch (e) { /* never block saving a game; opening the invite card checks again */ }
}
async function invitesInfo(env, user) {
  await rewardInviter(env, user.id); // also covers friends who joined before the reward existed
  const [count, r] = await Promise.all([friendsInvited(env, user.id),
    env.DB.prepare(`SELECT (${FRIENDS_PLAYED_SQL}) AS played, ${INVITE_REWARDS.map((w, i) => `(SELECT created_at FROM ${w.table} WHERE user_id = ?1) AS at${i}`).join(', ')}`).bind(user.id).first()]);
  return json({ link: 'https://checkblitz.com/invite/' + encodeURIComponent(user.username), count, played: r.played, rewards: INVITE_REWARDS.map((w, i) => ({ friends: w.friends, days: w.days, at: r['at' + i] })), admin: user.role === 'admin', free: proFree(env) });
}
async function planOf(env, user) {
  if (!user) return { pro: false, pro_until: null };
  if (user.role === 'admin') return { pro: true, pro_until: null };
  await ensurePlanTables(env);
  if (proFree(env)) return { pro: true, pro_until: null, trial: false, trial_until: null, free: true };
  const r = await env.DB.prepare('SELECT p.pro_until, t.ends_at AS trial_end FROM pro_plans p LEFT JOIN pro_trials t ON t.user_id = p.user_id WHERE p.user_id = ?').bind(user.id).first();
  const until = r ? r.pro_until : null, pro = !!(until && until > now());
  // A trial: Pro that comes only from the free week (not extended by a code or a payment).
  const trial = !!(pro && r.trial_end && until <= r.trial_end);
  return { pro, pro_until: until, trial, trial_until: trial ? until : null };
}
// Every new account gets Pro free for its first 7 days, once.
const TRIAL_DAYS = 7;
async function startTrial(env, userId) {
  try {
    await ensurePlanTables(env);
    const t = proNow(), ends = t + TRIAL_DAYS * 86400000;
    const res = await env.DB.prepare('INSERT OR IGNORE INTO pro_trials (user_id, started_at, ends_at) VALUES (?, ?, ?)').bind(userId, t, ends).run();
    if (res.meta.changes) await env.DB.prepare('INSERT INTO pro_plans (user_id, pro_until, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET pro_until = MAX(pro_until, excluded.pro_until), updated_at = excluded.updated_at').bind(userId, ends, t).run();
  } catch (e) { /* the account still works without the trial */ }
}
// Use one item of a daily allowance. `ref` names the thing (a game, a puzzle, a theme) so opening the same one again is free.
// look: only say whether there is room for it, without using any.
// at: when it was used, for something done without internet: it comes off the allowance of that day (at most two weeks back).
async function useQuota(env, user, kind, ref, look, at = now()) {
  const limit = FREE_LIMITS[kind];
  if (!limit) return { ok: true };
  const plan = await planOf(env, user);
  if (plan.pro) return { ok: true, pro: true };
  await ensurePlanTables(env);
  const day = dayKey(Math.max(at, now() - 14 * DAY, Number(user.joined) || 0)); ref = String(ref || '').slice(0, 80) || 'x';
  const had = await env.DB.prepare('SELECT 1 FROM usage WHERE user_id = ? AND day = ? AND kind = ? AND ref = ?').bind(user.id, day, kind, ref).first();
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM usage WHERE user_id = ? AND day = ? AND kind = ?').bind(user.id, day, kind).first();
  if (had) return { ok: true, used: n, limit };
  if (n >= limit) return { ok: false, used: n, limit };
  if (look) return { ok: true, used: n, limit };
  // Counted again in the same step, for uses sent at the same moment.
  const took = await env.DB.prepare('INSERT OR IGNORE INTO usage (user_id, day, kind, ref, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM usage WHERE user_id = ?1 AND day = ?2 AND kind = ?3) < ?6').bind(user.id, day, kind, ref, now(), limit).run();
  if (!took.meta.changes && !(await env.DB.prepare('SELECT 1 FROM usage WHERE user_id = ? AND day = ? AND kind = ? AND ref = ?').bind(user.id, day, kind, ref).first())) return { ok: false, used: limit, limit };
  return { ok: true, used: n + 1, limit };
}
const limitErr = (kind, q) => json({ error: 'Daily limit reached.', limit: true, kind, used: q.used, max: q.limit }, 402);
async function planInfo(env, user) {
  const plan = await planOf(env, user);
  await ensurePlanTables(env);
  const { results } = await env.DB.prepare('SELECT kind, COUNT(*) AS n FROM usage WHERE user_id = ? AND day = ? GROUP BY kind').bind(user.id, dayKey()).all();
  if (plan.free) { // Pro days of their own that wait until Pro isn't free for everyone any more (the free week isn't mentioned)
    const own = await env.DB.prepare('SELECT p.pro_until, t.ends_at FROM pro_plans p LEFT JOIN pro_trials t ON t.user_id = p.user_id WHERE p.user_id = ?').bind(user.id).first();
    const from = own && Math.max(proNow(), own.ends_at || 0);
    plan.saved = own && own.pro_until > from ? Math.ceil((own.pro_until - from) / DAY) : 0;
  }
  const used = Object.fromEntries(Object.keys(FREE_LIMITS).map(k => [k, 0]));
  for (const r of results) used[r.kind] = r.n;
  return json({ ...plan, who: user.id, limits: FREE_LIMITS, repertoireLines: FREE_REPERTOIRE_LINES, used, payments: paymentsOn(env) ? { month: PRO_PLANS.month.amount, year: PRO_PLANS.year.amount } : null });
}
const usedAt = late => endedAt(late) || now(); // when nobody knows, today's allowance
async function quotaApi(request, env, user) {
  const b = await readJson(request);
  if (!FREE_LIMITS[b.kind]) return err('Unknown feature.');
  const q = await useQuota(env, user, b.kind, b.ref, b.look === true, usedAt(b.late));
  return q.ok ? json(q) : limitErr(b.kind, q);
}
// ------------------------------------------------------------ paying for Pro with Razorpay (SWITCHED OFF)
// Nothing here is reachable or visible until ALL of these Worker secrets are set in Cloudflare:
//   PAYMENTS_ENABLED = on, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET.
// Until then the order/verify/webhook endpoints answer 404 and the Pro page shows no Buy button.
// Flow: the Pro page asks for an order (price decided here on the server, never by the page) → Razorpay
// Checkout takes the payment → the page sends the signed result to /verify, and Razorpay also calls the
// webhook, so Pro is added even if the page is closed. Each order adds Pro once, however often it is reported.
// A refund is made in Razorpay's dashboard. Once the money has gone back in full, the webhook takes the Pro days of that payment away.
// The webhook in Razorpay needs these events: payment.captured, order.paid, refund.processed.
const PRO_PLANS = { month: { amount: 9900, days: 30, label: 'CheckBlitz Pro, 1 month' }, year: { amount: 79900, days: 365, label: 'CheckBlitz Pro, 1 year' } };
const paymentsOn = env => env.PAYMENTS_ENABLED === 'on' && !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);
async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function sameText(a, b) { // compare without leaking how much matched
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function createProOrder(request, env, user) {
  if (!paymentsOn(env)) return err('Not found.', 404);
  await ensurePlanTables(env);
  const b = await readJson(request);
  const plan = PRO_PLANS[b.plan];
  if (!plan) return err('Unknown plan.');
  const r = await fetch((env.TEST_RAZORPAY || 'https://api.razorpay.com') + '/v1/orders', { // TEST_RAZORPAY: only set by the automatic tests
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Basic ' + btoa(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET) },
    body: JSON.stringify({ amount: plan.amount, currency: 'INR', receipt: `u${user.id}-${now()}`, notes: { user_id: String(user.id), plan: b.plan },
      // Take the money as soon as the bank says yes. Razorpay sends back a payment that nobody takes.
      payment: { capture: 'automatic', capture_options: { automatic_expiry_period: 7200, manual_expiry_period: 7200, refund_speed: 'normal' } } }),
  });
  const o = await r.json().catch(() => ({}));
  if (!r.ok || !o.id) return err('Payment could not be started. Please try again later.', 502);
  await env.DB.prepare('INSERT INTO pro_orders (order_id, user_id, plan, amount, days, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(o.id, user.id, b.plan, plan.amount, plan.days, 'created', now()).run();
  return json({ order_id: o.id, key_id: env.RAZORPAY_KEY_ID, amount: plan.amount, currency: 'INR', name: 'CheckBlitz', description: plan.label, username: user.username });
}
// Mark an order paid and add its Pro days, after any Pro time the player still has. The writes happen together or not at all, and
// only while the order is open, so the page and the webhook can report the same payment at the same moment.
async function creditOrder(env, orderId, paymentId, amount) {
  const o = await env.DB.prepare('SELECT amount FROM pro_orders WHERE order_id = ?').bind(orderId).first();
  if (!o) return { ok: false, error: 'Unknown order.' };
  if (amount != null && Number(amount) !== o.amount) return { ok: false, error: 'Amount does not match.' };
  // Not for a payment that was refunded: news of the payment can come after news of its refund.
  const open = "FROM pro_orders o WHERE o.order_id = ?1 AND o.status = 'created' AND NOT EXISTS (SELECT 1 FROM pro_payments WHERE payment_id = ?2)";
  const t = now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO pro_plans (user_id, pro_until, updated_at) SELECT o.user_id, ?3 + o.days * 86400000, ?3 ${open}
      ON CONFLICT (user_id) DO UPDATE SET pro_until = MAX(pro_until, ?3) + excluded.pro_until - ?3, updated_at = ?3`).bind(orderId, paymentId, t),
    env.DB.prepare(`UPDATE pro_orders SET status = 'paid', payment_id = ?2, paid_at = ?3 WHERE order_id IN (SELECT o.order_id ${open})`).bind(orderId, paymentId, t),
    env.DB.prepare(`INSERT OR IGNORE INTO pro_payments (payment_id, order_id, until_at) SELECT ?2, o.order_id, p.pro_until
      FROM pro_orders o JOIN pro_plans p ON p.user_id = o.user_id WHERE o.order_id = ?1 AND o.payment_id = ?2 AND o.status = 'paid'`).bind(orderId, paymentId),
  ]);
  return { ok: true };
}
// A payment went back in full: take away the days it gave that are still to come. Other Pro time stays (a code, invited
// friends, another payment). A second payment for the same order gave no days, so its refund takes none.
async function refundPayment(env, orderId, paymentId) {
  const t = now();
  const first = 'EXISTS (SELECT 1 FROM pro_payments WHERE payment_id = ?1 AND refunded_at IS NULL)';
  await env.DB.batch([
    env.DB.prepare(`UPDATE pro_plans SET updated_at = ?2, pro_until = pro_until - (SELECT MIN(o.days * 86400000, MAX(0, p.until_at - ?2))
        FROM pro_orders o JOIN pro_payments p ON p.payment_id = o.payment_id WHERE o.payment_id = ?1)
      WHERE user_id = (SELECT user_id FROM pro_orders WHERE payment_id = ?1) AND ${first}`).bind(paymentId, t),
    env.DB.prepare("UPDATE pro_orders SET status = 'refunded' WHERE payment_id = ?").bind(paymentId),
    env.DB.prepare(`INSERT INTO pro_payments (payment_id, order_id, refunded_at) VALUES (?1, ?2, ?3)
      ON CONFLICT (payment_id) DO UPDATE SET refunded_at = COALESCE(refunded_at, excluded.refunded_at)`).bind(paymentId, orderId, t),
  ]);
}
async function verifyProPayment(request, env, user) {
  if (!paymentsOn(env)) return err('Not found.', 404);
  await ensurePlanTables(env);
  const b = await readJson(request);
  const orderId = String(b.razorpay_order_id || ''), paymentId = String(b.razorpay_payment_id || '');
  const good = await hmacHex(env.RAZORPAY_KEY_SECRET, orderId + '|' + paymentId);
  if (!orderId || !paymentId || !sameText(good, b.razorpay_signature)) return err('Payment could not be verified.', 400);
  const o = await env.DB.prepare('SELECT user_id FROM pro_orders WHERE order_id = ?').bind(orderId).first();
  if (!o || o.user_id !== user.id) return err('Payment could not be verified.', 400);
  const c = await creditOrder(env, orderId, paymentId, null);
  if (!c.ok) return err(c.error, 400);
  const plan = await planOf(env, user);
  return json({ ok: true, pro: plan.pro, pro_until: plan.pro_until });
}
async function proWebhook(request, env) {
  if (!paymentsOn(env)) return err('Not found.', 404);
  await ensurePlanTables(env);
  const raw = await request.text();
  const good = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw);
  if (!sameText(good, request.headers.get('x-razorpay-signature'))) return err('Bad signature.', 400);
  let ev = {}; try { ev = JSON.parse(raw); } catch (e) {}
  const p = ev.payload && ev.payload.payment && ev.payload.payment.entity;
  if ((ev.event === 'payment.captured' || ev.event === 'order.paid') && p && p.order_id) await creditOrder(env, p.order_id, p.id, p.amount);
  // Part of the money back (something agreed with one player) leaves their Pro alone.
  if (ev.event === 'refund.processed' && p && p.order_id && p.amount_refunded >= p.amount) await refundPayment(env, p.order_id, p.id);
  return json({ ok: true });
}
// The Pro page, the Terms, the privacy policy and the refund page say whether people can pay yet: <!--pay:no-->…<!--pay:yes-->…<!--/pay-->
async function payWords(env, res) {
  if (!res.ok) return res;
  return new Response((await res.text()).replace(/<!--pay:no-->([^]*?)<!--pay:yes-->([^]*?)<!--\/pay-->/g, paymentsOn(env) ? '$2' : '$1'), res);
}
// The same for email addresses in the privacy policy: <!--mail:no-->…<!--mail:yes-->…<!--/mail-->
async function mailWords(env, res) {
  if (!res.ok) return res;
  return new Response((await res.text()).replace(/<!--mail:no-->([^]*?)<!--mail:yes-->([^]*?)<!--\/mail-->/g, resetMode(env) === 'on' ? '$2' : '$1'), res);
}
// And for "Help train Spark" in the privacy policy: <!--spark:no-->…<!--spark:yes-->…<!--/spark-->
async function sparkWords(env, res) {
  if (!res.ok) return res;
  return new Response((await res.text()).replace(/<!--spark:no-->([^]*?)<!--spark:yes-->([^]*?)<!--\/spark-->/g, sparkAsks(env) ? '$2' : '$1'), res);
}
// And for the time when Pro is free for everyone: <!--free:no-->…<!--free:yes-->…<!--/free-->
async function freeWords(env, res) {
  if (!res.ok) return res;
  return new Response((await res.text()).replace(/<!--free:no-->([^]*?)<!--free:yes-->([^]*?)<!--\/free-->/g, proFree(env) ? '$2' : '$1'), res);
}
// Who sells Pro, in the Terms: <!--seller:no-->…<!--seller:yes-->…<!--/seller-->. The names and the address are typed in Cloudflare
// (Worker secrets with these four names), never here: this code is public. Until all four are there, the Terms leave that part out.
const SELLER = ['SELLER_NAME', 'SELLER_ADDRESS', 'GRIEVANCE_NAME', 'GRIEVANCE_EMAIL'];
async function sellerWords(env, res) {
  if (!res.ok) return res;
  const known = SELLER.every(k => String(env[k] || '').trim());
  const text = (await res.text()).replace(/<!--seller:no-->([^]*?)<!--seller:yes-->([^]*?)<!--\/seller-->/g, (_, no, yes) => (known ? yes.replace(/{{(\w+)}}/g, (_, k) => htmlEsc(env[k].trim())) : no));
  return new Response(text, res);
}
async function redeemPro(request, env, user) {
  await ensurePlanTables(env);
  const b = await readJson(request);
  const code = String(b.code || '').trim().toUpperCase();
  if (!/^PRO-[A-Z0-9-]{4,24}$/.test(code)) return err('That code doesn’t look right. Pro codes start with PRO-.');
  const c = await env.DB.prepare('SELECT days, used_by FROM pro_codes WHERE code = ?').bind(code).first();
  if (!c) return err('That code doesn’t exist.');
  if (c.used_by) return err(c.used_by === user.id ? 'You already used this code.' : 'That code has already been used.');
  const cur = await env.DB.prepare('SELECT pro_until FROM pro_plans WHERE user_id = ?').bind(user.id).first();
  const from = Math.max(proNow(), cur ? cur.pro_until : 0), until = from + c.days * 86400000;
  const res = await env.DB.prepare('UPDATE pro_codes SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL').bind(user.id, now(), code).run();
  if (!res.meta.changes) return err('That code has already been used.');
  await env.DB.prepare('INSERT INTO pro_plans (user_id, pro_until, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET pro_until = excluded.pro_until, updated_at = excluded.updated_at')
    .bind(user.id, until, now()).run();
  return json({ ok: true, pro: true, pro_until: until, days: c.days, saved: proFree(env) });
}
async function adminProCodes(env) {
  await ensurePlanTables(env);
  const { results } = await env.DB.prepare(`SELECT c.code, c.days, c.note, c.created_at, c.used_at, u.username AS used_by
    FROM pro_codes c LEFT JOIN users u ON u.id = c.used_by ORDER BY c.created_at DESC LIMIT 200`).all();
  return json({ codes: results });
}
// The owner looks up a player's payments, by username or by an ID from Razorpay.
async function adminPayments(request, env) {
  const q = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 60);
  if (!q) return err('Type a username or a payment ID.');
  const ensure = env => Promise.all([ensurePlanTables(env), ensureFeatureTables(env), ensureTraps(env), ensureMates(env), ensureOpeningStudy(env)]);
  return json({ free: proFree(env), ...await findPayments(env, { ensure, playerByName, limits: FREE_LIMITS, lessonOpenFor, trapById, trapOpen, mateById, mateOpen, studyOfPart, studyOpen }, q) });
}
async function adminMakeProCodes(request, env, user) {
  await ensurePlanTables(env);
  const b = await readJson(request);
  const days = Math.max(1, Math.min(3650, parseInt(b.days, 10) || 30)), count = Math.max(1, Math.min(50, parseInt(b.count, 10) || 1));
  const note = String(b.note || '').slice(0, 80) || null;
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', codes = [];
  for (let i = 0; i < count; i++) {
    const r = crypto.getRandomValues(new Uint8Array(8));
    codes.push('PRO-' + [...r].map(x => abc[x % abc.length]).join('').replace(/(.{4})(.{4})/, '$1-$2'));
  }
  await env.DB.batch(codes.map(c => env.DB.prepare('INSERT INTO pro_codes (code, days, note, created_by, created_at) VALUES (?, ?, ?, ?, ?)').bind(c, days, note, user.id, now())));
  return json({ codes, days });
}
// ------------------------------------------------------------ share links and move notes
// Tables are created on first use, so no manual migration is needed.
let extraTablesReady = false;
async function ensureExtraTables(env) {
  if (extraTablesReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS game_shares (token TEXT PRIMARY KEY, game_id INTEGER NOT NULL UNIQUE, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS game_notes (game_id INTEGER NOT NULL, ply INTEGER NOT NULL, text TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (game_id, ply))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS game_names (game_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, updated_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_game_names_user ON game_names(user_id)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_db_games_moves ON db_games(moves)'), // "which games begin like this" without reading them all
    env.DB.prepare('CREATE TABLE IF NOT EXISTS repertoire (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS online_games (id TEXT PRIMARY KEY, variant TEXT NOT NULL, start_fen TEXT NOT NULL, white_id INTEGER, black_id INTEGER,
      creator_id INTEGER NOT NULL, moves TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, result TEXT, termination TEXT, base_ms INTEGER NOT NULL, inc_ms INTEGER NOT NULL,
      white_ms INTEGER NOT NULL, black_ms INTEGER NOT NULL, turn_since INTEGER, draw_offer TEXT, rematch_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, ver INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_online_white ON online_games(white_id, updated_at)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_online_black ON online_games(black_id, updated_at)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS online_guests (id INTEGER PRIMARY KEY AUTOINCREMENT, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS watch_off (user_id INTEGER PRIMARY KEY, t INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS game_watchers (game_id TEXT NOT NULL, user_id INTEGER NOT NULL, seen_at INTEGER NOT NULL, PRIMARY KEY (game_id, user_id))'),
  ]);
  // For people watching a game (see "watching a friend's game"): when each move was made, and which players said no.
  // Every move is written with the first one, so an error here must not pass unnoticed.
  const { results } = await env.DB.prepare("SELECT name FROM pragma_table_info('online_games')").all();
  for (const [name, type] of [['move_log', "TEXT NOT NULL DEFAULT ''"], ['no_watch', 'INTEGER NOT NULL DEFAULT 0']]) {
    if (results.some(c => c.name === name)) continue;
    try { await env.DB.prepare(`ALTER TABLE online_games ADD COLUMN ${name} ${type}`).run(); } catch (e) { if (!/duplicate column/i.test(e && e.message)) throw e; }
  }
  extraTablesReady = true;
}
async function ownGame(env, user, id) {
  const g = await env.DB.prepare('SELECT id, user_id FROM games WHERE id = ?').bind(parseInt(id, 10)).first();
  return g && (g.user_id === user.id || user.role === 'admin') ? g : null;
}
function newToken() {
  const b = new Uint8Array(9); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function shareGame(env, user, id, on) {
  await ensureExtraTables(env);
  const g = await ownGame(env, user, id);
  if (!g) return err('Game not found.', 404);
  if (!on) { await env.DB.prepare(`DELETE FROM game_shares WHERE game_id = ? AND token NOT LIKE '${SHARE_OFF}%'`).bind(g.id).run(); return json({ ok: true, token: null }); }
  const ex = await env.DB.prepare('SELECT token FROM game_shares WHERE game_id = ?').bind(g.id).first();
  if (ex) return shareToken(ex) ? json({ ok: true, token: ex.token }) : err(SHARE_GONE, 403);
  const token = newToken();
  await env.DB.prepare('INSERT INTO game_shares (token, game_id, user_id, created_at) VALUES (?, ?, ?, ?)').bind(token, g.id, g.user_id, now()).run();
  return json({ ok: true, token });
}
// Link previews for shared games: the owner's browser draws a picture of the final position when the link is
// made and uploads it here; chat apps (WhatsApp, Discord…) show it with the title and description below.
async function ensureShareImages(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS share_images (token TEXT PRIMARY KEY, img BLOB NOT NULL, created_at INTEGER NOT NULL)').run();
}
// The page always draws a JPEG of 1200 by 630. Reads the size from the file, so other pictures aren't taken.
function previewSize(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return false;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + (b[i + 2] << 8 | b[i + 3])) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return (b[i + 5] << 8 | b[i + 6]) === 630 && (b[i + 7] << 8 | b[i + 8]) === 1200;
  }
  return false;
}
async function saveShareImage(request, env, user, id) {
  await ensureExtraTables(env);
  const g = await ownGame(env, user, id);
  if (!g) return err('Game not found.', 404);
  const sh = await env.DB.prepare('SELECT token FROM game_shares WHERE game_id = ?').bind(g.id).first();
  if (!shareToken(sh)) return err('This game is not shared.', 400);
  if ((request.headers.get('content-type') || '') !== 'image/jpeg') return err('Expected a JPEG.', 415);
  const buf = await request.arrayBuffer();
  const b = new Uint8Array(buf);
  if (buf.byteLength < 1000 || buf.byteLength > 400000 || !previewSize(b)) return err('Bad image.');
  await ensureShareImages(env);
  await env.DB.prepare('INSERT INTO share_images (token, img, created_at) VALUES (?, ?, ?) ON CONFLICT (token) DO UPDATE SET img = excluded.img, created_at = excluded.created_at')
    .bind(sh.token, buf, now()).run();
  return json({ ok: true });
}
async function shareImage(env, token) {
  await ensureShareImages(env);
  const row = await env.DB.prepare('SELECT i.img FROM share_images i JOIN game_shares s ON s.token = i.token JOIN games g ON g.id = s.game_id JOIN users u ON u.id = g.user_id AND u.disabled = 0 WHERE i.token = ?').bind(token).first();
  if (!row) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(row.img), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' } });
}
const escAttr = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function sharePageWithPreview(res, env, token, origin) {
  if (!res.ok) return res;
  let html = await res.text();
  try {
    await ensureExtraTables(env);
    const g = await env.DB.prepare(
      `SELECT g.id, g.user_id, g.player_color, g.preset, g.result, g.termination, g.opening, g.ply_count, g.extra, u.username, n.name
       FROM game_shares s JOIN games g ON g.id = s.game_id JOIN users u ON u.id = g.user_id AND u.disabled = 0 LEFT JOIN game_names n ON n.game_id = g.id WHERE s.token = ?`).bind(token).first();
    if (g) {
      let extra = {}; try { extra = JSON.parse(g.extra || '{}') || {}; } catch (e) {}
      Object.assign(g, { name: publicWords(g.name), termination: publicEnding(g.termination), opening: publicOpening(g.opening) });
      const opp = extra.opponent ? 'Friend' : (g.preset === 'max' ? 'Stockfish Max' : /^e\d+$/.test(g.preset || '') ? `Stockfish ${g.preset.slice(1)}` : 'Stockfish');
      const white = g.player_color === 'white' ? g.username : opp, black = g.player_color === 'white' ? opp : g.username;
      const res2 = g.result === 'draw' ? 'Draw' : (g.result === 'win') === (g.player_color === 'white') ? 'White won' : 'Black won';
      let brilliant = 0;
      try { await ensureReviewed(env); const rc = await env.DB.prepare('SELECT brilliant FROM review_counts WHERE game_id = ? AND user_id = ?').bind(g.id, g.user_id).first(); brilliant = rc ? rc.brilliant : 0; } catch (e) {}
      const title = `${g.name ? g.name + ' · ' : ''}${white} vs ${black} · ${res2}${g.termination ? ' (' + g.termination.toLowerCase() + ')' : ''}`;
      const desc = [brilliant ? `!! ${brilliant} brilliant move${brilliant === 1 ? '' : 's'} by ${g.username}` : '', g.opening || '', `${Math.ceil((g.ply_count || 0) / 2)} moves`, 'Replay it move by move on CheckBlitz'].filter(Boolean).join(' · ');
      await ensureShareImages(env);
      const hasImg = await env.DB.prepare('SELECT 1 FROM share_images WHERE token = ?').bind(token).first();
      const img = hasImg ? `${origin}/g/${token}.jpg` : `${origin}/icons/icon-512.png`;
      const meta = `<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz">
<meta property="og:title" content="${escAttr(title)}"><meta property="og:description" content="${escAttr(desc)}">
<meta property="og:url" content="${escAttr(origin + '/g/' + token)}"><meta property="og:image" content="${escAttr(img)}">
${hasImg ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ''}
<meta name="twitter:card" content="${hasImg ? 'summary_large_image' : 'summary'}"><meta name="description" content="${escAttr(desc)}">`;
      html = html.replace('<title>CheckBlitz · Shared game</title>', () => `<title>${escAttr(title)} · CheckBlitz</title>`).replace('</head>', () => meta + '\n</head>'); // functions: a "$" in a name stays as it is
    }
  } catch (e) { /* the page still works without the preview */ }
  const r = new Response(html, res);
  r.headers.delete('x-page-version');
  r.headers.set('cache-control', 'no-cache');
  return r;
}
async function notesFor(env, gameId) {
  const { results } = await env.DB.prepare('SELECT ply, text FROM game_notes WHERE game_id = ? ORDER BY ply').bind(gameId).all();
  return results;
}
async function saveNote(request, env, user, id) {
  await ensureExtraTables(env);
  const g = await ownGame(env, user, id);
  if (!g) return err('Game not found.', 404);
  const b = await readJson(request);
  const ply = parseInt(b.ply, 10);
  if (!(ply >= 0 && ply <= 1000)) return err('Bad move number.');
  const text = String(b.text || '').trim().slice(0, 1000);
  if (!text) await env.DB.prepare('DELETE FROM game_notes WHERE game_id = ? AND ply = ?').bind(g.id, ply).run();
  else await env.DB.prepare('INSERT INTO game_notes (game_id, ply, text, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (game_id, ply) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at')
    .bind(g.id, ply, text, now()).run();
  return json({ ok: true, hidden: !!text && !publicWords(text) }); // hidden: left out for people with the link (sharedGame)
}
// A player's own name for one of their saved games; an empty name brings back the normal one. Both players of an online
// game have their own saved copy, so each has their own name for it. It can be seen on a shared link, so it follows the
// rules for text in rooms.
const GAME_NAME_MAX = 50;
async function nameGame(request, env, user, id) {
  await ensureExtraTables(env);
  const g = await env.DB.prepare('SELECT id FROM games WHERE id = ? AND user_id = ?').bind(parseInt(id, 10), user.id).first();
  if (!g) return err('Game not found.', 404);
  const name = cleanLine((await readJson(request)).name, GAME_NAME_MAX);
  if (!name) { await env.DB.prepare('DELETE FROM game_names WHERE game_id = ?').bind(g.id).run(); return json({ ok: true, name: null }); }
  const bad = roomTextProblem(name);
  if (bad) return err(bad);
  await env.DB.prepare('INSERT INTO game_names (game_id, user_id, name, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (game_id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at')
    .bind(g.id, user.id, name, now()).run();
  return json({ ok: true, name });
}
// Opening repertoire (lines and practice progress), one JSON document per player.
// The bot ladder (/ladder): the highest rung beaten. A rung counts only after a clean win against that rung's
// bot, checked here from the saved game (result, strength, and no take-backs, hints, coach or evaluation).
const LADDER_TABLE = 'CREATE TABLE IF NOT EXISTS ladder_progress (user_id INTEGER PRIMARY KEY, beaten INTEGER NOT NULL, updated_at INTEGER NOT NULL)';
async function ladderBeaten(env, userId) {
  await env.DB.prepare(LADDER_TABLE).run();
  const r = await env.DB.prepare('SELECT beaten FROM ladder_progress WHERE user_id = ?').bind(userId).first();
  return r ? r.beaten : -1;
}
async function ladderWin(request, env, user) {
  let b; try { b = await request.json(); } catch (e) { return err('Expected JSON.'); }
  const g = await env.DB.prepare('SELECT * FROM games WHERE id = ? AND user_id = ?').bind(parseInt(b.id, 10) || 0, user.id).first();
  if (!g) return err('Game not found.', 404);
  let ex = {}; try { ex = JSON.parse(g.extra || '{}') || {}; } catch (e) {}
  const rung = Number.isInteger(ex.ladder) ? ex.ladder : -1;
  const beaten = await ladderBeaten(env, user.id);
  if (rung < 0 || rung >= RUNGS.length) return err('Not a ladder game.');
  if (rung > beaten + 1) return err('Beat the bot below first.');
  const R = RUNGS[rung];
  const clean = g.result === 'win' && g.variant === 'standard' && g.preset === 'e' + R.elo && (ex.bot || null) === (R.bot || null) &&
    !ex.takebacks && !ex.hints && !ex.coach && !ex.evalShown && (ex.odds || 'none') === 'none';
  if (!clean) return json({ ok: false, beaten, reason: g.result !== 'win' ? 'not a win' : 'not clean' });
  const nb = Math.max(beaten, rung);
  await env.DB.prepare('INSERT INTO ladder_progress (user_id, beaten, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET beaten = excluded.beaten, updated_at = excluded.updated_at')
    .bind(user.id, nb, now()).run();
  return json({ ok: true, beaten: nb, climbed: nb > beaten });
}
// Someone who played without an account and then made one (src/visitor.js): their ladder, daily puzzles and puzzle rating.
// The browser can't prove any of it, so it only goes to an account made in the last week, and nothing here can be worth
// more than what the account has or could have: the ladder is only seen by its player; at most the 7 days before the
// account was made count for the streak, and never for the league (t = 0); the rating stays within what the level test
// gives, and only when the account has no puzzles and no tested level yet.
async function visitorAdopt(request, env, user) {
  const b = await readJson(request), t = now(), u = await env.DB.prepare('SELECT created_at FROM users WHERE id = ?').bind(user.id).first();
  if ((b.owner && String(b.owner) !== String(user.id)) || t - u.created_at > 7 * DAY) return json({ ok: false });
  const ladder = Number.isInteger(b.ladder) ? Math.min(b.ladder, RUNGS.length - 1) : -1, made = Math.floor(u.created_at / DAY);
  const days = (Array.isArray(b.days) ? b.days : []).filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && dayNum(d) >= made - 7 && dayNum(d) <= made + 1).slice(-9);
  const rating = Number(b.rating), survival = possible(b.survival, SURVIVAL_TOP);
  await Promise.all([env.DB.prepare(LADDER_TABLE).run(), env.DB.prepare(DAILY_TABLE).run(), ensureSurvival(env), puzzleStats(env, user)]);
  const todo = days.map(d => env.DB.prepare('INSERT OR IGNORE INTO daily_puzzle (user_id, day, t) VALUES (?, ?, 0)').bind(user.id, d));
  if (ladder >= 0) todo.push(env.DB.prepare('INSERT INTO ladder_progress (user_id, beaten, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET beaten = MAX(beaten, excluded.beaten)').bind(user.id, ladder, t));
  if (rating > 0) todo.push(env.DB.prepare('UPDATE puzzle_stats SET rating = ?, updated_at = ? WHERE user_id = ? AND played = 0 AND rating = 1200').bind(Math.round(Math.max(400, Math.min(2600, rating))), t, user.id));
  if (survival) todo.push(env.DB.prepare('INSERT INTO puzzle_survival (user_id, best, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET best = MAX(best, excluded.best)').bind(user.id, survival, t));
  if (todo.length) await env.DB.batch(todo);
  return json({ ok: true });
}
// Your coach (built on /coach): one per account, kept as JSON and cleaned by the same code as the page.
// Find my Elo (/find-my-elo): the evidence from a player's latest games against Echo. elo-find.js turns it into a number.
async function findElo(env, user) {
  const { results } = await env.DB.prepare(`SELECT id, result, termination, preset, created_at AS t, extra FROM games WHERE user_id = ? AND extra LIKE '%"find":{%' AND ${COUNTED} ORDER BY id DESC LIMIT ?`).bind(user.id, LAST_GAMES * 2).all();
  const games = [];
  for (const { extra, termination, ...g } of results) {
    let find = null; try { find = JSON.parse(extra).find; } catch (e) {}
    if (findCounts(find, termination) && games.length < LAST_GAMES) games.push({ ...g, find });
  }
  const r = await userRating(env, user.id);
  return json({ games: games.reverse(), rating: r.games ? { rating: r.rating, games: r.games, provisional: r.provisional } : null });
}
// Play your past self (/legends/you): the player's own normal games, cut into times. past-self.js turns each time into a bot.
async function pastSelf(env, user) {
  const own = `FROM games WHERE user_id = ? AND variant = 'standard' AND start_fen LIKE '${STANDARD_START}%' AND ply_count >= ${PAST_MIN_PLIES} AND ${COUNTED}`;
  const field = name => `CASE WHEN json_valid(extra) THEN json_extract(extra, '$.${name}') END`;
  const [{ n }, met] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS n ${own}`).bind(user.id).first(),
    env.DB.prepare(`SELECT ${field('past')} AS who, result, COUNT(*) AS n FROM games WHERE user_id = ? AND extra LIKE '%"past":"%' GROUP BY 1, 2`).bind(user.id).all(),
  ]);
  const ranges = pastRanges(n), games = {};
  const rows = ranges.length ? await env.DB.batch(ranges.map(r => env.DB.prepare(`SELECT moves, player_color AS color, result, preset, extra, created_at AS t ${own} ORDER BY created_at, id LIMIT ? OFFSET ?`).bind(user.id, r.n, r.from))) : [];
  for (const m of met.results) if (PAST[m.who]) (games[m.who] = games[m.who] || { win: 0, draw: 0, loss: 0 })[m.result] = m.n;
  return json({ games: n, met: games, selves: ranges.map(({ who }, i) => {
    const list = rows[i].results;
    return { who, from: list[0].t, to: list[list.length - 1].t, games: list.map(g => {
      let ex = {}; try { ex = JSON.parse(g.extra || '{}') || {}; } catch (e) {}
      const moves = g.moves.split(' ').slice(0, PAST_PLIES).join(' ');
      return { moves, color: g.color, result: g.result, level: ex.past || ex.unproven ? null : botElo(g.preset),
        aided: !!(ex.takebacks || ex.hints || ex.coach || ex.evalShown || ex.bf), find: findCounts(ex.find, '') ? ex.find : undefined };
    }) };
  }) });
}
const COACH_TABLE = 'CREATE TABLE IF NOT EXISTS coaches (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)';
async function getCoach(env, user) {
  await env.DB.prepare(COACH_TABLE).run();
  const r = await env.DB.prepare('SELECT data FROM coaches WHERE user_id = ?').bind(user.id).first();
  let c = null; try { c = r ? cleanCoach(JSON.parse(r.data)) : null; } catch (e) {}
  return json({ coach: c });
}
async function putCoach(request, env, user) {
  const text = await request.text();
  if (text.length > 4000) return err('That coach is too big to save.', 413);
  let c; try { c = cleanCoach(JSON.parse(text).coach); } catch (e) { return err('Expected JSON.'); }
  if (!c) return err('Bad coach.');
  await env.DB.prepare(COACH_TABLE).run();
  await env.DB.prepare('INSERT INTO coaches (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
    .bind(user.id, JSON.stringify(c), now()).run();
  return json({ ok: true, coach: c });
}
async function getRepertoire(env, user) {
  await ensureExtraTables(env);
  const r = await env.DB.prepare('SELECT data, updated_at FROM repertoire WHERE user_id = ?').bind(user.id).first();
  return json({ data: r ? JSON.parse(r.data) : null, updated: r ? r.updated_at : 0 });
}
async function putRepertoire(request, env, user) {
  await ensureExtraTables(env);
  const text = await request.text();
  if (text.length > 300000) return err('Your repertoire is too big to save (300 KB limit).', 413);
  let data, base; try { ({ data, base } = JSON.parse(text)); } catch (e) { return err('Expected JSON.'); }
  if (!data || typeof data !== 'object') return err('Bad repertoire.');
  // Free plan: at most 3 lines per colour. Lines saved before the limit existed are kept (only adding more is blocked).
  const lines = (d, side) => d && Array.isArray(d[side]) ? d[side].length : 0;
  const old = await env.DB.prepare('SELECT data, updated_at FROM repertoire WHERE user_id = ?').bind(user.id).first();
  // base: the version the page changed. If another tab or device has saved since, its lines would be lost: the page loads them first.
  const stale = () => json({ error: 'Your repertoire was changed somewhere else.', stale: true }, 409);
  if (Number.isInteger(base) && base !== (old ? old.updated_at : 0)) return stale();
  let had = null; try { had = old ? JSON.parse(old.data) : null; } catch (e) {}
  const over = side => lines(data, side) > Math.max(FREE_REPERTOIRE_LINES, lines(had, side));
  if ((over('white') || over('black')) && !(await planOf(env, user)).pro)
    return json({ error: `Free accounts can save ${FREE_REPERTOIRE_LINES} lines for each colour. With Pro you can save as many as you like.`, limit: true, kind: 'repertoire' }, 402);
  const updated = Math.max(now(), old ? old.updated_at + 1 : 0);
  const r = await env.DB.prepare('INSERT INTO repertoire (user_id, data, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at WHERE ?4 IS NULL OR updated_at = ?4')
    .bind(user.id, JSON.stringify(data), updated, Number.isInteger(base) ? base : null).run();
  return r.meta.changes ? json({ ok: true, updated }) : stale();
}
// ------------------------------------------------------------ play friends online (invite link, polling)
// Moves are checked here with chessops. Clocks start once both players have made their first move.
const STD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
function chess960StartFen(n) {
  const r = Array(8).fill(null), free = () => r.map((x, i) => x ? null : i).filter(x => x !== null);
  let q = n; const b1 = q % 4; q = Math.floor(q / 4); r[b1 * 2 + 1] = 'b'; const b2 = q % 4; q = Math.floor(q / 4); r[b2 * 2] = 'b';
  const qi = q % 6; q = Math.floor(q / 6); r[free()[qi]] = 'q';
  const KN = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][q], f = free(); r[f[KN[0]]] = 'n'; r[f[KN[1]]] = 'n';
  const g = free(); r[g[0]] = 'r'; r[g[1]] = 'k'; r[g[2]] = 'r';
  const back = r.join('');
  return `${back}/pppppppp/8/8/8/8/PPPPPPPP/${back.toUpperCase()} w KQkq - 0 1`;
}
function replayOnline(g) {
  const pos = Chess.fromSetup(parseFen(g.start_fen).unwrap()).unwrap();
  const seen = new Map(), key = p => makeFen(p.toSetup()).split(' ').slice(0, 4).join(' ');
  seen.set(key(pos), 1);
  const ucis = g.moves ? g.moves.split(' ') : [];
  for (const u of ucis) { const m = normalizeMove(pos, parseUci(u)); pos.play(m); const k = key(pos); seen.set(k, (seen.get(k) || 0) + 1); }
  return { pos, ucis, repeated: Math.max(...seen.values()) };
}
function clocksNow(g, t) {
  const turn = (g.moves ? g.moves.split(' ').length : 0) % 2 === 0 ? 'white' : 'black';
  const w = g.white_ms, b = g.black_ms;
  if (g.status !== 'active' || !g.turn_since || !g.base_ms) return { turn, white: w, black: b };
  const used = t - g.turn_since;
  return { turn, white: turn === 'white' ? w - used : w, black: turn === 'black' ? b - used : b };
}
async function onlineLoad(env, id) { return env.DB.prepare('SELECT * FROM online_games WHERE id = ?').bind(id).first(); }
// draw_offer: who is offering a draw, or OFFER_OVER and the colour once the other player has said no or moved on.
// That player can offer again after their own next move, so offers can't be used to bother someone.
const OFFER_OVER = 'over:';
const offerOf = g => g.draw_offer === 'white' || g.draw_offer === 'black' ? g.draw_offer : null;
// Update with an optimistic version check; returns true if this request won.
async function onlineUpdate(env, g, fields) {
  await ensureExtraTables(env);
  const keys = Object.keys(fields), t = now();
  const sql = `UPDATE online_games SET ${keys.map(k => k + ' = ?').join(', ')}, move_log = move_log || ?, updated_at = ?, ver = ver + 1 WHERE id = ? AND ver = ?`;
  const r = await env.DB.prepare(sql).bind(...keys.map(k => fields[k]), moveLogEntry(fields, t), t, g.id, g.ver).run();
  return r.meta.changes === 1;
}
// Running out of time loses, unless the other player could never give checkmate: then it is a draw.
function timeUp(g, loser) {
  const winner = loser === 'white' ? 'black' : 'white', draw = replayOnline(g).pos.hasInsufficientMaterial(winner);
  return { result: draw ? '1/2-1/2' : winner === 'white' ? '1-0' : '0-1', termination: draw ? 'Time out vs insufficient material' : 'Time' };
}
function onlineTimeout(env, g, loser) {
  const { result, termination } = timeUp(g, loser);
  return onlineFinish(env, g, result, termination, loser === 'white' ? { white_ms: 0 } : { black_ms: 0 });
}
// When a game ends, it is saved to both players' games (unrated) so it appears in Stats and can be reviewed.
async function onlineFinish(env, g, result, termination, extra = {}) {
  const ok = await onlineUpdate(env, g, Object.assign({ status: 'finished', result, termination, draw_offer: null }, extra));
  if (!ok) return false;
  await touchGameRoom(env, g.id);
  const after = await onlineLoad(env, g.id);
  const names = await env.DB.prepare('SELECT id, username FROM users WHERE id IN (?, ?)').bind(after.white_id, after.black_id).all();
  const nm = Object.fromEntries(names.results.map(u => [u.id, u.username]));
  const moves = after.moves ? after.moves.split(' ') : [];
  if (moves.length >= 2) {
    const players = ['white', 'black'].filter(color => !isGuestId(after[color + '_id'])); // a guest has nowhere to save it
    await env.DB.batch(players.map(color => savedOnlineGame(env, after, color, nm)));
    for (const color of players) await invitedFriendPlayed(env, after[color + '_id']);
    if (players.length < 2) await countUse(env, 'guest-friend').catch(() => {});
  }
  return true;
}
// The statement that saves a finished game to one player's games. nm: usernames by id.
function savedOnlineGame(env, g, color, nm) {
  const uid = g[color + '_id'], oid = color === 'white' ? g.black_id : g.white_id, name = id => isGuestId(id) ? GUEST_NAME : nm[id];
  const res = g.result === '1/2-1/2' ? 'draw' : (g.result === '1-0') === (color === 'white') ? 'win' : 'loss';
  const ex = JSON.stringify({ online: g.id, opponent: name(oid) || 'Friend', names: { white: name(g.white_id), black: name(g.black_id) } });
  return env.DB.prepare(`INSERT INTO games (user_id, variant, pos_id, start_fen, moves, player_color, preset, variety, result, termination, time_control, opening, pgn, ply_count, created_at, extra)
    VALUES (?, ?, NULL, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, NULL, ?, ?, ?)`).bind(uid, g.variant, g.start_fen, g.moves, color, res, g.termination,
    g.base_ms ? `${g.base_ms / 60000}+${g.inc_ms / 1000}` : null, g.moves.split(' ').length, now(), ex);
}

// ------------------------------------------------------------ watching a friend's game
// Friends of either player can watch a game, and so can the people in the room or tournament it belongs to. Never someone
// who blocked, or was blocked by, one of the players, and nobody if either player said no: for one game (online_games.no_watch,
// 1 white, 2 black) or for all of them (watch_off). Someone who can't watch isn't told which of these it is.
// Watchers see the game WATCH_DELAY late, also how it ends, so they are little help to a player. They get no chat, draw offers or
// engine, and they never write to the game's row, so they can't change it or make a player's move wait.
const WATCH_DELAY = 15000;
const WATCH_SEEN = 45000; // a watcher not heard from for this long has gone
const WATCH_LIVE = 30 * 60000; // a game without a move for this long isn't offered in the friends list
// move_log: "<time>.<that player's clock after the move> " for each move, and "<time>.e " for the end; numbers in base 36.
function moveLogEntry(fields, t) {
  const mover = fields.moves !== undefined && (fields.moves.split(' ').length % 2 ? 'white_ms' : 'black_ms');
  return (mover ? `${t.toString(36)}.${Math.max(0, Math.round(fields[mover] || 0)).toString(36)} ` : '')
    + (fields.status === 'finished' || fields.status === 'aborted' ? `${t.toString(36)}.e ` : '');
}
// The game as it was at time t. The log may miss the first moves of a game that began before there was one.
function gameAt(g, t) {
  const log = g.move_log.split(' ').filter(Boolean).map(x => x.split('.')).map(([at, v]) => ({ t: parseInt(at, 36), end: v === 'e', ms: parseInt(v, 36) }));
  const over = g.status !== 'active' && !log.some(e => e.end && e.t > t);
  if (over) return { ...g, draw_offer: null };
  const moves = g.moves ? g.moves.split(' ') : [], entries = log.filter(e => !e.end), first = moves.length - entries.length;
  const hidden = entries.filter(e => e.t > t).length, seen = moves.length - hidden, last = entries[seen - 1 - first];
  const clock = odd => { for (let i = seen - 1; i >= Math.max(0, first); i--) if (i % 2 === odd) return entries[i - first].ms; return hidden || g.status !== 'active' ? g.base_ms : odd ? g.black_ms : g.white_ms; };
  return { ...g, moves: moves.slice(0, seen).join(' '), status: 'active', result: null, termination: null, draw_offer: null, rematch_id: null,
    white_ms: clock(0), black_ms: clock(1), turn_since: seen < 2 ? null : last ? last.t : hidden || g.turn_since > t ? null : g.turn_since };
}
// Whether this player may watch, and why.
async function watchAccess(env, g, user) {
  await ensureSocialTables(env); await ensureRoomTables(env); await ensureTourTables(env);
  const friend = p => `EXISTS (SELECT 1 FROM friends WHERE a_id = MIN(?1, ${p}) AND b_id = MAX(?1, ${p}))`;
  const r = await env.DB.prepare(`SELECT ${friend('?2')} AS white, ${friend('?3')} AS black,
    EXISTS (SELECT 1 FROM room_games x JOIN room_members m ON m.room_id = x.room_id AND m.user_id = ?1 AND m.removed = 0 WHERE x.game_id = ?4) AS room,
    EXISTS (SELECT 1 FROM tournament_games x JOIN tournaments t ON t.id = x.t_id LEFT JOIN team_battles b ON b.t_id = t.id WHERE x.game_id = ?4 AND (
      EXISTS (SELECT 1 FROM tournament_players p WHERE p.t_id = t.id AND p.user_id = ?1)
      OR EXISTS (SELECT 1 FROM room_members m WHERE m.room_id IN (t.room_id, b.room_b) AND m.user_id = ?1 AND m.removed = 0))) AS tour,
    EXISTS (SELECT 1 FROM watch_off WHERE user_id IN (?2, ?3)) AS off,
    EXISTS (SELECT 1 FROM blocks WHERE (user_id = ?1 AND blocked_id IN (?2, ?3)) OR (blocked_id = ?1 AND user_id IN (?2, ?3))) AS apart,
    (SELECT seen_at FROM game_watchers WHERE game_id = ?4 AND user_id = ?1) AS seen`).bind(user.id, g.white_id || 0, g.black_id || 0, g.id).first();
  return !g.no_watch && !r.off && !r.apart && (r.white || r.black || r.room || r.tour) ? r : null;
}
async function watchGame(env, g0, user, ver) {
  const w = await watchAccess(env, g0, user);
  if (!w && g0.status === 'aborted' && g0.termination === 'Cancelled') return json({ error: 'This game was cancelled.', gone: true }, 403);
  if (!w) return json({ error: 'You can’t open this game', gone: true, why: `${g0.status === 'active' ? 'Two people are already playing it' : 'It is over'}. Only friends of the players can watch, and a player can turn that off.` }, 403);
  const t = now(), then = t - WATCH_DELAY; let g = gameAt(g0, then); const c = clocksNow(g, then);
  // Somebody's time is up, and neither player has the page open: the watchers see how it ended. It is saved when a player looks (onlineView).
  if (g.status === 'active' && g.base_ms && g.turn_since && c[c.turn] <= 0) g = { ...g, status: 'finished', ...timeUp(g, c.turn) };
  const over = g.status !== 'active';
  if (!over && !(w.seen > t - WATCH_SEEN / 2)) {
    await env.DB.prepare('INSERT INTO game_watchers (game_id, user_id, seen_at) VALUES (?, ?, ?) ON CONFLICT (game_id, user_id) DO UPDATE SET seen_at = excluded.seen_at').bind(g.id, user.id, t).run();
    if (!w.seen && user.role !== 'admin') await countUse(env, 'watch').catch(() => {});
  }
  const moves = g.moves ? g.moves.split(' ') : [], running = !!(!over && g.turn_since && g.base_ms);
  const seenVer = moves.length * 4 + (over ? 2 : 0) + (g.rematch_id ? 1 : 0); // not the game's own, which would give away what is still to come
  if (ver === seenVer && !running) return json({ same: true });
  const { results } = await env.DB.prepare('SELECT id, username FROM users WHERE id IN (?, ?)').bind(g.white_id || 0, g.black_id || 0).all();
  const name = id => !id ? null : isGuestId(id) ? GUEST_NAME : (results.find(u => u.id === id) || {}).username || null;
  const room = w.room ? await gameRoom(env, g.id) : null;
  return json({ id: g.id, watching: { delay: WATCH_DELAY / 1000, side: w.black && !w.white ? 'black' : 'white' }, challenge: null, variant: g.variant, startFen: g.start_fen, moves,
    status: g.status, result: g.result, termination: g.termination, white: name(g.white_id), black: name(g.black_id), you: null, creator: false,
    guest: false, guests: { white: isGuestId(g.white_id), black: isGuestId(g.black_id) }, base: g.base_ms, inc: g.inc_ms,
    clock: { white: Math.max(0, c.white), black: Math.max(0, c.black), running }, drawOffer: null, rematch: g.rematch_id, ver: seenVer, now: t,
    tournament: w.tour ? await gameTournament(env, g.id) : null, room: room ? { id: room.id, name: room.name, club: !!room.club } : null, chat: [], chatN: 0 });
}
// For the players: whether their game can be watched, how many people are watching, and whether they turned it off for this game.
async function watchInfo(env, g, you) {
  const r = await env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM watch_off WHERE user_id IN (?1, ?2)) AS off,
    (SELECT COUNT(*) FROM game_watchers WHERE game_id = ?3 AND seen_at > ?4) AS n`).bind(g.white_id || 0, g.black_id || 0, g.id, now() - WATCH_SEEN).first();
  const open = !g.no_watch && !r.off;
  return { open, n: open ? r.n : 0, mine: !!(g.no_watch & (you === 'white' ? 1 : 2)) };
}
// A player turns watching off, or on again, for this game. The game's `ver` stays the same, so a move made at that moment still counts.
async function watchSet(env, g, you, on) {
  const bit = you === 'white' ? 1 : 2;
  await env.DB.prepare(`UPDATE online_games SET no_watch = ${on ? 'no_watch & ~?1' : 'no_watch | ?1'} WHERE id = ?2`).bind(bit, g.id).run();
  return json({ watch: await watchInfo(env, await onlineLoad(env, g.id), you) });
}
// The choice for all of a player's games, on the Settings page.
async function watchSetting(request, env, user) {
  await ensureExtraTables(env);
  if (request.method === 'POST') {
    const { on } = await readJson(request);
    if (typeof on !== 'boolean') return err('Bad choice.');
    await env.DB.prepare(on ? 'DELETE FROM watch_off WHERE user_id = ?1' : 'INSERT OR IGNORE INTO watch_off (user_id, t) VALUES (?1, ?2)').bind(...(on ? [user.id] : [user.id, now()])).run();
  }
  return json({ on: !(await env.DB.prepare('SELECT 1 FROM watch_off WHERE user_id = ?').bind(user.id).first()) });
}
// Friends who are playing somebody else now, in a game this player may watch.
async function liveFriends(env, userId) {
  await ensureSocialTables(env); await ensureExtraTables(env);
  const t = now();
  const { results } = await env.DB.prepare(`SELECT o.id, u.username AS name, o.status, o.moves, o.base_ms, o.white_ms, o.black_ms, o.turn_since FROM friends f
    JOIN users u ON u.id = CASE WHEN f.a_id = ?1 THEN f.b_id ELSE f.a_id END AND u.disabled = 0
    JOIN online_games o ON (o.white_id = u.id OR o.black_id = u.id) AND o.status = 'active' AND o.updated_at > ?2
    WHERE (f.a_id = ?1 OR f.b_id = ?1) AND o.white_id != ?1 AND o.black_id != ?1 AND instr(o.moves, ' ') > 0 AND o.no_watch = 0
      AND NOT EXISTS (SELECT 1 FROM watch_off w WHERE w.user_id IN (o.white_id, o.black_id))
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ?1 AND b.blocked_id IN (o.white_id, o.black_id)) OR (b.blocked_id = ?1 AND b.user_id IN (o.white_id, o.black_id)))
    ORDER BY o.updated_at DESC LIMIT 100`).bind(userId, t - WATCH_LIVE).all();
  return results.filter(g => { const c = clocksNow(g, t); return !g.base_ms || !g.turn_since || c[c.turn] > 0; }).map(g => ({ id: g.id, name: g.name }));
}
// Runs with the timed jobs.
async function watchCleanup(env) {
  await ensureExtraTables(env);
  await env.DB.prepare('DELETE FROM game_watchers WHERE seen_at < ?').bind(now() - DAY).run();
}

// ------------------------------------------------------------ playing a friend without an account
// Whoever opens a player's invite link can play without an account. The seat is kept by a cookie, so refreshing or
// losing the connection doesn't lose the game. In online_games a guest's id is negative (-online_guests.id), so it can
// never be mistaken for an account. Guests have no name to choose: they are "Guest" to everyone, so nothing rude can
// be shown, and they only have the ready-made chat messages. They can't start new games, only join and rematch.
const FRIEND_COOKIE = 'cb_friend', FRIEND_DAYS = 30, GUEST_NAME = 'Guest';
const isGuestId = id => id < 0;
async function friendGuest(request, env) {
  const token = getCookie(request, FRIEND_COOKIE);
  if (!token) return null;
  const r = await env.DB.prepare('SELECT id FROM online_guests WHERE token_hash = ? AND created_at > ?').bind(await sha256(token), now() - FRIEND_DAYS * DAY).first();
  return r ? { id: -r.id, username: GUEST_NAME, guest: true } : null;
}
const friendCookie = token => `${FRIEND_COOKIE}=${token}; Path=/; Max-Age=${FRIEND_DAYS * 86400}; HttpOnly; SameSite=Lax; Secure`;
async function newFriendGuest(env) {
  await ensureExtraTables(env);
  const token = b64(randomBytes(32)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
  const r = await env.DB.prepare('INSERT INTO online_guests (token_hash, created_at) VALUES (?, ?)').bind(await sha256(token), now()).run();
  return { guest: { id: -r.meta.last_row_id, username: GUEST_NAME, guest: true }, cookie: friendCookie(token) };
}
// Only games made with an invite link are open to guests, not those of a room, a tournament or the friends list.
async function isLinkGame(env, id) {
  await ensureRoomTables(env); await ensureTourTables(env); await ensureSocialTables(env);
  return !(await env.DB.prepare(`SELECT 1 WHERE EXISTS (SELECT 1 FROM room_games WHERE game_id = ?1) OR EXISTS (SELECT 1 FROM tournament_games WHERE game_id = ?1)
    OR EXISTS (SELECT 1 FROM friend_challenges WHERE game_id = ?1)`).bind(id).first());
}
async function guestOnline(request, env, id, action) {
  await ensureExtraTables(env);
  const g = await onlineLoad(env, id);
  const gone = (error, status = 409) => json({ error, gone: true }, status);
  if (!g) return action === 'view' ? gone('This link doesn’t work.') : err('Game not found.', 404);
  let guest = await friendGuest(request, env);
  if (guest && (g.white_id === guest.id || g.black_id === guest.id)) return action === 'saved' ? err('Not logged in.', 401) : onlineAction(request, env, guest, id, action);
  if (!(await isLinkGame(env, id)) || !['view', 'join'].includes(action)) return err('Not logged in.', 401);
  if (g.status === 'aborted') return gone('This game was cancelled.');
  if (g.status === 'finished') return gone('This game is over.');
  if (g.status !== 'waiting') return gone('Two people are already playing this game.');
  if (action === 'view') return onlineAction(request, env, { id: 0, username: GUEST_NAME, guest: true }, id, action);
  let cookie = null;
  if (!guest) ({ guest, cookie } = await newFriendGuest(env));
  else { // the 30 days run from the latest game, not from the first
    await env.DB.prepare('UPDATE online_guests SET created_at = ? WHERE id = ?').bind(now(), -guest.id).run();
    cookie = friendCookie(getCookie(request, FRIEND_COOKIE));
  }
  const res = await onlineAction(request, env, guest, id, action);
  if (cookie && res.ok) res.headers.append('set-cookie', cookie);
  return res;
}
// Only while the game has hardly begun: after a few moves the guest is a real friend who was lent this browser.
const OWN_LINK = "status = 'active' AND LENGTH(moves) < 25 AND ((white_id = ?1 AND black_id = ?2) OR (black_id = ?1 AND white_id = ?2))";
// Someone who played as a guest and then signs up or logs in keeps those games, also one still being played.
async function adoptFriendGames(env, request, userId) {
  try {
    if (!getCookie(request, FRIEND_COOKIE)) return;
    await ensureExtraTables(env); await ensureChat(env);
    const guest = await friendGuest(request, env);
    if (!guest) return;
    // They opened their own invite link before logging in, so they were on both sides: the link waits for a friend again.
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM online_chat WHERE game_id IN (SELECT id FROM online_games WHERE ${OWN_LINK})`).bind(guest.id, userId),
      env.DB.prepare(`UPDATE online_games SET status = 'waiting', white_id = NULLIF(white_id, ?1), black_id = NULLIF(black_id, ?1), creator_id = ?2, moves = '', move_log = '',
        white_ms = base_ms, black_ms = base_ms, turn_since = NULL, draw_offer = NULL, updated_at = ?3, ver = ver + 1 WHERE ${OWN_LINK}`).bind(guest.id, userId, now()),
    ]);
    // Not games against this same account: nobody plays themselves.
    const { results } = await env.DB.prepare('SELECT id, white_id FROM online_games WHERE (white_id = ?1 AND black_id != ?2) OR (black_id = ?1 AND white_id != ?2)').bind(guest.id, userId).all();
    for (const { id, white_id } of results) {
      const color = white_id === guest.id ? 'white' : 'black';
      await env.DB.batch([
        env.DB.prepare(`UPDATE online_games SET ${color}_id = ?1, creator_id = CASE WHEN creator_id = ?2 THEN ?1 ELSE creator_id END, ver = ver + 1 WHERE id = ?3`).bind(userId, guest.id, id),
        env.DB.prepare('UPDATE online_chat SET user_id = ? WHERE game_id = ? AND user_id = ?').bind(userId, id, guest.id),
      ]);
      const g = await onlineLoad(env, id);
      if (g.status !== 'finished' || g.moves.split(' ').length < 2) continue;
      const names = await env.DB.prepare('SELECT id, username FROM users WHERE id IN (?, ?)').bind(g.white_id, g.black_id).all();
      await savedOnlineGame(env, g, color, Object.fromEntries(names.results.map(u => [u.id, u.username]))).run();
    }
    await adoptDuels(env, guest.id, userId);
    // Its cookie is worth nothing now, unless that friend still has a game against this player: they go on with it once this browser is logged out again.
    await env.DB.prepare("DELETE FROM online_guests WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM online_games WHERE status = 'active' AND (white_id = ?2 OR black_id = ?2))").bind(-guest.id, guest.id).run();
    if (results.length) await invitedFriendPlayed(env, userId);
  } catch (e) { await logError(env, 'server', 'guest games', e && e.message, e && e.stack); /* never block a sign-up or log-in */ }
}
// Runs with the timed jobs. A guest can walk away for good, so a game where a guest is playing and no clock is running
// is called off after 3 days without a move.
async function guestCleanup(env) {
  await ensureExtraTables(env);
  await env.DB.batch([
    env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Nobody moved for 3 days', updated_at = ?1, ver = ver + 1
      WHERE status = 'active' AND (white_id < 0 OR black_id < 0) AND (base_ms = 0 OR turn_since IS NULL) AND updated_at < ?2`).bind(now(), now() - 3 * DAY),
    env.DB.prepare('DELETE FROM online_guests WHERE created_at < ?').bind(now() - FRIEND_DAYS * DAY),
  ]);
}
// The preview WhatsApp and others show for an invite link: who is asking, and that no account is needed.
async function invitePage(res, env, id, origin) {
  if (!res.ok) return res;
  const g = await env.DB.prepare(`SELECT o.base_ms, o.inc_ms, o.variant, u.username FROM online_games o JOIN users u ON u.id = o.creator_id AND u.disabled = 0 WHERE o.id = ? AND o.status = 'waiting'`).bind(id).first();
  if (!g) return res;
  const title = `${g.username} wants to play chess with you`;
  const desc = [g.variant === 'chess960' ? 'Chess960' : '', g.base_ms ? `${g.base_ms / 60000} minutes each${g.inc_ms ? `, plus ${g.inc_ms / 1000} seconds a move` : ''}` : 'No clock', 'Tap to play. You don’t need an account.'].filter(Boolean).join(' · ');
  const meta = `<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${escAttr(title)}"><meta property="og:description" content="${escAttr(desc)}">
<meta property="og:url" content="${escAttr(origin + '/play/' + id)}"><meta property="og:image" content="${escAttr(origin)}/landing/og.jpg"><meta name="twitter:card" content="summary_large_image"><meta name="description" content="${escAttr(desc)}">`;
  const r = new Response((await res.text()).replace('</head>', () => meta + '\n</head>'), res);
  r.headers.delete('x-page-version');
  r.headers.set('cache-control', 'no-cache');
  return r;
}
async function gameTournament(env, gameId) {
  try {
    await ensureTourTables(env);
    const r = await env.DB.prepare('SELECT t.id, t.name, b.t_id AS battle, a.t_id AS arena FROM tournament_games tg JOIN tournaments t ON t.id = tg.t_id LEFT JOIN team_battles b ON b.t_id = t.id LEFT JOIN arenas a ON a.t_id = t.id WHERE tg.game_id = ?').bind(gameId).first();
    return r ? { id: r.id, name: r.name, battle: !!r.battle, arena: !!r.arena } : null;
  } catch (e) { return null; }
}
async function onlineView(env, g, user) {
  const t = now();
  // Flag fall is detected whenever someone looks at the game.
  if (g.status === 'active' && g.base_ms && g.turn_since) {
    const c = clocksNow(g, t);
    if (c[c.turn] <= 0) {
      await onlineTimeout(env, g, c.turn);
      g = await onlineLoad(env, g.id);
    }
  }
  const ids = [g.white_id, g.black_id].filter(Boolean);
  const names = ids.length ? await env.DB.prepare(`SELECT id, username FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all() : { results: [] };
  const nm = Object.fromEntries(names.results.map(u => [u.id, u.username]));
  for (const id of ids) if (isGuestId(id)) nm[id] = GUEST_NAME;
  const c = clocksNow(g, t);
  const you = user.id === g.white_id ? 'white' : user.id === g.black_id ? 'black' : null;
  let room = await gameRoom(env, g.id);
  if (room) room = await inRoom(env, room.id, user.id) ? { id: room.id, name: room.name, club: !!room.club } : { id: null, club: !!room.club };
  // A challenge sent from the friends list: who it is for (to the person who sent it), and whether this player can accept it.
  const ch = g.status === 'waiting' ? await challengeOf(env, g.id) : null;
  const challenge = ch ? { to: ch.from_id === user.id ? ch.to_name : null, forYou: ch.to_id === user.id && !!ch.friends && ch.t > t - DAY } : null;
  return { id: g.id, challenge, variant: g.variant, startFen: g.start_fen, moves: g.moves ? g.moves.split(' ') : [], status: g.status, result: g.result, termination: g.termination,
    white: g.white_id ? nm[g.white_id] : null, black: g.black_id ? nm[g.black_id] : null, you, creator: g.creator_id === user.id,
    guest: !!user.guest, guests: { white: isGuestId(g.white_id), black: isGuestId(g.black_id) },
    base: g.base_ms, inc: g.inc_ms, clock: { white: Math.max(0, c.white), black: Math.max(0, c.black), running: !!(g.status === 'active' && g.turn_since && g.base_ms) },
    drawOffer: you ? offerOf(g) : null, drawWait: !!you && g.draw_offer === OFFER_OVER + you, rematch: g.rematch_id, ver: g.ver, now: t, tournament: await gameTournament(env, g.id), room, chat: you ? await chatOf(env, g, user) : [], chatN: you ? g.chat_n || 0 : 0 };
}
// A new game waiting for a second player: its id and the statement that adds it.
function newOnlineGame(env, user, b) {
  const base = Math.round(Math.max(0, Math.min(180, Number(b.minutes) || 0)) * 60000), inc = Math.round(Math.max(0, Math.min(60, Number(b.increment) || 0)) * 1000);
  const variant = b.variant === 'chess960' ? 'chess960' : 'standard';
  let color = b.color === 'black' ? 'black' : b.color === 'white' ? 'white' : (Math.random() < 0.5 ? 'white' : 'black');
  const fen = variant === 'chess960' ? chess960StartFen(Number.isInteger(b.pos) && b.pos >= 0 && b.pos < 960 ? b.pos : Math.floor(Math.random() * 960)) : STD_FEN;
  const id = newToken().slice(0, 10);
  return { id, insert: env.DB.prepare(`INSERT INTO online_games (id, variant, start_fen, white_id, black_id, creator_id, status, base_ms, inc_ms, white_ms, black_ms, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?, ?, ?)`).bind(id, variant, fen, color === 'white' ? user.id : null, color === 'black' ? user.id : null, user.id, base, inc, base, base, now(), now()) };
}
const ONLINE_A_DAY = 200;
async function onlineCreate(request, env, user) {
  await ensureExtraTables(env);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM online_games WHERE (white_id = ?1 OR black_id = ?1) AND updated_at > ?2 AND creator_id = ?1 AND created_at > ?2').bind(user.id, now() - DAY).first();
  if (n.n >= ONLINE_A_DAY) return err('You’ve made a lot of games today. Please try again tomorrow.', 429);
  const g = newOnlineGame(env, user, await readJson(request));
  await g.insert.run();
  return json({ id: g.id });
}
// Games being played come first. A link nobody has used for a week still works, but is left off the list.
async function onlineList(env, user) {
  await ensureExtraTables(env);
  const { results } = await env.DB.prepare(`SELECT o.id, o.status, o.variant, o.base_ms, o.inc_ms, o.white_id, o.black_id, o.updated_at, w.username AS white, b.username AS black
    FROM online_games o LEFT JOIN users w ON w.id = o.white_id LEFT JOIN users b ON b.id = o.black_id
    WHERE (o.white_id = ? OR o.black_id = ? OR o.creator_id = ?) AND (o.status = 'active' OR (o.status = 'waiting' AND o.created_at > ?)) ORDER BY o.status = 'active' DESC, o.updated_at DESC LIMIT 20`).bind(user.id, user.id, user.id, now() - 7 * DAY).all();
  return json({ games: results.map(g => ({ id: g.id, status: g.status, variant: g.variant, base: g.base_ms, inc: g.inc_ms, white: g.white || (g.white_id < 0 ? 'Guest' : null), black: g.black || (g.black_id < 0 ? 'Guest' : null), you: g.white_id === user.id ? 'white' : 'black' })) });
}
// ------------------------------------------------------------ quick chat in friend games
// Only ready-made messages (no typing), so nothing rude can be sent. They are listed in reactions.js.
let chatReady = false;
async function ensureChat(env) {
  if (chatReady) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS online_chat (id INTEGER PRIMARY KEY AUTOINCREMENT, game_id TEXT NOT NULL, user_id INTEGER NOT NULL, msg INTEGER NOT NULL, t INTEGER NOT NULL)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_chat_game ON online_chat(game_id)').run();
  try { await env.DB.prepare('ALTER TABLE online_games ADD COLUMN chat_n INTEGER NOT NULL DEFAULT 0').run(); } catch (e) { /* already there */ }
  chatReady = true;
}
async function onlineChat(env, g, user, you, b) {
  await ensureChat(env);
  const m = parseInt(b.m, 10);
  if (!(m >= 0 && m < REACTIONS)) return err('Unknown message.');
  if (g.status === 'waiting') return err('The game hasn’t started yet.', 409);
  const t = now();
  const sent = await env.DB.prepare('SELECT COUNT(*) AS n, MAX(t) AS last, TOTAL(t > ?) AS lately FROM online_chat WHERE game_id = ? AND user_id = ?').bind(t - BURST_TIME, g.id, user.id).first();
  if (sent.n >= IN_A_GAME) return err('That’s enough messages for one game.', 429);
  if (sent.lately >= BURST) return err('That’s a lot of messages. Wait a little before the next one.', 429);
  if (sent.last && t - sent.last < PAUSE) return err('Slow down a little!', 429);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO online_chat (game_id, user_id, msg, t) VALUES (?, ?, ?, ?)').bind(g.id, user.id, m, t),
    env.DB.prepare('UPDATE online_games SET chat_n = chat_n + 1 WHERE id = ?').bind(g.id),
  ]);
  return json(await onlineView(env, await onlineLoad(env, g.id), user));
}
async function chatOf(env, g, viewer) {
  if (!g.chat_n) return [];
  // Messages from someone the viewer has blocked are left out; the sender isn't told.
  const other = viewer.id === g.white_id ? g.black_id : viewer.id === g.black_id ? g.white_id : null;
  const muted = other && await hasBlocked(env, viewer.id, other) ? other : null;
  const { results } = await env.DB.prepare('SELECT user_id, msg, t FROM online_chat WHERE game_id = ? ORDER BY id DESC LIMIT 30').bind(g.id).all();
  return results.reverse().filter(r => r.user_id !== muted).map(r => ({ who: r.user_id === g.white_id ? 'white' : 'black', m: r.msg, t: r.t }));
}
// Plays a move for `you`. If something else about the game changes at the same moment, such as a draw offer, the move is tried again.
async function onlineMove(env, g, user, you, b, tries = 0) {
  const again = async () => {
    const g2 = await onlineLoad(env, g.id);
    return tries < 3 && g2 && g2.status === 'active' && g2.moves === g.moves ? onlineMove(env, g2, user, you, b, tries + 1) : err('Please try again.', 409);
  };
  const { pos, ucis, repeated } = replayOnline(g);
  if (pos.turn !== you) return err("It's not your move.", 409);
  const m = parseUci(String(b.uci || ''));
  const n = m && m.from !== undefined ? normalizeMove(pos, m) : null;
  if (!n || !pos.isLegal(n)) return err('Illegal move.', 400);
  const t = now(), fields = {};
  let mine = you === 'white' ? g.white_ms : g.black_ms;
  if (g.base_ms && g.turn_since) {
    mine -= t - g.turn_since;
    if (mine <= 0) { await onlineTimeout(env, g, you); return json(await onlineView(env, await onlineLoad(env, g.id), user)); }
  }
  if (g.base_ms) mine += g.inc_ms; // also for White's first move, before the clocks run: Black gets it for theirs
  fields[you === 'white' ? 'white_ms' : 'black_ms'] = mine;
  pos.play(n);
  const all = ucis.concat([makeUci(n)]);
  fields.moves = all.join(' ');
  fields.turn_since = all.length >= 2 ? t : null;
  if (offerOf(g) && g.draw_offer !== you) fields.draw_offer = OFFER_OVER + g.draw_offer;
  else if (g.draw_offer === OFFER_OVER + you) fields.draw_offer = null;
  const out = pos.outcome();
  let rep = 0;
  if (!out) { const r2 = replayOnline(Object.assign({}, g, { moves: fields.moves })); rep = r2.repeated; }
  if (out) {
    // The move and the end are saved together, so nothing can come between them.
    if (!(await onlineFinish(env, g, out.winner ? (out.winner === 'white' ? '1-0' : '0-1') : '1/2-1/2', out.winner ? 'Checkmate' : pos.isStalemate() ? 'Stalemate' : 'Insufficient material', { ...fields, draw_offer: null }))) return again();
  } else if (rep >= 3 || pos.halfmoves >= 100) {
    if (!(await onlineFinish(env, g, '1/2-1/2', rep >= 3 ? 'Threefold repetition' : 'Fifty-move rule', { ...fields, draw_offer: null }))) return again();
  } else if (!(await onlineUpdate(env, g, fields))) return again();
  return json(await onlineView(env, await onlineLoad(env, g.id), user));
}
async function onlineAction(request, env, user, id, action) {
  await ensureExtraTables(env);
  let g = await onlineLoad(env, id);
  if (!g) return err('Game not found.', 404);
  // The open link of somebody who has been banned works no longer.
  if (g.status === 'waiting' && g.creator_id !== user.id && ['view', 'join'].includes(action) && await env.DB.prepare('SELECT 1 FROM users WHERE id = ? AND disabled = 1').bind(g.creator_id).first()) return json({ error: 'This link doesn’t work any more.', gone: true }, 409);
  if (action === 'view') {
    const sp = new URL(request.url).searchParams, v = parseInt(sp.get('ver') || '-1', 10), cn = parseInt(sp.get('chat') || '0', 10);
    const mine = user.id === g.white_id ? 'white' : user.id === g.black_id ? 'black' : null;
    if (!mine && g.status !== 'waiting') return watchGame(env, g, user, v);
    if (arenaNoShow(g, now()) && await cancelNoShow(env, id)) g = await onlineLoad(env, id);
    if (mine && sp.get('s')) await gameSeen(env, user, id); // the page is being looked at
    const watch = mine && g.status === 'active' && sp.get('w') ? { watch: await watchInfo(env, g, mine) } : {}; // the page asks now and then
    if (v === g.ver && cn === (g.chat_n || 0) && !(g.status === 'active' && g.base_ms && g.turn_since)) return json({ same: true, ...watch });
    return json({ ...(await onlineView(env, g, user)), ...watch });
  }
  if (action === 'saved') { // this player's own saved copy of a finished game, to open its review
    const r = await env.DB.prepare("SELECT id FROM games WHERE user_id = ? AND CASE WHEN json_valid(extra) THEN json_extract(extra, '$.online') END = ? LIMIT 1").bind(user.id, g.id).first();
    return r ? json({ id: r.id }) : err('This game was not saved.', 404);
  }
  const b = request.method === 'POST' ? await readJson(request) : {};
  const you = user.id === g.white_id ? 'white' : user.id === g.black_id ? 'black' : null;
  if (action === 'join') {
    if (g.status !== 'waiting') return you ? json(await onlineView(env, g, user)) : err(g.status === 'aborted' && g.termination === 'Cancelled' ? 'This game was cancelled.' : 'This game has already started.', 409);
    if (g.creator_id === user.id) return err('Send the link to a friend — you can’t play yourself.', 400);
    const apart = await blockedApart(env, user, [g.creator_id], 'You can’t join this game.') || await roomGameRefusal(env, g, user);
    if (apart) return apart;
    const ch = await challengeOf(env, id);
    if (ch && ch.to_id !== user.id) return err('This challenge is for someone else.', 403);
    if (ch && (!ch.friends || ch.t < now() - DAY)) return err('This challenge has ended.', 409);
    const seat = g.white_id ? { black_id: user.id } : { white_id: user.id };
    if (!(await onlineUpdate(env, g, Object.assign({ status: 'active' }, seat)))) return err(ch ? 'This challenge has ended.' : 'Someone else joined first.', 409);
    // Both are playing now, so other friends can't start a second game with them by accepting an older challenge.
    if (ch) await cancelChallenges(env, 'from_id IN (?2, ?3)', ch.from_id, ch.to_id);
    await touchGameRoom(env, id);
    return json(await onlineView(env, await onlineLoad(env, id), user));
  }
  if (!you) return err('You are not playing in this game.', 403);
  if (action === 'cancel') { // a link nobody has used yet
    if (g.creator_id !== user.id || g.status !== 'waiting' || !(await onlineUpdate(env, g, { status: 'aborted', termination: 'Cancelled' }))) return err('This game has already started or ended, so it can’t be cancelled.', 409);
    await touchGameRoom(env, id);
    return json({ ok: true });
  }
  // Out of time before anyone looked: the flag counts, not the resignation or the draw that comes after it.
  if ((action === 'resign' || action === 'draw') && g.status === 'active' && g.base_ms && g.turn_since) {
    const c = clocksNow(g, now());
    if (c[c.turn] <= 0) { await onlineTimeout(env, g, c.turn); return json(await onlineView(env, await onlineLoad(env, id), user)); }
  }
  if (action === 'chat') return onlineChat(env, g, user, you, b);
  if (action === 'watch') return watchSet(env, g, you, !!b.on);
  if (action === 'move') {
    if (g.status !== 'active') return err('The game is not in progress.', 409);
    // `ply` is how many moves the player saw. A draw offer or a chat line since then doesn't change the position, so the move counts.
    if (Number(b.ver) !== g.ver && b.ply !== (g.moves ? g.moves.split(' ').length : 0)) return json(Object.assign(await onlineView(env, g, user), { stale: true }));
    return onlineMove(env, g, user, you, b);
  }
  if (action === 'resign') {
    if (g.status !== 'active') return err('The game is not in progress.', 409);
    // Everyone plays everyone once in a tournament or team battle, so calling a game off would be a way round an opponent:
    // there it is a loss from the start. (In the holiday tournament players get another game, and one can be called off.)
    const early = () => (g.moves ? g.moves.split(' ').length : 0) < 2, tour = early() ? await gameTournament(env, id) : null;
    const abort = early() && !(tour && !tour.arena), late = () => err('Your opponent has moved too, so the game can’t be called off any more. You can still resign.', 409);
    if (b.abort && !abort) return late(); // they asked to call it off, not to lose it
    // If the other player moves at the same moment, it is tried again; but a game that is under way by then isn't called off.
    for (let i = 0; i < 4 && g.status === 'active' && !(abort && !early()); i++) {
      if (abort) { if (await onlineUpdate(env, g, { status: 'aborted', termination: 'Aborted' })) await touchGameRoom(env, id); }
      else await onlineFinish(env, g, you === 'white' ? '0-1' : '1-0', 'Resignation');
      g = await onlineLoad(env, id);
    }
    if (b.abort && g.status === 'active') return late();
    return json(await onlineView(env, g, user));
  }
  if (action === 'draw') {
    if (g.status !== 'active') return err('The game is not in progress.', 409);
    const theirs = offerOf(g) && g.draw_offer !== you;
    if (b.action === 'offer' && g.draw_offer === OFFER_OVER + you) return err('You can offer a draw again after your next move.', 409);
    if (b.action === 'offer' && !theirs) await onlineUpdate(env, g, { draw_offer: you });
    else if ((b.action === 'accept' || b.action === 'offer') && theirs) // both offered: that is a draw too
      await onlineFinish(env, g, '1/2-1/2', 'Draw agreed');
    else if (b.action === 'decline' && theirs) await onlineUpdate(env, g, { draw_offer: OFFER_OVER + g.draw_offer });
    return json(await onlineView(env, await onlineLoad(env, id), user));
  }
  if (action === 'rematch') {
    if (g.status !== 'finished' && g.status !== 'aborted') return err('The game is still going.', 409);
    if (g.rematch_id) return json({ id: g.rematch_id });
    await ensureRoomTables(env);
    if (!g.white_id || !g.black_id) return err('Nobody joined this game.', 409);
    const them = user.id === g.white_id ? g.black_id : g.white_id;
    if (!isGuestId(them) && !(await env.DB.prepare('SELECT 1 FROM users WHERE id = ? AND disabled = 0').bind(them).first())) return err('This player isn’t on CheckBlitz any more.', 409);
    const apart = await blockedApart(env, user, [g.white_id, g.black_id], 'You can’t start a rematch of this game.');
    if (apart) return apart;
    const nid = newToken().slice(0, 10);
    const fen = g.variant === 'chess960' ? chess960StartFen(Math.floor(Math.random() * 960)) : STD_FEN;
    // Colours swap; both seats are filled, so the rematch starts straight away.
    // If both ask at the same moment, only the first makes a game and the other joins it. (updated_at stays: it says when this game ended.)
    const [first] = await env.DB.batch([
      env.DB.prepare('UPDATE online_games SET rematch_id = ?, ver = ver + 1 WHERE id = ? AND rematch_id IS NULL').bind(nid, id),
      env.DB.prepare(`INSERT INTO online_games (id, variant, start_fen, white_id, black_id, creator_id, status, base_ms, inc_ms, white_ms, black_ms, created_at, updated_at)
        SELECT ?1, ?2, ?3, ?4, ?5, ?6, 'active', ?7, ?8, ?7, ?7, ?9, ?9 WHERE EXISTS (SELECT 1 FROM online_games WHERE id = ?10 AND rematch_id = ?1)`).bind(nid, g.variant, fen, g.black_id, g.white_id, user.id, g.base_ms, g.inc_ms, now(), id),
    ]);
    if (!first.meta.changes) return json({ id: (await onlineLoad(env, id)).rematch_id });
    // A rematch of a room game shows in the room too, while it is open and both are still in it.
    await env.DB.prepare(`INSERT OR IGNORE INTO room_games (game_id, room_id, from_id, to_id, t) SELECT ?1, g.room_id, ?3, ?4, ?5 FROM room_games g JOIN rooms r ON r.id = g.room_id AND r.expires_at > ?5
      WHERE g.game_id = ?2 AND (SELECT COUNT(*) FROM room_members m WHERE m.room_id = g.room_id AND m.removed = 0 AND m.user_id IN (?3, ?4)) = 2`).bind(nid, id, user.id, user.id === g.white_id ? g.black_id : g.white_id, now()).run();
    await touchGameRoom(env, nid);
    return json({ id: nid, started: true });
  }
  return err('Unknown action.', 400);
}
// ------------------------------------------------------------ rooms (a private place for a group of friends)
// Someone makes a room with a name and sends its link (or the code in it). People in the room can chat and
// challenge each other. Room games are ordinary online games (see above). A room closes on its end date:
// it can still be read for a week, and its creator can open it again; after that the room and its chat are deleted.
// The pages ask for changes every few seconds (like friend games do), so nothing here needs a paid plan.
const ROOM_MEMBERS_MAX = 30, ROOMS_OPEN_MAX = 5, ROOMS_IN_MAX = 20, ROOMS_A_DAY = 10, ROOM_DAYS = 30, ROOM_DAYS_MAX = 366, ROOM_KEEP_DAYS = 7;
// A club is a room that lasts: no end date, a badge, a line about it, more people, and helpers for the person who made it.
// It is a row in `rooms` like any other, with its own details as JSON in `club` (null for rooms), so chat, challenges,
// tournaments and team battles are the same code. Clubs are found only through their link or code: there is no public
// list, because players may be children and people in a club can write to each other. Unless its maker chooses
// otherwise, asking to join a club means waiting until its maker or a helper says yes.
const CLUB_MEMBERS_MAX = 100, CLUBS_MADE_MAX = 3, CLUBS_IN_MAX = 10, CLUB_ASKING_MAX = 50, CLUB_HELPERS_MAX = 10, CLUB_CHAT_DAYS = 90, CLUB_ASK_DAYS = 30;
const CLUB_END = 253402300799000; // a date in the year 9999: clubs don't end
const clubOf = r => r.club ? JSON.parse(r.club) : null;
const word = r => r.club ? 'club' : 'room';
const CLUB_HEIR = 'SELECT m.user_id FROM room_members m JOIN users u ON u.id = m.user_id AND u.disabled = 0 WHERE m.room_id = rooms.id AND m.helper = 1 AND m.removed = 0 AND m.user_id != ?1 ORDER BY m.joined_at LIMIT 1';
const ROOM_MSG_MAX = 300, ROOM_MSGS_SHOWN = 100, ROOM_CHALLENGES_OPEN = 3, WRONG_CODES_AN_HOUR = 10;
let roomsReady = false;
async function ensureRoomTables(env) {
  if (roomsReady) return;
  await ensureExtraTables(env);
  await ensureTourTables(env);
  await ensureSocialTables(env);
  await env.DB.batch([
    // ver goes up with every change, so a page that is up to date costs one small lookup; redo goes up when messages were taken out.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, creator_id INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, ver INTEGER NOT NULL DEFAULT 1, redo INTEGER NOT NULL DEFAULT 0)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_rooms_creator ON rooms(creator_id)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_rooms_expires ON rooms(expires_at)'),
    // People the creator removed stay here with removed = 1, so the link doesn't let them back in.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS room_members (room_id TEXT NOT NULL, user_id INTEGER NOT NULL, joined_at INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (room_id, user_id))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_room_members_user ON room_members(user_id)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS room_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL, user_id INTEGER NOT NULL, t INTEGER NOT NULL, text TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_room_messages_room ON room_messages(room_id, id)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_room_messages_user ON room_messages(user_id, t)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS room_games (game_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, from_id INTEGER NOT NULL, to_id INTEGER, t INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_room_games_room ON room_games(room_id, t)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS room_wrong_codes (user_id INTEGER NOT NULL, t INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_room_wrong_codes ON room_wrong_codes(user_id, t)'),
  ]);
  // room_members.removed: 0 = in it, 1 = taken out, and for clubs 2 = asked to join, 3 = asked, and the answer was no.
  for (const q of ['ALTER TABLE rooms ADD COLUMN club TEXT', 'ALTER TABLE room_members ADD COLUMN helper INTEGER NOT NULL DEFAULT 0']) try { await env.DB.prepare(q).run(); } catch (e) { /* already there */ }
  roomsReady = true;
}
const cleanLine = (v, max) => String(v == null ? '' : v).replace(/[\u00ad\u034f\u061c\u115f\u1160\u180e\u3164\uffa0]/g, '').replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
function roomName(v, what = 'room') {
  const name = cleanLine(v, 40);
  if (name.length < 2) return { bad: err(`Please give the ${what} a name.`) };
  const bad = roomTextProblem(name);
  return bad ? { bad: err(bad) } : { name };
}
function clubDetails(b) {
  const about = cleanLine(b.about, 120), bad = about && roomTextProblem(about);
  if (bad) return { bad: err(bad) };
  return { club: JSON.stringify({ icon: CLUB_ICONS.includes(b.icon) ? b.icon : CLUB_ICONS[0], colour: Object.hasOwn(CLUB_COLOURS, String(b.colour)) ? b.colour : 'sea', about,
    ask: b.ask !== false, quiet: b.quiet === true }) };
}
// The end date the creator picked, or a month from now if they didn't pick one.
function roomEnd(v) {
  const t = now();
  if (v == null || v === '') return { at: t + ROOM_DAYS * DAY };
  const at = Math.round(Number(v));
  if (!Number.isFinite(at) || at < t + 5 * 60000) return { bad: err('Please choose an end date in the future.') };
  if (at > t + ROOM_DAYS_MAX * DAY) return { bad: err('A room can stay open for up to a year.') };
  return { at };
}
// 8 characters from 32 (over a trillion codes), and wrong tries are limited, so codes can't be guessed.
function newRoomCode() { return [...randomBytes(8)].map(b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join(''); }
const normRoomCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
const roomOpen = r => r.expires_at > now();
const roomTouch = (env, id, redo = 0) => env.DB.prepare('UPDATE rooms SET ver = ver + 1, redo = redo + ? WHERE id = ?').bind(redo, id);
const cancelRoomGames = (env, where) => env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Cancelled', updated_at = ?1, ver = ver + 1 WHERE status = 'waiting' AND id IN (SELECT game_id FROM room_games WHERE ${where})`);
// Tournaments and team battles of these rooms that haven't started go with the room. Started ones stay: the players keep the results.
const WAITING_TOURS = where => `SELECT t.id FROM tournaments t LEFT JOIN team_battles b ON b.t_id = t.id WHERE t.status = 'joining' AND (t.room_id IN (SELECT id FROM rooms WHERE ${where}) OR b.room_b IN (SELECT id FROM rooms WHERE ${where}))`;
const deleteRooms = (env, where, ...args) => [
  env.DB.prepare(`UPDATE rooms SET ver = ver + 1 WHERE ?1 > 0 AND id IN (SELECT t.room_id FROM tournaments t WHERE t.id IN (${WAITING_TOURS(where)}) UNION ALL SELECT b.room_b FROM team_battles b WHERE b.t_id IN (${WAITING_TOURS(where)}))`).bind(1, ...args),
  env.DB.prepare(`DELETE FROM tournament_players WHERE ?1 > 0 AND t_id IN (${WAITING_TOURS(where)})`).bind(1, ...args),
  env.DB.prepare(`DELETE FROM tournaments WHERE ?1 > 0 AND id IN (${WAITING_TOURS(where)})`).bind(1, ...args),
  env.DB.prepare('DELETE FROM team_battles WHERE t_id NOT IN (SELECT id FROM tournaments)'),
  env.DB.prepare('DELETE FROM team_gone WHERE t_id NOT IN (SELECT id FROM tournaments)'),
  cancelRoomGames(env, `room_id IN (SELECT id FROM rooms WHERE ${where})`).bind(now(), ...args),
  ...['room_messages', 'room_members', 'room_games'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE ?1 > 0 AND room_id IN (SELECT id FROM rooms WHERE ${where})`).bind(1, ...args)),
  env.DB.prepare(`DELETE FROM rooms WHERE ?1 > 0 AND ${where}`).bind(1, ...args),
];
// Runs with the timed jobs: rooms that ended more than a week ago go, with their chat; unanswered challenges lapse after a day.
async function roomCleanup(env) {
  await ensureRoomTables(env);
  const t = now();
  await env.DB.batch([
    ...deleteRooms(env, 'expires_at < ?2', t - ROOM_KEEP_DAYS * DAY),
    cancelRoomGames(env, 't < ?2').bind(t, t - DAY),
    env.DB.prepare('DELETE FROM room_wrong_codes WHERE t < ?').bind(t - DAY),
    env.DB.prepare('DELETE FROM room_messages WHERE t < ? AND room_id IN (SELECT id FROM rooms WHERE club IS NOT NULL)').bind(t - CLUB_CHAT_DAYS * DAY),
    env.DB.prepare('DELETE FROM room_members WHERE removed IN (2, 3) AND joined_at < ?').bind(t - CLUB_ASK_DAYS * DAY),
  ]);
  await tourCleanup(env);
}
// Rooms of a disabled account are out of reach too: nobody would be looking after them.
const ROOM_SQL = `SELECT r.*, c.username AS creator, m.removed AS my_removed, m.helper AS my_helper, (SELECT COUNT(*) FROM room_members x WHERE x.room_id = r.id AND x.removed = 0) AS members
  FROM rooms r JOIN users c ON c.id = r.creator_id AND c.disabled = 0 LEFT JOIN room_members m ON m.room_id = r.id AND m.user_id = ?1`;
async function roomByCode(env, user, code) {
  code = normRoomCode(code);
  const t = now();
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM room_wrong_codes WHERE user_id = ? AND t > ?').bind(user.id, t - 3600000).first();
  if (n.n >= WRONG_CODES_AN_HOUR) return { bad: err('That’s a lot of wrong codes. Please try again in an hour.', 429) };
  const r = code.length === 8 ? await env.DB.prepare(ROOM_SQL + ' WHERE r.code = ?2').bind(user.id, code).first() : null;
  if (!r) { await env.DB.prepare('INSERT INTO room_wrong_codes (user_id, t) VALUES (?, ?)').bind(user.id, t).run(); return { bad: err('Nothing has that code. Check it with your friend: the code may have changed, or the room may have ended.', 404) }; }
  return { r, inRoom: r.my_removed === 0 };
}
async function roomLook(env, user, code) {
  await ensureRoomTables(env);
  const { bad, r, inRoom } = await roomByCode(env, user, code);
  if (bad) return bad;
  return json({ name: r.name, creator: r.creator, members: r.members, expires: r.expires_at, open: roomOpen(r), club: clubOf(r), waiting: r.my_removed === 3 || (r.my_removed === 2 && !!clubOf(r).ask), id: inRoom ? r.id : null });
}
async function roomJoin(request, env, user) {
  await ensureRoomTables(env);
  const b = await readJson(request);
  const { bad, r, inRoom } = await roomByCode(env, user, b.code);
  if (bad) return bad;
  if (inRoom) return json({ id: r.id });
  const w = word(r), t = now(), asks = r.club && clubOf(r).ask;
  if (r.my_removed === 1) return err(`You can’t join this ${w}.`, 403);
  // Still waiting. Someone who was turned down sees the same, so nobody is told no.
  if (r.my_removed === 3 || (r.my_removed === 2 && asks)) return json({ waiting: true });
  if (!roomOpen(r)) return err('This room has ended.', 409);
  const apart = await blockedApart(env, user, [r.creator_id], `You can’t join this ${w}.`);
  if (apart) return apart;
  const n = await env.DB.prepare(`SELECT COALESCE(SUM(m.removed = 0 AND r.club IS NULL AND r.expires_at > ?2), 0) AS rooms, COALESCE(SUM(m.removed = 0 AND r.club IS NOT NULL), 0) AS clubs, COALESCE(SUM(m.removed > 1), 0) AS asked
    FROM room_members m JOIN rooms r ON r.id = m.room_id WHERE m.user_id = ?1`).bind(user.id, t).first();
  if (r.club ? n.clubs >= CLUBS_IN_MAX : n.rooms >= ROOMS_IN_MAX) return err(`You can be in up to ${r.club ? CLUBS_IN_MAX : ROOMS_IN_MAX} ${w}s. Leave one first.`, 409);
  if (asks) {
    if (n.asked >= CLUBS_IN_MAX) return err('You’ve asked to join a lot of clubs. Wait for some answers first.', 409);
    const add = await env.DB.prepare('INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at, removed) SELECT ?1, ?2, ?3, 2 WHERE (SELECT COUNT(*) FROM room_members WHERE room_id = ?1 AND removed = 2) < ?4').bind(r.id, user.id, t, CLUB_ASKING_MAX).run();
    if (add.meta.changes !== 1) return err('A lot of people are asking to join this club right now. Please try again later.', 409);
    await roomTouch(env, r.id).run();
    return json({ waiting: true });
  }
  const add = await env.DB.prepare(`INSERT INTO room_members (room_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM room_members WHERE room_id = ?1 AND removed = 0) < ?4
    ON CONFLICT (room_id, user_id) DO UPDATE SET removed = 0, joined_at = ?3 WHERE removed = 2`).bind(r.id, user.id, t, r.club ? CLUB_MEMBERS_MAX : ROOM_MEMBERS_MAX).run();
  if (add.meta.changes !== 1) return err(`This ${w} is full.`, 409);
  await roomTouch(env, r.id).run();
  return json({ id: r.id });
}
async function roomCreate(request, env, user) {
  await ensureRoomTables(env);
  const b = await readJson(request), t = now();
  const nm = roomName(b.name, b.club ? 'club' : 'room'); if (nm.bad) return nm.bad;
  const end = b.club ? { at: CLUB_END } : roomEnd(b.expires); if (end.bad) return end.bad;
  const cl = b.club ? clubDetails(b.club) : { club: null }; if (cl.bad) return cl.bad;
  // Pressed again because the answer got lost: the one that was made a moment ago is it.
  const had = b.again && await env.DB.prepare('SELECT id FROM rooms WHERE creator_id = ? AND name = ? AND (club IS NOT NULL) = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1').bind(user.id, nm.name, b.club ? 1 : 0, t - 600000).first();
  if (had) return json({ id: had.id });
  const n = await env.DB.prepare('SELECT COALESCE(SUM(expires_at > ?2 AND club IS NULL), 0) AS open, COALESCE(SUM(club IS NOT NULL), 0) AS clubs, COALESCE(SUM(created_at > ?3), 0) AS today FROM rooms WHERE creator_id = ?1').bind(user.id, t, t - DAY).first();
  const full = () => err(b.club ? `You already have ${CLUBS_MADE_MAX} clubs. Delete one first.` : `You already have ${ROOMS_OPEN_MAX} rooms open. Delete one first.`, 409);
  if (b.club ? n.clubs >= CLUBS_MADE_MAX : n.open >= ROOMS_OPEN_MAX) return full();
  if (n.today >= ROOMS_A_DAY) return err('You’ve made a lot of rooms and clubs today. Please try again tomorrow.', 429);
  const id = newToken();
  // Counted again in the same step, for rooms made at the same moment.
  const [made] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO rooms (id, code, name, creator_id, created_at, expires_at, club) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
      WHERE (SELECT COUNT(*) FROM rooms WHERE creator_id = ?4 AND ${b.club ? 'club IS NOT NULL' : 'club IS NULL AND expires_at > ?5'}) < ${b.club ? CLUBS_MADE_MAX : ROOMS_OPEN_MAX}`).bind(id, newRoomCode(), nm.name, user.id, t, end.at, cl.club),
    env.DB.prepare('INSERT INTO room_members (room_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM rooms WHERE id = ?1)').bind(id, user.id, t),
  ]);
  return made.meta.changes ? json({ id }) : full();
}
async function roomList(env, user) {
  await ensureRoomTables(env);
  const { results } = await env.DB.prepare(ROOM_SQL.replace('SELECT r.*,', `SELECT r.*, (SELECT MAX(id) FROM room_messages x WHERE x.room_id = r.id AND x.removed = 0) AS last_msg, (SELECT COUNT(*) FROM room_members x WHERE x.room_id = r.id AND x.removed = 2) AS asking,
      (SELECT COUNT(*) FROM room_games g JOIN online_games o ON o.id = g.game_id WHERE g.room_id = r.id AND g.to_id = ?1 AND g.t > ?2 AND o.status = 'waiting'
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = ?1 AND b.blocked_id = g.from_id)) AS challenges,`) + ' WHERE m.removed != 1 ORDER BY r.expires_at < ?3, r.created_at DESC LIMIT 60').bind(user.id, now() - DAY, now()).all();
  // A club you asked to join: only what its invitation shows, with its code to open that again.
  const { in: inside, asked } = Object.groupBy(results, r => r.my_removed ? 'asked' : 'in');
  return json({ asked: (asked || []).map(r => ({ name: r.name, club: clubOf(r), code: r.code })), rooms: (inside || []).map(r => ({ id: r.id, club: clubOf(r), asking: r.creator_id === user.id || r.my_helper ? r.asking : 0, name: r.name, creator: r.creator, mine: r.creator_id === user.id, members: r.members, expires: r.expires_at, open: roomOpen(r), last: r.last_msg || 0, challenges: roomOpen(r) ? r.challenges : 0 })) });
}
async function roomView(env, r, user, after, fresh) {
  const t = now(), isCreator = r.creator_id === user.id, leads = isCreator || !!r.my_helper;
  const [ppl, msgs, games, bl, tours] = await Promise.all([
    env.DB.prepare('SELECT u.id, u.username, m.removed, m.helper FROM room_members m JOIN users u ON u.id = m.user_id AND u.disabled = 0 WHERE m.room_id = ? ORDER BY u.id = ? DESC, m.helper DESC, m.joined_at').bind(r.id, r.creator_id).all(),
    // Messages from people you blocked are left out; they aren't told.
    env.DB.prepare(`SELECT m.id, m.t, m.text, m.user_id, u.username FROM room_messages m JOIN users u ON u.id = m.user_id AND u.disabled = 0
      WHERE m.room_id = ?1 AND m.id > ?2 AND m.removed = 0 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = ?3 AND b.blocked_id = m.user_id) ORDER BY m.id DESC LIMIT ${ROOM_MSGS_SHOWN}`).bind(r.id, fresh ? 0 : after, user.id).all(),
    env.DB.prepare(`SELECT g.*, o.status, o.result, o.variant, o.base_ms, o.inc_ms, o.white_id, o.black_id, w.username AS white, b.username AS black
      FROM (SELECT * FROM room_games WHERE room_id = ? ORDER BY t DESC LIMIT 60) g JOIN online_games o ON o.id = g.game_id LEFT JOIN users w ON w.id = o.white_id LEFT JOIN users b ON b.id = o.black_id
      WHERE o.status != 'aborted' ORDER BY g.t DESC`).bind(r.id).all(),
    env.DB.prepare('SELECT user_id, blocked_id FROM blocks WHERE user_id = ?1 OR blocked_id = ?1').bind(user.id).all(),
    roomTours(env, r, user),
  ]);
  const apart = new Set(bl.results.map(b => b.user_id === user.id ? b.blocked_id : b.user_id)), iBlocked = new Set(bl.results.filter(b => b.user_id === user.id).map(b => b.blocked_id));
  const names = Object.fromEntries(ppl.results.map(p => [p.id, p.username])), here = ppl.results.filter(p => !p.removed);
  const game = g => ({ id: g.game_id, variant: g.variant, base: g.base_ms, inc: g.inc_ms, t: g.t });
  return { id: r.id, name: r.name, code: r.code, creator: r.creator, isCreator, leads, club: clubOf(r), you: user.username, expires: r.expires_at, open: roomOpen(r), deleted: r.expires_at + ROOM_KEEP_DAYS * DAY, ...tours, ver: r.ver, redo: r.redo, fresh, now: t,
    players: here.map(p => ({ name: p.username, creator: p.id === r.creator_id, helper: !!p.helper, blocked: iBlocked.has(p.id) })),
    removed: leads ? ppl.results.filter(p => p.removed === 1 || p.removed === 3).map(p => p.username) : [],
    asking: leads ? ppl.results.filter(p => p.removed === 2).map(p => p.username) : [],
    messages: msgs.results.reverse().map(m => ({ id: m.id, t: m.t, who: m.username, text: m.text, mine: m.user_id === user.id })),
    challenges: roomOpen(r) ? games.results.filter(g => g.status === 'waiting' && g.t > t - DAY && !apart.has(g.from_id) && names[g.from_id] && (g.from_id === user.id || !g.to_id || g.to_id === user.id))
      .map(g => ({ ...game(g), from: names[g.from_id], to: g.to_id ? names[g.to_id] || null : null, mine: g.from_id === user.id })) : [],
    games: games.results.filter(g => g.status === 'active' || g.status === 'finished').slice(0, 20)
      .map(g => ({ ...game(g), status: g.status, result: g.result, white: g.white || '?', black: g.black || '?', mine: g.white_id === user.id || g.black_id === user.id })) };
}
async function roomSay(env, r, user, b) {
  if (r.club && clubOf(r).quiet && r.creator_id !== user.id && !r.my_helper) return err('In this club, only the leaders write messages.', 403);
  const text = cleanLine(b.text, ROOM_MSG_MAX + 1), t = now();
  if (!text) return err('Please write a message.');
  if (text.length > ROOM_MSG_MAX) return err(`Please keep messages under ${ROOM_MSG_MAX} characters.`);
  const bad = roomTextProblem(text);
  if (bad) return err(bad);
  // Against flooding: 5 messages in 10 seconds, 40 in 5 minutes, and not the same thing over and over.
  const { results: mine } = await env.DB.prepare('SELECT id, t, text, room_id FROM room_messages WHERE user_id = ? AND t > ? ORDER BY t DESC LIMIT 40').bind(user.id, t - 300000).all();
  // Sent again because the answer got lost: `after` is the last message the page had then, so a newer one with this text is it.
  if (b.again && mine.some(m => m.room_id === r.id && m.id > Number(b.after) && m.text === text)) return null;
  if (mine.length >= 40 || mine.filter(m => m.t > t - 10000).length >= 5) return err('Slow down a little!', 429);
  if (mine.filter(m => m.t > t - 60000 && m.room_id === r.id && m.text.toLowerCase() === text.toLowerCase()).length >= 2) return err('You already said that.', 429);
  // The count again in the same step, for messages sent at the same moment.
  const [said] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO room_messages (room_id, user_id, t, text) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM room_messages WHERE user_id = ?2 AND t > ?3 - 10000) < 5
      AND (SELECT COUNT(*) FROM room_messages WHERE user_id = ?2 AND t > ?3 - 300000) < 40`).bind(r.id, user.id, t, text),
    roomTouch(env, r.id),
  ]);
  if (!said.meta.changes) return err('Slow down a little!', 429);
  return null;
}
async function roomChallenge(env, r, user, b) {
  let to = null;
  if (b.to) {
    await ensureNameTable(env);
    to = await env.DB.prepare(`SELECT u.id FROM room_members m JOIN users u ON u.id = m.user_id AND u.disabled = 0 WHERE m.room_id = ?1 AND m.removed = 0 AND u.id = ${NAMED}`).bind(r.id, String(b.to).slice(0, 40)).first();
    if (!to) return err(`That player isn’t in this ${word(r)}.`, 404);
    if (to.id === user.id) return err('You can’t play yourself.');
    const apart = await blockedApart(env, user, [to.id], 'You can’t challenge this player.');
    if (apart) return apart;
  }
  const t = now();
  const n = await env.DB.prepare(`SELECT COALESCE(SUM(o.status = 'waiting'), 0) AS open, COALESCE(SUM(o.status = 'waiting' AND g.to_id IS ?3), 0) AS same, COALESCE(SUM(g.t > ?4), 0) AS lately
    FROM room_games g JOIN online_games o ON o.id = g.game_id WHERE g.from_id = ?1 AND g.room_id = ?2 AND g.t > ?5`).bind(user.id, r.id, to ? to.id : null, t - 600000, t - DAY).first();
  if (n.same) return err('You already have a challenge waiting there.', 409);
  if (n.open >= ROOM_CHALLENGES_OPEN) return err('Wait for an answer to your other challenges first, or cancel one.', 409);
  if (n.lately >= 10) return err('That’s a lot of challenges. Please wait a few minutes.', 429);
  const g = newOnlineGame(env, user, b);
  // Counted again in the same step, for challenges sent at the same moment; without the challenge its game goes too.
  const waiting = "SELECT 1 FROM room_games g JOIN online_games o ON o.id = g.game_id WHERE g.from_id = ?3 AND g.room_id = ?2 AND g.t > ?6 AND o.status = 'waiting'";
  const [, sent] = await env.DB.batch([g.insert,
    env.DB.prepare(`INSERT INTO room_games (game_id, room_id, from_id, to_id, t) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM (${waiting})) < ${ROOM_CHALLENGES_OPEN} AND NOT EXISTS (${waiting} AND g.to_id IS ?4)`)
      .bind(g.id, r.id, user.id, to ? to.id : null, t, t - DAY),
    env.DB.prepare('DELETE FROM online_games WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM room_games WHERE game_id = ?1)').bind(g.id), roomTouch(env, r.id)]);
  if (!sent.meta.changes) return err('Wait for an answer to your other challenges first, or cancel one.', 409);
  return null;
}
// The room a game belongs to (or null), for the game page and for who may join it.
async function gameRoom(env, gameId) {
  await ensureRoomTables(env);
  return env.DB.prepare('SELECT r.id, r.name, r.club, r.expires_at, g.to_id, g.t FROM room_games g JOIN rooms r ON r.id = g.room_id WHERE g.game_id = ?').bind(gameId).first();
}
async function inRoom(env, roomId, userId) { return !!(await env.DB.prepare('SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ? AND removed = 0').bind(roomId, userId).first()); }
// Challenges in a room are for the people in it, and only for the person challenged if there is one.
async function roomGameRefusal(env, g, user) {
  const room = await gameRoom(env, g.id);
  if (!room) return null;
  if (room.expires_at <= now() || room.t < now() - DAY) return err('This challenge has ended.', 409);
  if (!(await inRoom(env, room.id, user.id)) || (room.to_id && room.to_id !== user.id)) return err('This challenge is for someone else.', 403);
  return null;
}
async function touchGameRoom(env, gameId) {
  await ensureRoomTables(env);
  await env.DB.prepare(`UPDATE rooms SET ver = ver + 1 WHERE id IN (SELECT room_id FROM room_games WHERE game_id = ?1
    UNION ALL SELECT t.room_id FROM tournament_games g JOIN tournaments t ON t.id = g.t_id WHERE g.game_id = ?1
    UNION ALL SELECT b.room_b FROM tournament_games g JOIN team_battles b ON b.t_id = g.t_id WHERE g.game_id = ?1)`).bind(gameId).run();
}
// Reporting a club itself, for its name, badge or what it is for. It goes to the reports page under its maker's name.
async function clubReport(env, r, user, b) {
  if (!REPORT_REASONS.includes(b.reason)) return err('Please choose a reason.');
  if (r.creator_id === user.id) return err('You can’t report your own club.');
  const t = now();
  const n = await env.DB.prepare("SELECT COALESCE(SUM(t > ?2), 0) AS today, COALESCE(SUM(done = 0 AND json_extract(context, '$.club') = ?3), 0) AS same FROM player_reports WHERE reporter_id = ?1").bind(user.id, t - DAY, r.id).first();
  if (n.same) return err('You already reported this club. It’s waiting to be looked at.', 409);
  if (n.today >= REPORTS_A_DAY) return err('You’ve sent a lot of reports today. Please try again tomorrow.', 429);
  await env.DB.prepare('INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note, context) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(t, user.id, r.creator_id, r.creator, b.reason, String(b.note || '').trim().slice(0, 500) || null, JSON.stringify({ club: r.id, room: r.name, about: clubOf(r).about, creator: r.creator, lines: [] })).run();
  return json({ ok: true, blocked: false, reply: reportReply(b.reason, 'club') });
}
async function roomReport(env, r, user, b) {
  if (r.club && b.message == null) return clubReport(env, r, user, b);
  const id = parseInt(b.message, 10);
  if (!REPORT_REASONS.includes(b.reason)) return err('Please choose a reason.');
  // A message its writer has just taken back can still be reported.
  const m = await env.DB.prepare('SELECT m.id, m.user_id, u.username FROM room_messages m JOIN users u ON u.id = m.user_id WHERE m.id = ? AND m.room_id = ?').bind(id, r.id).first();
  if (!m) return err('That message is no longer there.', 404);
  if (m.user_id === user.id) return err('You can’t report yourself.');
  const t = now();
  const n = await env.DB.prepare('SELECT COALESCE(SUM(t > ?2), 0) AS today, COALESCE(SUM(msg_id = ?3 AND done = 0), 0) AS same FROM player_reports WHERE reporter_id = ?1').bind(user.id, t - DAY, id).first();
  if (n.same) return err('You already reported this message. It’s waiting to be looked at.', 409);
  if (n.today >= REPORTS_A_DAY) return err('You’ve sent a lot of reports today. Please try again tomorrow.', 429);
  // The admin sees the message and the few before it, copied now, so they are still there if the room goes.
  const { results } = await env.DB.prepare('SELECT m.id, m.t, m.text, u.username FROM room_messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.room_id = ? AND m.id <= ? ORDER BY m.id DESC LIMIT 6').bind(r.id, id).all();
  const context = JSON.stringify({ room: r.name, creator: r.creator, lines: results.reverse().map(x => ({ who: x.username || '?', text: x.text, t: x.t, it: x.id === id })) });
  await env.DB.prepare('INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note, msg_id, context) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(t, user.id, m.user_id, m.username, b.reason, String(b.note || '').trim().slice(0, 500) || null, id, context).run();
  const no = b.block ? await blockPlayer(env, user, { id: m.user_id }) : null, blocked = !!b.block && !no;
  return json({ ok: true, blocked, reply: reportReply(b.reason, 'player', blocked) });
}
// Games of a room, its tournaments and its team battles whose clock ran out while neither player had the game open. The
// open page asks every few seconds, so they end while people look at it.
async function endLateGames(env, id) {
  await ensureTourTables(env);
  const { results } = await env.DB.prepare(`SELECT o.* FROM online_games o WHERE o.status = 'active' AND o.base_ms > 0 AND o.turn_since IS NOT NULL AND ?2 - o.turn_since >= MIN(o.white_ms, o.black_ms)
    AND o.id IN (SELECT game_id FROM room_games WHERE room_id = ?1 AND t > ?3 UNION SELECT g.game_id FROM tournament_games g JOIN tournaments t ON t.id = g.t_id WHERE t.status = 'playing'
      AND (t.room_id = ?1 OR t.id IN (SELECT t_id FROM team_battles WHERE room_b = ?1))) LIMIT 3`).bind(id, now(), now() - 2 * DAY).all();
  let ended = false;
  for (const g of results) { const c = clocksNow(g, now()); if (c[c.turn] <= 0 && await onlineTimeout(env, g, c.turn)) ended = true; }
  return ended;
}
async function roomAction(request, env, user, id, action) {
  await ensureRoomTables(env);
  const load = () => env.DB.prepare(ROOM_SQL + ' WHERE r.id = ?2').bind(user.id, id).first();
  let r = await load();
  if (!r || r.my_removed !== 0) return err('This isn’t there any more, or you’re not in it.', 404);
  const sp = new URL(request.url).searchParams, num = k => parseInt(sp.get(k) || '-1', 10);
  if (action === 'view') {
    if (await endLateGames(env, id)) r = await load();
    if (num('ver') === r.ver && (num('open') === 1) === roomOpen(r)) return json({ same: true });
    return json(await roomView(env, r, user, num('after'), num('redo') !== r.redo));
  }
  // Loaded once when a club is opened, because adding up a month is more work than the rest of the page.
  if (action === 'points') { if (!r.club) return err('Unknown action.'); await ensureLeagueTables(env); return json(await clubPoints(env, id, user, now())); }
  const b = await readJson(request), isCreator = r.creator_id === user.id, leads = isCreator || !!r.my_helper;
  const otherIn = async () => { await ensureNameTable(env); return env.DB.prepare(`SELECT u.id, m.removed, m.helper FROM room_members m JOIN users u ON u.id = m.user_id WHERE m.room_id = ?1 AND u.id = ${NAMED}`).bind(id, String(b.name || '').slice(0, 40)).first(); };
  if (action === 'report') return roomReport(env, r, user, b);
  if (action === 'leave') {
    if (isCreator) return err(r.club ? 'You lead this club. Make a helper the leader first, or delete the club.' : 'You made this room, so you can’t leave it. You can delete it instead.');
    await env.DB.batch([cancelRoomGames(env, 'room_id = ?2 AND (from_id = ?3 OR to_id = ?3)').bind(now(), id, user.id), env.DB.prepare('DELETE FROM room_members WHERE room_id = ? AND user_id = ? AND removed = 0').bind(id, user.id), leaveRoomTours(env, id, user.id), roomTouch(env, id)]);
    return json({ left: true });
  }
  if (action === 'unsend') {
    // Your own message, or any message if you made the room or help to run the club.
    const done = await env.DB.prepare('UPDATE room_messages SET removed = 1 WHERE id = ? AND room_id = ? AND removed = 0 AND (user_id = ? OR ? = 1)').bind(parseInt(b.message, 10) || 0, id, user.id, leads ? 1 : 0).run();
    if (done.meta.changes) await roomTouch(env, id, 1).run();
  } else if (['club', 'accept', 'decline', 'helper', 'lead'].includes(action) && !r.club) {
    return err('Unknown action.');
  } else if (['rename', 'expiry', 'code', 'remove', 'allow', 'delete', 'club', 'accept', 'decline', 'helper', 'lead'].includes(action)) {
    if (!(leads && ['remove', 'allow', 'accept', 'decline'].includes(action)) && !isCreator) return err(r.club ? 'Only the club’s leader can do that.' : 'Only the person who made the room can do that.', 403);
    if (action === 'delete') { await env.DB.batch(deleteRooms(env, 'id = ?2', id)); return json({ left: true }); }
    if (action === 'club') {
      const nm = roomName(b.name, 'club'), cl = clubDetails(b); if (nm.bad || cl.bad) return nm.bad || cl.bad;
      await env.DB.batch([env.DB.prepare('UPDATE rooms SET name = ?, club = ? WHERE id = ?').bind(nm.name, cl.club, id), roomTouch(env, id)]);
    } else if (action === 'rename') {
      const nm = roomName(b.name, word(r)); if (nm.bad) return nm.bad;
      await env.DB.batch([env.DB.prepare('UPDATE rooms SET name = ? WHERE id = ?').bind(nm.name, id), roomTouch(env, id)]);
    } else if (action === 'expiry') {
      if (r.club) return err('A club has no end date.');
      const end = roomEnd(b.expires); if (end.bad) return end.bad;
      if (!roomOpen(r)) {
        const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM rooms WHERE creator_id = ? AND expires_at > ? AND club IS NULL').bind(user.id, now()).first();
        if (n.n >= ROOMS_OPEN_MAX) return err(`You already have ${ROOMS_OPEN_MAX} rooms open. Delete one first.`, 409);
      }
      await env.DB.batch([env.DB.prepare('UPDATE rooms SET expires_at = ? WHERE id = ?').bind(end.at, id), roomTouch(env, id)]);
    } else if (action === 'code') {
      await env.DB.batch([env.DB.prepare('UPDATE rooms SET code = ? WHERE id = ?').bind(newRoomCode(), id), roomTouch(env, id)]);
    } else {
      const p = await otherIn();
      if (!p || p.id === user.id) return err(`That player isn’t in this ${word(r)}.`, 404);
      const gone = p.removed === 1 || p.removed === 3;
      if (action === 'accept' || action === 'decline') {
        if (p.removed !== 2) return err('That player isn’t waiting any more.', 409);
        if (action === 'accept' && (await env.DB.prepare('SELECT COUNT(*) AS n FROM room_members m JOIN rooms r ON r.id = m.room_id WHERE m.user_id = ? AND m.removed = 0 AND r.club IS NOT NULL').bind(p.id).first()).n >= CLUBS_IN_MAX) return err(`This player is in ${CLUBS_IN_MAX} clubs already, and that is the most.`, 409);
        const ok = action === 'decline' ? await env.DB.prepare('UPDATE room_members SET removed = 3 WHERE room_id = ? AND user_id = ? AND removed = 2').bind(id, p.id).run()
          : await env.DB.prepare('UPDATE room_members SET removed = 0, joined_at = ?3 WHERE room_id = ?1 AND user_id = ?2 AND removed = 2 AND (SELECT COUNT(*) FROM room_members WHERE room_id = ?1 AND removed = 0) < ?4').bind(id, p.id, now(), CLUB_MEMBERS_MAX).run();
        if (ok.meta.changes !== 1) return err(`This club is full (${CLUB_MEMBERS_MAX} people).`, 409);
        await roomTouch(env, id).run();
      } else if (action === 'helper') {
        if (p.removed) return err('That player isn’t in this club.', 404);
        const ok = await env.DB.prepare('UPDATE room_members SET helper = ?3 WHERE room_id = ?1 AND user_id = ?2 AND (?3 = 0 OR (SELECT COUNT(*) FROM room_members WHERE room_id = ?1 AND removed = 0 AND helper = 1) < ?4)').bind(id, p.id, b.on ? 1 : 0, CLUB_HELPERS_MAX).run();
        if (ok.meta.changes !== 1) return err(`A club can have up to ${CLUB_HELPERS_MAX} helpers.`, 409);
        await roomTouch(env, id).run();
      } else if (action === 'lead') {
        if (p.removed || !p.helper) return err('Make that player a helper first.', 409);
        if ((await env.DB.prepare('SELECT COUNT(*) AS n FROM rooms WHERE creator_id = ? AND club IS NOT NULL').bind(p.id).first()).n >= CLUBS_MADE_MAX) return err(`This player leads ${CLUBS_MADE_MAX} clubs already, and that is the most.`, 409);
        await env.DB.batch([env.DB.prepare('UPDATE rooms SET creator_id = ? WHERE id = ? AND creator_id = ?').bind(p.id, id, user.id),
          env.DB.prepare('UPDATE room_members SET helper = (user_id = ?2) WHERE room_id = ?1 AND user_id IN (?2, ?3)').bind(id, user.id, p.id), roomTouch(env, id)]);
      } else if (action === 'remove' && (p.id === r.creator_id || (p.helper && !isCreator))) return err('Only the club’s leader can do that.', 403);
      else if (action === 'remove' && gone) return err(`That player isn’t in this ${word(r)}.`, 404);
      else if (action === 'remove') await env.DB.batch([env.DB.prepare('UPDATE room_members SET removed = 1, helper = 0 WHERE room_id = ? AND user_id = ?').bind(id, p.id), cancelRoomGames(env, 'room_id = ?2 AND (from_id = ?3 OR to_id = ?3)').bind(now(), id, p.id), leaveRoomTours(env, id, p.id), roomTouch(env, id)]);
      else await env.DB.batch([env.DB.prepare('DELETE FROM room_members WHERE room_id = ? AND user_id = ? AND removed IN (1, 3)').bind(id, p.id), roomTouch(env, id)]);
    }
  } else if (action === 'cancel') {
    // Taking back your own challenge, or saying no to one sent to you.
    await env.DB.batch([cancelRoomGames(env, 'room_id = ?2 AND game_id = ?3 AND (from_id = ?4 OR to_id = ?4)').bind(now(), id, String(b.game || ''), user.id), roomTouch(env, id)]);
  } else {
    if (!roomOpen(r)) return err('This room has ended.', 409);
    const bad = await { say: roomSay, challenge: roomChallenge, tournament: roomTournament, battle: roomBattle }[action](env, r, user, b);
    if (bad) return bad;
  }
  r = await load();
  return json(await roomView(env, r, user, num('after'), num('redo') !== r.redo));
}

// ------------------------------------------------------------ friend tournaments (round robin)
// Someone creates a tournament and shares its link; friends join; the creator starts it. Every player then
// gets one game against every other player (two with "play twice", once with each colour). The games are
// ordinary online games (see above), so they can be played in any order, whenever both players are free.
// Win = 1 point, draw = ½. Ties are split by the Sonneborn-Berger score, then by number of wins.
// A tournament can belong to a room (room_id): then it is for the people in that room and shows there.
const TOUR_MAX_OPEN = 5;
let toursReady = false;
async function ensureTourTables(env) {
  if (toursReady) return;
  await ensureExtraTables(env);
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS tournaments (id TEXT PRIMARY KEY, name TEXT NOT NULL, creator_id INTEGER NOT NULL, status TEXT NOT NULL, variant TEXT NOT NULL,
      base_ms INTEGER NOT NULL, inc_ms INTEGER NOT NULL, max_players INTEGER NOT NULL, double INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER)`),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS tournament_players (t_id TEXT NOT NULL, user_id INTEGER NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY (t_id, user_id))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS tournament_games (game_id TEXT PRIMARY KEY, t_id TEXT NOT NULL, round INTEGER NOT NULL, white_id INTEGER NOT NULL, black_id INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_tgames_t ON tournament_games(t_id)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_tplayers_user ON tournament_players(user_id)'),
    // Team battles: a tournament row whose players are in two teams. The names are kept for after a room is deleted.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS team_battles (t_id TEXT PRIMARY KEY, room_b TEXT, name_a TEXT NOT NULL, name_b TEXT, games INTEGER NOT NULL, days INTEGER NOT NULL,
      ready_a INTEGER NOT NULL DEFAULT 0, ready_b INTEGER NOT NULL DEFAULT 0, ends_at INTEGER)`),
    // Which team somebody played for whose account is gone: only the number of an account that no longer exists, so that the score stays as it was.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS team_gone (t_id TEXT NOT NULL, gone_id INTEGER NOT NULL, team INTEGER NOT NULL, PRIMARY KEY (t_id, gone_id))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_team_battles_b ON team_battles(room_b)'),
    // The holiday tournament: a tournament row with a start and an end, and the players looking for their next game.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS arenas (t_id TEXT PRIMARY KEY, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS arena_waiting (t_id TEXT NOT NULL, user_id INTEGER NOT NULL, since INTEGER NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY (t_id, user_id))'),
  ]);
  // team: 0 = the room that started the team battle, 1 = the other room.
  for (const q of ['ALTER TABLE tournaments ADD COLUMN room_id TEXT', 'ALTER TABLE tournament_players ADD COLUMN team INTEGER']) try { await env.DB.prepare(q).run(); } catch (e) { /* already there */ }
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_tournaments_room ON tournaments(room_id)').run();
  toursReady = true;
}
// Round-robin pairings with the circle method. Returns [[round, whiteIndex, blackIndex], ...].
function roundRobin(n, double) {
  const ids = Array.from({ length: n }, (_, i) => i);
  if (n % 2) ids.push(-1); // -1 = sits out that round
  const m = ids.length, out = [], whites = Array(n).fill(0), blacks = Array(n).fill(0), last = Array(n).fill('');
  for (let r = 0; r < m - 1; r++) {
    for (let i = 0; i < m / 2; i++) {
      const a = ids[i], b = ids[m - 1 - i];
      if (a < 0 || b < 0) continue;
      // Colours: White goes to whoever has had White fewer times so far (then fewer in a row).
      const wa = whites[a] - blacks[a], wb = whites[b] - blacks[b];
      const aWhite = wa !== wb ? wa < wb : last[a] !== 'w';
      const [w, bl] = aWhite ? [a, b] : [b, a];
      whites[w]++; blacks[bl]++; last[w] = 'w'; last[bl] = 'b';
      out.push([r + 1, w, bl]);
    }
    ids.splice(1, 0, ids.pop());
  }
  if (double) for (const [r, w, b] of out.slice()) out.push([r + m - 1, b, w]);
  return out;
}
// Games already finished go on counting when a player's account is deleted (that player isn't listed), during the tournament and after it.
function tourStandings(players, games) {
  const gone = new Set(), S = new Map(players.map(p => [p.user_id, { id: p.user_id, name: p.username, played: 0, w: 0, d: 0, l: 0, pts: 0, sb: 0 }]));
  const res = [];
  for (const g of games) {
    if (g.status !== 'finished' || !g.result || g.late) continue;
    for (const id of [g.white_id, g.black_id]) if (id && !S.has(id)) { S.set(id, { id, name: '', played: 0, w: 0, d: 0, l: 0, pts: 0, sb: 0 }); gone.add(id); }
    const W = S.get(g.white_id), B = S.get(g.black_id); if (!W || !B) continue;
    const ws = g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5;
    W.played++; B.played++; W.pts += ws; B.pts += 1 - ws;
    if (ws === 1) { W.w++; B.l++; } else if (ws === 0) { B.w++; W.l++; } else { W.d++; B.d++; }
    res.push([W, B, ws]);
  }
  for (const [W, B, ws] of res) { W.sb += ws * B.pts; B.sb += (1 - ws) * W.pts; }
  const list = [...S.values()].filter(p => !gone.has(p.id)).sort((a, b) => b.pts - a.pts || b.sb - a.sb || b.w - a.w || a.name.localeCompare(b.name));
  list.forEach((p, i) => { p.rank = i > 0 && p.pts === list[i - 1].pts && p.sb === list[i - 1].sb && p.w === list[i - 1].w ? list[i - 1].rank : i + 1; });
  return list;
}
// A game that was still being played when its tournament was ended doesn't count (online_games o, tournaments t).
const LATE_SQL = "(t.status = 'finished' AND o.status = 'finished' AND o.updated_at > t.finished_at) AS late";
// A tournament or team battle, with its room (or two rooms), as the functions below expect it.
const loadTour = (env, id) => env.DB.prepare(`SELECT t.*, b.t_id AS battle, EXISTS (SELECT 1 FROM arenas a WHERE a.t_id = t.id) AS arena, b.room_b, COALESCE(ra.name, b.name_a) AS name_a, COALESCE(rb.name, b.name_b) AS name_b, b.games, b.days, b.ready_a, b.ready_b, b.ends_at,
  EXISTS (SELECT 1 FROM room_members m WHERE m.room_id = t.room_id AND m.user_id = t.creator_id AND m.removed = 0) AS creator_in,
  ra.club IS NOT NULL AS in_club, ra.name AS room_name, ra.creator_id AS owner_a, ra.expires_at AS expires_a, rb.creator_id AS owner_b, rb.expires_at AS expires_b
  FROM tournaments t LEFT JOIN team_battles b ON b.t_id = t.id LEFT JOIN rooms ra ON ra.id = t.room_id LEFT JOIN rooms rb ON rb.id = b.room_b WHERE t.id = ?`).bind(id).first();
const touchTour = (env, t) => env.DB.prepare('UPDATE rooms SET ver = ver + 1 WHERE id = ?1 OR id = ?2').bind(t.room_id || '', t.room_b || '').run();
// Games nobody has started are cancelled.
const cancelUnplayed = (env, id) => env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Aborted', updated_at = ?, ver = ver + 1
  WHERE id IN (SELECT game_id FROM tournament_games WHERE t_id = ?) AND status = 'active' AND (moves = '' OR moves NOT LIKE '% %')`).bind(now(), id);
const deleteTour = (env, id) => env.DB.batch(['tournament_players WHERE t_id', 'team_gone WHERE t_id', 'team_battles WHERE t_id', 'tournaments WHERE id'].map(x => env.DB.prepare(`DELETE FROM ${x} = ?`).bind(id)));
// The players and games, after anything time has decided: clocks that ran out while nobody was looking,
// the end date of a team battle, and the end of the tournament once every game is over.
async function tourState(env, t) {
  const load = () => Promise.all([
    env.DB.prepare('SELECT p.user_id, p.joined_at, p.team, u.username FROM tournament_players p JOIN users u ON u.id = p.user_id WHERE p.t_id = ? ORDER BY p.joined_at').bind(t.id).all(),
    env.DB.prepare(`SELECT tg.game_id, tg.round, tg.white_id, tg.black_id, o.status, o.result, o.termination, o.moves, o.base_ms, o.white_ms, o.black_ms, o.turn_since, o.updated_at, ${LATE_SQL} FROM tournament_games tg JOIN tournaments t ON t.id = tg.t_id LEFT JOIN online_games o ON o.id = tg.game_id
      WHERE tg.t_id = ? ORDER BY tg.round, tg.game_id`).bind(t.id).all(),
  ]);
  let [pl, gm] = await load();
  if (t.status === 'playing') {
    let changed = false;
    const late = gm.results.filter(g => g.status === 'active' && g.base_ms && g.turn_since && (c => c[c.turn] <= 0)(clocksNow(g, now()))).slice(0, 2);
    for (const g of late) { const full = await onlineLoad(env, g.game_id), c = clocksNow(full, now()); if (full.status === 'active' && c[c.turn] <= 0) { await onlineTimeout(env, full, c.turn); changed = true; } }
    if (t.ends_at && t.ends_at <= now() && gm.results.some(g => g.status === 'active' && !(g.moves || '').includes(' '))) { await cancelUnplayed(env, t.id).run(); changed = true; }
    if (changed) [pl, gm] = await load();
    if (gm.results.length && gm.results.every(g => g.status !== 'active')) {
      const end = Math.max(now(), ...gm.results.map(g => g.updated_at || 0)); // never before its last game: two servers' clocks can differ a little
      const done = await env.DB.prepare("UPDATE tournaments SET status = 'finished', finished_at = ? WHERE id = ? AND status = 'playing'").bind(end, t.id).run();
      t = Object.assign({}, t, { status: 'finished', finished_at: end });
      if (done.meta.changes) await touchTour(env, t);
    }
  }
  return { t, players: pl.results, games: gm.results };
}
const tourGames = (games, players, user) => {
  const nm = Object.fromEntries(players.map(p => [p.user_id, p.username]));
  return games.map(g => ({ id: g.game_id, round: g.round, white: nm[g.white_id] || '?', black: nm[g.black_id] || '?', status: g.status || 'aborted', result: g.result,
    termination: g.termination, late: !!g.late, plies: g.moves ? g.moves.split(' ').length : 0, mine: g.white_id === user.id || g.black_id === user.id }));
};
// Who may end or start it: whoever made it, unless they are no longer in its room, and the person who made the room it is in.
const runsTour = (t, user) => t.owner_a === user.id || (t.creator_id === user.id && (!t.owner_a || !!t.creator_in));
async function tourView(env, t0, user) {
  if (t0.battle) return teamView(env, t0, user);
  const { t, players, games } = await tourState(env, t0);
  const nameOf = id => env.DB.prepare('SELECT username FROM users WHERE id = ?').bind(id).first(), creator = await nameOf(t.creator_id);
  const runner = t.owner_a && !t.creator_in ? await nameOf(t.owner_a) : creator; // the maker has left the room: see runsTour
  const room = t.room_name && await inRoom(env, t.room_id, user.id) ? { id: t.room_id, name: t.room_name, club: !!t.in_club } : null;
  return { id: t.id, name: t.name, status: t.status, variant: t.variant, base: t.base_ms, inc: t.inc_ms, maxPlayers: t.max_players, double: !!t.double,
    creator: creator ? creator.username : '?', runner: runner ? runner.username : '?', isCreator: user.id === t.creator_id, canRun: runsTour(t, user), inRoom: !!t.room_id, room, joined: players.some(p => p.user_id === user.id), you: user.username,
    created: t.created_at, started: t.started_at, finished: t.finished_at,
    players: players.map(p => p.username),
    standings: tourStandings(players, games).map(({ id, ...rest }) => rest),
    games: tourGames(games, players, user) };
}
async function tourCreate(request, env, user) {
  await ensureTourTables(env);
  const b = await readJson(request);
  const name = cleanLine(b.name, 50), rude = name && tourNameProblem(name);
  if (rude) return err(rude);
  const { bad, id } = await makeTour(env, user, b, name || `${user.username}'s tournament`);
  return bad || json({ id });
}
async function makeTour(env, user, b, name, room = null, battle = null) {
  const open = await env.DB.prepare("SELECT COUNT(*) AS n FROM tournaments WHERE creator_id = ? AND status IN ('joining', 'playing')").bind(user.id).first();
  const full = () => ({ bad: err(room ? `There is already a ${battle ? 'team battle' : 'tournament'} here, or you have ${TOUR_MAX_OPEN} going. Finish one first.` : `You already have ${TOUR_MAX_OPEN} tournaments going. Finish one first.`, 409) });
  if (open.n >= TOUR_MAX_OPEN) return full();
  const base = Math.round(Math.max(0, Math.min(60, Number(b.minutes) || 0)) * 60000), inc = Math.round(Math.max(0, Math.min(30, Number(b.increment) || 0)) * 1000);
  const max = Math.max(3, Math.min(10, parseInt(b.maxPlayers, 10) || 8));
  const id = newToken().slice(0, 10), t = now();
  // Counted again in the same step, for two made at the same moment: so many for each player, and one at a time in a room.
  const alone = !room ? '' : battle ? " AND NOT EXISTS (SELECT 1 FROM tournaments t JOIN team_battles b ON b.t_id = t.id WHERE t.room_id = ?10 AND t.status != 'finished')"
    : " AND NOT EXISTS (SELECT 1 FROM tournaments t WHERE t.room_id = ?10 AND t.status != 'finished' AND NOT EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id))";
  const [made] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO tournaments (id, name, creator_id, status, variant, base_ms, inc_ms, max_players, double, created_at, room_id) SELECT ?1, ?2, ?3, 'joining', ?4, ?5, ?6, ?7, ?8, ?9, ?10
      WHERE (SELECT COUNT(*) FROM tournaments WHERE creator_id = ?3 AND status IN ('joining', 'playing')) < ${TOUR_MAX_OPEN}${alone}`)
      .bind(id, name, user.id, b.variant === 'chess960' ? 'chess960' : 'standard', base, inc, max, b.double ? 1 : 0, t, room),
    env.DB.prepare('INSERT INTO tournament_players (t_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM tournaments WHERE id = ?1)').bind(id, user.id, t),
    ...(battle ? battle(id) : []),
  ]);
  return made.meta.changes ? { id } : full();
}
async function tourList(env, user) {
  await ensureTourTables(env);
  const { results } = await env.DB.prepare(`SELECT t.id, t.name, t.status, t.base_ms, t.inc_ms, t.variant, t.created_at, EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id) AS battle, (SELECT COUNT(*) FROM tournament_players x WHERE x.t_id = t.id) AS players
    FROM tournaments t JOIN tournament_players p ON p.t_id = t.id AND p.user_id = ? ORDER BY CASE t.status WHEN 'playing' THEN 0 WHEN 'joining' THEN 1 ELSE 2 END, t.created_at DESC LIMIT 30`).bind(user.id).all();
  return json({ tournaments: results.map(r => ({ id: r.id, name: r.name, status: r.status, base: r.base_ms, inc: r.inc_ms, variant: r.variant, players: r.players, created: r.created_at, battle: !!r.battle })) });
}
// Joining, leaving and starting at the same moment: people only come and go while a tournament is waiting (STILL_JOINING), and it
// only starts with exactly the players its games are made for (beginTour), or somebody would be in the table without games.
const STILL_JOINING = " AND EXISTS (SELECT 1 FROM tournaments WHERE id = ?1 AND status = 'joining')";
const PLAYERS_SQL = 'SELECT p.user_id, p.team FROM tournament_players p JOIN users u ON u.id = p.user_id AND u.disabled = 0 WHERE p.t_id = ?1 ORDER BY p.joined_at';
const PLAYERS_CHANGED = 'Someone joined or left at this very moment. Please try again.';
const beginTour = (env, id, players) => env.DB.prepare(`UPDATE tournaments SET status = 'playing', started_at = ?2 WHERE id = ?1 AND status = 'joining' AND (SELECT COUNT(*) FROM (${PLAYERS_SQL})) = ?3
  AND NOT EXISTS (SELECT 1 FROM (${PLAYERS_SQL}) WHERE user_id || ':' || COALESCE(team, 0) NOT IN (SELECT value FROM json_each(?4)))`).bind(id, now(), players.length, JSON.stringify(players.map(p => p.user_id + ':' + (p.team || 0)))).run();
async function tourAction(request, env, user, id, action) {
  await ensureTourTables(env);
  await ensureRoomTables(env);
  const t = await loadTour(env, id);
  if (!t) return err('Tournament not found.', 404);
  if (t.arena) return action === 'view' ? json({ arena: true }) : err('The holiday tournament has its own page.', 409);
  if (t.battle) return teamAction(env, t, user, action, request.method === 'POST' ? await readJson(request) : {});
  const member = !!t.room_id && await inRoom(env, t.room_id, user.id);
  if (t.room_id && !member && !(await env.DB.prepare('SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?').bind(id, user.id).first()) && user.role !== 'admin') return err(`This tournament is for the people in a ${t.in_club ? 'club' : 'room'}. Ask a friend in it for its link.`, 403);
  if (action === 'view') return json(await tourView(env, t, user));
  if (t.room_id && (action === 'join' || action === 'start')) {
    if (action === 'join' && !member) return err(`You need to be in the ${t.in_club ? 'club' : 'room'} to join its tournament.`, 403);
    if (t.expires_a <= now()) return err('This room has ended.', 409);
  }
  if (action === 'join') {
    if (t.status !== 'joining') return err('This tournament has already started.', 409);
    // Everyone plays everyone, so it can't have two players where one has blocked the other.
    const { results: inIt } = await env.DB.prepare('SELECT user_id FROM tournament_players WHERE t_id = ?').bind(id).all();
    const apart = await blockedApart(env, user, inIt.map(p => p.user_id), 'You can’t join this tournament.');
    if (apart) return apart;
    // Counted while joining, so several people at the same moment can't go over the limit.
    await env.DB.prepare('INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM tournament_players WHERE t_id = ?1) < ?4' + STILL_JOINING).bind(id, user.id, now(), t.max_players).run();
    if (!(await env.DB.prepare('SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?').bind(id, user.id).first())) return (await loadTour(env, id))?.status === 'joining' ? err('This tournament is full.', 409) : err('This tournament has already started.', 409);
    await touchTour(env, t);
    return json(await tourView(env, t, user));
  }
  if (action === 'leave') {
    if (t.status !== 'joining') return err('You can only leave before the tournament starts.', 409);
    if (t.creator_id === user.id) return err('You made this tournament, so you can’t leave it. You can cancel it instead.', 400);
    const out = await env.DB.prepare('DELETE FROM tournament_players WHERE t_id = ?1 AND user_id = ?2' + STILL_JOINING).bind(id, user.id).run();
    if (!out.meta.changes && (await loadTour(env, id))?.status === 'playing') return err('You can only leave before the tournament starts.', 409);
    await touchTour(env, t);
    return json(await tourView(env, t, user));
  }
  if (!runsTour(t, user) && user.role !== 'admin') return err('Only the person who made the tournament can do that.', 403);
  if (action === 'start') {
    if (t.status !== 'joining') return err('The tournament has already started.', 409);
    const { results: pl } = await env.DB.prepare(PLAYERS_SQL).bind(id).all();
    if (pl.length < 3) return err('A tournament needs at least 3 players. Share the link with more friends.', 400);
    // Random order, so the person who joined first doesn't always get the same pairings.
    const ids = pl.map(p => p.user_id);
    shuffle(ids);
    // Someone may have blocked another player after both joined: those two get no game together.
    const apart = await blocksIn(env, id);
    const pairs = roundRobin(ids.length, !!t.double).filter(([, wi, bi]) => !apart.has(ids[wi] + ':' + ids[bi]));
    if (!pairs.length) return err('These players can’t be paired with each other.', 409);
    const ok = await beginTour(env, id, pl);
    if (ok.meta.changes !== 1) return (await loadTour(env, id))?.status === 'joining' ? err(PLAYERS_CHANGED, 409) : err('The tournament has already started.', 409);
    await addTourGames(env, t, pairs.map(([round, wi, bi]) => [round, ids[wi], ids[bi]]));
    await touchTour(env, t);
    return json(await tourView(env, await loadTour(env, id), user));
  }
  if (action === 'finish') {
    // Ends the tournament now. Games nobody has started are cancelled; games in progress can still be finished
    // but no longer count.
    if (t.status === 'finished') return json(await tourView(env, t, user));
    if (t.status === 'joining') {
      await deleteTour(env, id);
      await touchTour(env, t);
      return json({ deleted: true });
    }
    await endTour(env, t);
    return json(await tourView(env, await loadTour(env, id), user));
  }
  return err('Unknown action.', 400);
}
async function endTour(env, t) {
  await env.DB.batch([cancelUnplayed(env, t.id), env.DB.prepare("UPDATE tournaments SET status = 'finished', finished_at = ? WHERE id = ?").bind(now(), t.id)]);
  await touchTour(env, t);
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// Players of this tournament who can't meet, because one blocked the other: 'id:id', both ways round.
async function blocksIn(env, id) {
  await ensureSocialTables(env);
  const { results } = await env.DB.prepare('SELECT user_id, blocked_id FROM blocks WHERE user_id IN (SELECT user_id FROM tournament_players WHERE t_id = ?1) AND blocked_id IN (SELECT user_id FROM tournament_players WHERE t_id = ?1)').bind(id).all();
  return new Set(results.flatMap(x => [x.user_id + ':' + x.blocked_id, x.blocked_id + ':' + x.user_id]));
}
// Makes the games: [[round, white's id, black's id], ...]. Both seats are filled, and the clocks start with the first moves.
async function addTourGames(env, t, pairs) {
  const tm = now();
  await env.DB.batch(pairs.flatMap(([round, w, b]) => {
    const gid = newToken().slice(0, 10), fen = t.variant === 'chess960' ? chess960StartFen(Math.floor(Math.random() * 960)) : STD_FEN;
    return [env.DB.prepare(`INSERT INTO online_games (id, variant, start_fen, white_id, black_id, creator_id, status, base_ms, inc_ms, white_ms, black_ms, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`).bind(gid, t.variant, fen, w, b, t.creator_id, t.base_ms, t.inc_ms, t.base_ms, t.base_ms, tm, tm),
      env.DB.prepare('INSERT INTO tournament_games (game_id, t_id, round, white_id, black_id) VALUES (?, ?, ?, ?, ?)').bind(gid, t.id, round, w, b)];
  }));
}

// ------------------------------------------------------------ tournaments and team battles in rooms
// Room tournaments: anyone in a room can make one, for the people in that room. One at a time in each room.
//
// Team battles: one room against another. The person who made a room starts it and sends its link to someone who made
// another room. That person picks their room, which is how the other room agrees; nobody needs the other room's code.
// Then people join their own room's team, both sides press "ready", and the games are made. A win is a point for the
// team, a draw half a point each. Games not started by the end date are cancelled, so a battle always ends.
// Until the other room has agreed, someone with the link sees the room's name but not who is in it.
const TEAM_MIN = 2, TEAM_MAX = 10, BATTLE_WAIT_DAYS = 7;
const ROOM_BATTLE_SQL = `SELECT t.id FROM tournaments t JOIN team_battles b ON b.t_id = t.id WHERE (t.room_id = ?1 OR b.room_b = ?1)`;
async function roomTournament(env, r, user, b) {
  const name = cleanLine(b.name, 50) || `${r.name} tournament`, rude = tourNameProblem(name);
  if (rude) return err(rude);
  if (await env.DB.prepare("SELECT 1 FROM tournaments t WHERE t.room_id = ? AND t.status != 'finished' AND NOT EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id)").bind(r.id).first()) return err(`This ${word(r)} already has a tournament. Finish it first.`, 409);
  const { bad } = await makeTour(env, user, b, name, r.id);
  if (bad) return bad;
  await roomTouch(env, r.id).run();
  return null;
}
async function roomBattle(env, r, user, b) {
  if (r.creator_id !== user.id) return err(`Only the ${r.club ? 'club’s leader' : 'person who made the room'} can start a team battle.`, 403);
  if (await env.DB.prepare(ROOM_BATTLE_SQL + " AND t.status != 'finished'").bind(r.id).first()) return err(`This ${word(r)} already has a team battle.`, 409);
  const pick = (v, from, dflt) => from.includes(Number(v)) ? Number(v) : dflt;
  const minutes = Number(b.minutes) > 0 ? Math.max(1, Number(b.minutes)) : 10; // always with a clock, so that every game ends
  const { bad } = await makeTour(env, user, { ...b, minutes, double: false }, `${r.name} team battle`, r.id, id => [
    env.DB.prepare('INSERT INTO team_battles (t_id, name_a, games, days) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM tournaments WHERE id = ?1)').bind(id, r.name, pick(b.games, [1, 2, 3], 2), pick(b.days, [1, 3, 7, 14], 7)),
    env.DB.prepare('UPDATE tournament_players SET team = 0 WHERE t_id = ?').bind(id),
  ]);
  if (bad) return bad;
  await roomTouch(env, r.id).run();
  return null;
}
// Leaving a room (or being removed) also takes you out of its tournament or team, if that hasn't started.
const leaveRoomTours = (env, roomId, userId) => env.DB.prepare(`DELETE FROM tournament_players WHERE user_id = ?2 AND t_id IN (SELECT t.id FROM tournaments t LEFT JOIN team_battles b ON b.t_id = t.id
  WHERE t.status = 'joining' AND ((t.room_id = ?1 AND COALESCE(tournament_players.team, 0) = 0) OR (b.room_b = ?1 AND tournament_players.team = 1)))`).bind(roomId, userId);
// What a room shows: its latest tournament and team battle, and who won the ones before.
async function roomTours(env, r, user) {
  const [cups, bat] = await Promise.all([
    env.DB.prepare("SELECT t.id, t.name, t.finished_at FROM tournaments t WHERE t.room_id = ? AND NOT EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id) ORDER BY t.status = 'finished', t.created_at DESC LIMIT 6").bind(r.id).all(),
    env.DB.prepare(ROOM_BATTLE_SQL + " ORDER BY t.status = 'finished', t.created_at DESC LIMIT 1").bind(r.id).first(),
  ]);
  const short = v => { const { games, ...rest } = v, next = games.find(g => g.mine && g.status === 'active'); return { ...rest, total: games.length, over: games.filter(g => g.status !== 'active').length, next: next ? { id: next.id, against: next.white === user.username ? next.black : next.white } : null }; };
  const see = async id => { const t = id && await loadTour(env, id); return t ? short(await tourView(env, t, user)) : null; };
  const [first, ...before] = cups.results, ids = JSON.stringify(before.map(c => c.id));
  const [tournament, battle, pl, gm] = await Promise.all([see(first && first.id), see(bat && bat.id),
    before.length ? env.DB.prepare('SELECT p.t_id, p.user_id, u.username FROM tournament_players p JOIN users u ON u.id = p.user_id WHERE p.t_id IN (SELECT value FROM json_each(?))').bind(ids).all() : { results: [] },
    before.length ? env.DB.prepare(`SELECT g.t_id, g.white_id, g.black_id, o.status, o.result, ${LATE_SQL} FROM tournament_games g JOIN tournaments t ON t.id = g.t_id JOIN online_games o ON o.id = g.game_id WHERE g.t_id IN (SELECT value FROM json_each(?))`).bind(ids).all() : { results: [] },
  ]);
  const past = before.map(c => ({ id: c.id, name: c.name, t: c.finished_at,
    winners: tourStandings(pl.results.filter(p => p.t_id === c.id), gm.results.filter(g => g.t_id === c.id)).filter(p => p.rank === 1 && p.played).map(p => p.name) }));
  return { tournament, battle, past };
}
// What players whose accounts are gone had won for their team: its score stays as it was. gone: their teams. For accounts deleted before those were
// written down, it is the team their opponent wasn't in.
function goneScore(players, games, i, gone) {
  const teams = new Map(players.map(p => [p.user_id, p.team])), left = new Map(gone.map(g => [g.gone_id, g.team])); let n = 0;
  for (const g of games) {
    if (g.status !== 'finished' || !g.result || g.late) continue;
    for (const [id, other, won] of [[g.white_id, g.black_id, '1-0'], [g.black_id, g.white_id, '0-1']]) if (!teams.has(id) && (left.has(id) ? left.get(id) === i : teams.has(other) && teams.get(other) !== i)) n += g.result === won ? 1 : g.result === '1/2-1/2' ? 0.5 : 0;
  }
  return n;
}
const battleOwner = (t, user) => [t.owner_a === user.id, !!t.room_b && t.owner_b === user.id];
async function teamView(env, t0, user) {
  const { t, players, games } = await tourState(env, t0);
  const [inA, inB, who] = await Promise.all([inRoom(env, t.room_id, user.id), t.room_b ? inRoom(env, t.room_b, user.id) : false,
    env.DB.prepare('SELECT (SELECT username FROM users WHERE id = ?1) AS a, (SELECT username FROM users WHERE id = ?2) AS b').bind(t.owner_a || t.creator_id, t.owner_b || 0).first()]);
  const gone = (await env.DB.prepare('SELECT gone_id, team FROM team_gone WHERE t_id = ?').bind(t.id).all()).results;
  const S = tourStandings(players, games), me = players.find(p => p.user_id === user.id), owns = battleOwner(t, user);
  const team = i => {
    const ids = new Set(players.filter(p => p.team === i).map(p => p.user_id)), list = S.filter(p => ids.has(p.id));
    return { name: i ? t.name_b : t.name_a, owner: i ? who.b : who.a, yours: owns[i], member: i ? inB : inA, ready: !!(i ? t.ready_b : t.ready_a), score: list.reduce((n, p) => n + p.pts, 0) + goneScore(players, games, i, gone),
      players: list.map(({ id, sb, rank, ...p }) => p) };
  };
  const home = inA && t.room_name ? { id: t.room_id, name: t.name_a, club: !!t.in_club } : inB ? { id: t.room_b, name: t.name_b, club: !!t.in_club } : null;
  const mayChoose = t.status === 'joining' && !t.room_b;
  const choices = mayChoose ? (await env.DB.prepare('SELECT id, name FROM rooms WHERE creator_id = ? AND expires_at > ? AND id != ? AND (club IS NOT NULL) = ? ORDER BY created_at DESC').bind(user.id, now(), t.room_id, t.in_club).all()).results : [];
  const v = { id: t.id, battle: true, club: !!t.in_club, name: t.name, status: t.status, variant: t.variant, base: t.base_ms, inc: t.inc_ms, perPlayer: t.games, days: t.days, ends: t.ends_at, you: user.username,
    joined: !!me, myTeam: me ? me.team : null, room: home, waiting: mayChoose, choices, created: t.created_at, finished: t.finished_at, teamMin: TEAM_MIN, teamMax: TEAM_MAX,
    teams: [team(0), team(1)], games: tourGames(games, players, user) };
  if (!inA && !inB && !me && user.role !== 'admin') { v.outside = true; for (const x of v.teams) { x.size = x.players.length; x.players = []; } }
  return v;
}
async function teamAction(env, t, user, action, b) {
  const [ownA, ownB] = battleOwner(t, user), [inA, inB] = await Promise.all([inRoom(env, t.room_id, user.id), t.room_b ? inRoom(env, t.room_b, user.id) : false]);
  const w = t.in_club ? 'club' : 'room'; // clubs play clubs, and rooms play rooms
  const mine = await env.DB.prepare('SELECT team FROM tournament_players WHERE t_id = ? AND user_id = ?').bind(t.id, user.id).first();
  // Someone with only the link sees the invitation, and nothing once another room has taken it.
  if (!inA && !inB && !mine && user.role !== 'admin' && (t.status !== 'joining' || t.room_b)) return err(`This team battle is for the people in its two ${w}s.`, 403);
  const show = async () => json(await teamView(env, await loadTour(env, t.id), user));
  if (action === 'view') return show();
  if (action === 'finish') {
    if (!ownA && !ownB && user.role !== 'admin') return err(`Only the people who ${t.in_club ? 'lead the clubs' : 'made the rooms'} can do that.`, 403);
    if (t.status === 'joining') { await deleteTour(env, t.id); await touchTour(env, t); return json({ deleted: true }); }
    if (t.status === 'playing' && user.role !== 'admin') return err('A team battle can’t be stopped once it has started. It ends by itself.', 409);
    if (t.status === 'playing') await endTour(env, t);
    return show();
  }
  if (t.status !== 'joining') return err('This team battle has already started.', 409);
  if (action === 'leave') {
    const out = await env.DB.prepare('DELETE FROM tournament_players WHERE t_id = ?1 AND user_id = ?2' + STILL_JOINING).bind(t.id, user.id).run();
    if (!out.meta.changes && (await loadTour(env, t.id))?.status === 'playing') return err('This team battle has already started.', 409);
    await touchTour(env, t);
    return show();
  }
  if (t.expires_a <= now() || (t.room_b && t.expires_b <= now())) return err('One of the rooms has ended.', 409);
  if (action === 'accept') {
    if (t.room_b) return err(`Another ${w} has already said yes to this team battle.`, 409);
    const r = await env.DB.prepare('SELECT * FROM rooms WHERE id = ? AND creator_id = ? AND expires_at > ? AND (club IS NOT NULL) = ?').bind(String(b.room || ''), user.id, now(), t.in_club).first();
    if (!r || r.id === t.room_id) return err(`Choose one of the ${w}s you ${t.in_club ? 'lead' : 'made'}.`, 400);
    const apart = await blockedApart(env, user, [t.owner_a], 'You can’t join this team battle.');
    if (apart) return apart;
    if (await env.DB.prepare(ROOM_BATTLE_SQL + " AND t.status != 'finished'").bind(r.id).first()) return err(`That ${w} already has a team battle.`, 409);
    const ok = await env.DB.prepare('UPDATE team_battles SET room_b = ?, name_b = ? WHERE t_id = ? AND room_b IS NULL').bind(r.id, r.name, t.id).run();
    if (ok.meta.changes !== 1) return err(`Another ${w} has already said yes to this team battle.`, 409);
    await env.DB.batch([
      env.DB.prepare('UPDATE tournaments SET name = ? WHERE id = ?').bind(`${t.name_a} vs ${r.name}`, t.id),
      env.DB.prepare('INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at, team) VALUES (?, ?, ?, 1)').bind(t.id, user.id, now()), // they can step out again
    ]);
    await touchTour(env, { room_id: t.room_id, room_b: r.id });
    return show();
  }
  if (action === 'join') {
    // Someone in both rooms chooses which team to play for.
    const team = inA && inB ? (Number(b.team) === 1 ? 1 : 0) : inA ? 0 : inB ? 1 : null;
    if (team === null) return err(`You need to be in one of the two ${w}s to play.`, 403);
    await env.DB.prepare('INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at, team) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM tournament_players WHERE t_id = ?1 AND team = ?4) < ?5' + STILL_JOINING).bind(t.id, user.id, now(), team, TEAM_MAX).run();
    if (!(await env.DB.prepare('SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?').bind(t.id, user.id).first())) return (await loadTour(env, t.id))?.status !== 'joining' ? err('This team battle has already started.', 409) : err(`This team is full (${TEAM_MAX} players).`, 409);
    await touchTour(env, t);
    return show();
  }
  if (action === 'ready') {
    if (!ownA && !ownB) return err(`Only the ${t.in_club ? 'club’s leader' : 'person who made the room'} can do that.`, 403);
    if (!t.room_b) return err(`Wait until another ${w} has said yes.`, 409);
    const { results: pl } = await env.DB.prepare(PLAYERS_SQL).bind(t.id).all();
    const A = pl.filter(p => p.team === 0).map(p => p.user_id), B = pl.filter(p => p.team === 1).map(p => p.user_id);
    if ((ownA && A.length < TEAM_MIN) || (ownB && B.length < TEAM_MIN)) return err(`Each team needs at least ${TEAM_MIN} players.`, 409);
    // A team that was ready but has lost players has to say so again.
    await env.DB.prepare('UPDATE team_battles SET ready_a = (ready_a OR ?2) AND ?4, ready_b = (ready_b OR ?3) AND ?5 WHERE t_id = ?1').bind(t.id, ownA ? 1 : 0, ownB ? 1 : 0, A.length >= TEAM_MIN ? 1 : 0, B.length >= TEAM_MIN ? 1 : 0).run();
    const f = await env.DB.prepare('SELECT ready_a, ready_b FROM team_battles WHERE t_id = ?').bind(t.id).first();
    if (f.ready_a && f.ready_b) {
      const pairs = battlePairs(shuffle(A), shuffle(B), t.games, await blocksIn(env, t.id));
      if (!pairs.length) return err('These players can’t be paired with each other.', 409);
      const ok = await beginTour(env, t.id, pl);
      if (ok.meta.changes !== 1 && (await loadTour(env, t.id))?.status === 'joining') { // not ready after all, or there would be no button to try again with
        await env.DB.prepare('UPDATE team_battles SET ready_a = ready_a AND NOT ?2, ready_b = ready_b AND NOT ?3 WHERE t_id = ?1').bind(t.id, ownA ? 1 : 0, ownB ? 1 : 0).run();
        return err(PLAYERS_CHANGED, 409);
      }
      if (ok.meta.changes === 1) {
        await env.DB.prepare('UPDATE team_battles SET ends_at = ? WHERE t_id = ?').bind(now() + t.days * DAY, t.id).run();
        await addTourGames(env, t, pairs);
      }
    }
    await touchTour(env, t);
    return show();
  }
  return err('Unknown action.', 400);
}
// Everyone in the bigger team gets one game in each round; the smaller team's players share those games out.
// Opponents change from round to round. Two players who can't meet (a block) are kept apart by trying other orders;
// if that is impossible, their game is left out, which costs neither team a point.
function battlePairs(A, B, rounds, apart) {
  const n = Math.max(A.length, B.length);
  let best = null;
  for (let tries = 0; tries < 200 && (!best || best.lost); tries++) {
    if (tries) { shuffle(A); shuffle(B); }
    const out = [], whites = {}; let lost = 0;
    for (let r = 0; r < rounds; r++) for (let i = 0; i < n; i++) {
      const a = A[i % A.length], b = B[(i + r) % B.length];
      if (apart.has(a + ':' + b)) { lost++; continue; }
      // White goes to whoever has had it less so far; when level, it alternates.
      const wa = whites[a] || 0, wb = whites[b] || 0, aWhite = wa !== wb ? wa < wb : (i + r) % 2 === 0;
      whites[a] = wa + (aWhite ? 1 : -1); whites[b] = wb + (aWhite ? -1 : 1);
      out.push(aWhite ? [r + 1, a, b] : [r + 1, b, a]);
    }
    if (!best || lost < best.lost) best = { out, lost };
  }
  return best.out;
}
// Runs with the timed jobs, a few at a time: things that would otherwise wait for someone to open the page.
async function tourCleanup(env) {
  const t = now(), over = await env.DB.prepare(`${ARENA_SQL} WHERE t.status != 'finished' AND a.ends_at < ? LIMIT 1`).bind(t).first();
  if (over) await arenaState(env, over);
  // Tournaments of rooms that have ended, and team battles nobody answered or started. A tournament whose room was deleted while it was on has a month to finish.
  const { results } = await env.DB.prepare(`SELECT t.id, t.status, b.t_id AS battle FROM tournaments t LEFT JOIN team_battles b ON b.t_id = t.id LEFT JOIN rooms ra ON ra.id = t.room_id LEFT JOIN rooms rb ON rb.id = b.room_b
    WHERE t.room_id IS NOT NULL AND ((t.status = 'joining' AND (ra.expires_at < ?1 OR rb.expires_at < ?1 OR (b.t_id IS NOT NULL AND t.created_at < ?2)))
      OR (t.status = 'playing' AND ((b.t_id IS NULL AND (ra.expires_at < ?1 OR (ra.id IS NULL AND t.started_at < ?3))) OR b.ends_at < ?1))) LIMIT 5`).bind(t, t - BATTLE_WAIT_DAYS * DAY, t - ROOM_DAYS * DAY).all();
  for (const x of results) {
    const full = await loadTour(env, x.id);
    if (x.status === 'joining') { await deleteTour(env, x.id); await touchTour(env, full); }
    else if (x.battle) await tourState(env, full);
    else await endTour(env, full);
  }
}

// ------------------------------------------------------------ the holiday tournament
// One event for everybody, on the day an admin chooses on its page (/holiday). While it is on, players press a button and
// get a game with whoever is free, as many times as they like, so it works with 3 players as well as with 50.
// It is a tournaments row with a line in `arenas`, and it uses the same points and standings: win 1, draw ½.
const ARENA_MAX = 100, ARENA_CLOCKS = ['3+2', '5+0', '5+3', '10+0'], ARENA_MINUTES = [60, 90, 120, 180];
const ARENA_SEEN = 12000;     // the page asks every 3 seconds: a player not heard from for this long is not waiting any more
const ARENA_FIRST = 60000;    // how long each player has for their first move, before the game is called off
const ARENA_REMATCH = 20000;  // how long two players wait for somebody else before they play each other twice in a row
const ARENA_SQL = 'SELECT t.*, a.starts_at, a.ends_at FROM arenas a JOIN tournaments t ON t.id = a.t_id';
const arenaNoShow = (g, t) => g.status === 'active' && !g.turn_since && g.updated_at < t - ARENA_FIRST;
const cancelNoShow = async (env, gameId) => {
  await ensureTourTables(env);
  const r = await env.DB.prepare(`UPDATE online_games SET status = 'aborted', termination = 'Aborted', updated_at = ?1, ver = ver + 1 WHERE id = ?2 AND status = 'active' AND turn_since IS NULL AND updated_at < ?3
    AND EXISTS (SELECT 1 FROM tournament_games g JOIN arenas a ON a.t_id = g.t_id WHERE g.game_id = ?2)`).bind(now(), gameId, now() - ARENA_FIRST).run();
  return r.meta.changes > 0;
};
// The players and games, after anything time has decided: the start, games nobody came to, clocks that ran out, and the end.
async function arenaState(env, t) {
  const load = () => Promise.all([
    env.DB.prepare('SELECT p.user_id, u.username FROM tournament_players p JOIN users u ON u.id = p.user_id WHERE p.t_id = ? ORDER BY p.joined_at').bind(t.id).all(),
    env.DB.prepare(`SELECT g.game_id, g.white_id, g.black_id, o.status, o.result, o.moves, o.base_ms, o.white_ms, o.black_ms, o.turn_since, o.updated_at
      FROM tournament_games g JOIN online_games o ON o.id = g.game_id WHERE g.t_id = ? ORDER BY o.created_at`).bind(t.id).all(),
  ]);
  const tm = now();
  let [pl, gm] = await load(), changed = false;
  if (t.status !== 'finished' && t.starts_at <= tm) {
    if (t.status === 'joining') { await env.DB.prepare("UPDATE tournaments SET status = 'playing', started_at = ? WHERE id = ? AND status = 'joining'").bind(t.starts_at, t.id).run(); t = { ...t, status: 'playing' }; }
    for (const g of gm.results.filter(g => arenaNoShow(g, tm)).slice(0, 5)) changed = await cancelNoShow(env, g.game_id) || changed;
    for (const g of gm.results.filter(g => g.status === 'active' && g.turn_since && (c => c[c.turn] <= 0)(clocksNow(g, tm))).slice(0, 3)) {
      const full = await onlineLoad(env, g.game_id), c = clocksNow(full, now());
      if (full.status === 'active' && c[c.turn] <= 0) { await onlineTimeout(env, full, c.turn); changed = true; }
    }
    if (t.ends_at <= tm && gm.results.some(g => g.status === 'active' && !g.turn_since)) { await cancelUnplayed(env, t.id).run(); changed = true; }
    if (changed) [pl, gm] = await load();
    if (t.ends_at <= tm && gm.results.every(g => g.status !== 'active')) {
      await env.DB.batch([env.DB.prepare("UPDATE tournaments SET status = 'finished', finished_at = ? WHERE id = ? AND status = 'playing'").bind(tm, t.id), env.DB.prepare('DELETE FROM arena_waiting WHERE t_id = ?').bind(t.id)]);
      t = { ...t, status: 'finished' };
    }
  }
  return { t, players: pl.results, games: gm.results };
}
const arenaPhase = t => t.status === 'finished' ? 'done' : t.starts_at > now() ? 'soon' : t.ends_at > now() ? 'live' : 'ending';
const arenaGame = (env, tId, userId) => env.DB.prepare(`SELECT o.id FROM tournament_games g JOIN online_games o ON o.id = g.game_id
  WHERE g.t_id = ?1 AND (g.white_id = ?2 OR g.black_id = ?2) AND o.status = 'active' LIMIT 1`).bind(tId, userId).first();
// Which games this player may watch: the rules of watchAccess, for all of them at once.
async function arenaWatch(env, live, user, players) {
  if (!live.length) return () => false;
  await ensureSocialTables(env);
  const ids = JSON.stringify(live.flatMap(g => [g.white_id, g.black_id])), games = JSON.stringify(live.map(g => g.game_id)), all = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then(r => new Set(r.results.map(x => x.id)));
  const [off, apart, friends, shut] = await Promise.all([
    all('SELECT user_id AS id FROM watch_off WHERE user_id IN (SELECT value FROM json_each(?))', ids),
    all('SELECT CASE WHEN user_id = ?1 THEN blocked_id ELSE user_id END AS id FROM blocks WHERE user_id = ?1 OR blocked_id = ?1', user.id),
    all('SELECT CASE WHEN a_id = ?1 THEN b_id ELSE a_id END AS id FROM friends WHERE a_id = ?1 OR b_id = ?1', user.id),
    all('SELECT id FROM online_games WHERE no_watch != 0 AND id IN (SELECT value FROM json_each(?))', games),
  ]);
  const inside = players.some(p => p.user_id === user.id);
  return g => { const both = [g.white_id, g.black_id]; return both.includes(user.id) || (!shut.has(g.game_id) && !both.some(x => off.has(x) || apart.has(x)) && (inside || both.some(x => friends.has(x)))); };
}
async function arenaView(env, t0, user) {
  const you = user ? { name: user.username, admin: user.role === 'admin' } : null;
  if (!t0) return json({ phase: 'none', now: now(), you });
  const { t, players, games } = await arenaState(env, t0);
  if (user) Object.assign(you, { joined: players.some(p => p.user_id === user.id), game: ((await arenaGame(env, t.id, user.id)) || {}).id || null });
  const nm = Object.fromEntries(players.map(p => [p.user_id, p.username])), live = games.filter(g => g.status === 'active'), see = user ? await arenaWatch(env, live, user, players) : () => false;
  return json({ id: t.id, phase: arenaPhase(t), now: now(), starts: t.starts_at, ends: t.ends_at, base: t.base_ms, inc: t.inc_ms, you, players: players.map(p => p.username),
    standings: tourStandings(players, games).filter(p => p.played).map(({ name, rank, played, w, d, l, pts }) => ({ name, rank, played, w, d, l, pts })),
    playing: live.map(g => ({ id: g.game_id, watch: see(g), white: nm[g.white_id] || '?', black: nm[g.black_id] || '?', begun: !!g.turn_since })) });
}
// Looking for a game: called every few seconds while the player waits. Answers with the game once there is one.
async function arenaReady(env, t, user) {
  if (arenaPhase(t) !== 'live') return err(t.starts_at > now() ? 'The tournament hasn’t started yet.' : 'The time is up, so no new games start.', 409);
  const own = await arenaGame(env, t.id, user.id);
  if (own) return json({ game: own.id });
  await env.DB.prepare('INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM tournament_players WHERE t_id = ?1) < ?4').bind(t.id, user.id, now(), ARENA_MAX).run();
  if (!(await env.DB.prepare('SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?').bind(t.id, user.id).first())) return err('The tournament is full.', 409);
  const tm = now();
  await env.DB.prepare(`INSERT INTO arena_waiting (t_id, user_id, since, seen) VALUES (?1, ?2, ?3, ?3)
    ON CONFLICT (t_id, user_id) DO UPDATE SET since = CASE WHEN seen < ?4 THEN ?3 ELSE since END, seen = ?3`).bind(t.id, user.id, tm, tm - ARENA_SEEN).run();
  await ensureSocialTables(env);
  const { results: free } = await env.DB.prepare(`SELECT w.user_id AS id, w.since FROM arena_waiting w JOIN users u ON u.id = w.user_id AND u.disabled = 0 WHERE w.t_id = ?1 AND w.user_id != ?2 AND w.seen >= ?3
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ?2 AND b.blocked_id = w.user_id) OR (b.user_id = w.user_id AND b.blocked_id = ?2))`).bind(t.id, user.id, tm - ARENA_SEEN).all();
  if (!free.length) return json({ waiting: true });
  const { results: games } = await env.DB.prepare('SELECT g.white_id AS w, g.black_id AS b, o.status FROM tournament_games g JOIN online_games o ON o.id = g.game_id WHERE g.t_id = ? ORDER BY o.created_at').bind(t.id).all();
  // The person you have met least; if that is level, the one who has waited longest.
  const met = id => games.filter(g => (g.w === user.id && g.b === id) || (g.b === user.id && g.w === id));
  const last = games.filter(g => g.w === user.id || g.b === user.id).pop();
  const me = await env.DB.prepare('SELECT since FROM arena_waiting WHERE t_id = ? AND user_id = ?').bind(t.id, user.id).first();
  const patient = me && tm - me.since < ARENA_REMATCH && games.some(g => g.status === 'active');
  const other = free.filter(p => !(patient && last && (last.w === p.id || last.b === p.id))).sort((a, b) => met(a.id).length - met(b.id).length || a.since - b.since)[0];
  if (!other) return json({ waiting: true });
  // White goes to whoever has had it less; if that is level, they swap from their last game together.
  const whites = id => games.reduce((n, g) => n + (g.w === id) - (g.b === id), 0), before = met(other.id).pop();
  const diff = whites(user.id) - whites(other.id), white = diff ? diff < 0 : before ? before.b === user.id : Math.random() < 0.5;
  const [w, b] = white ? [user.id, other.id] : [other.id, user.id], id = newToken().slice(0, 10);
  // Many players may ask at the same moment: the game is only made if both are still waiting and neither has one.
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO online_games (id, variant, start_fen, white_id, black_id, creator_id, status, base_ms, inc_ms, white_ms, black_ms, created_at, updated_at)
      SELECT ?1, 'standard', ?2, ?3, ?4, ?3, 'active', ?5, ?6, ?5, ?5, ?7, ?7 WHERE (SELECT COUNT(*) FROM arena_waiting WHERE t_id = ?8 AND user_id IN (?3, ?4)) = 2
      AND NOT EXISTS (SELECT 1 FROM tournament_games g JOIN online_games o ON o.id = g.game_id WHERE g.t_id = ?8 AND o.status = 'active' AND (g.white_id IN (?3, ?4) OR g.black_id IN (?3, ?4)))`)
      .bind(id, STD_FEN, w, b, t.base_ms, t.inc_ms, tm, t.id),
    env.DB.prepare('INSERT INTO tournament_games (game_id, t_id, round, white_id, black_id) SELECT id, ?2, 1, white_id, black_id FROM online_games WHERE id = ?1').bind(id, t.id),
    env.DB.prepare('DELETE FROM arena_waiting WHERE t_id = ?2 AND user_id IN (SELECT white_id FROM online_games WHERE id = ?1 UNION SELECT black_id FROM online_games WHERE id = ?1)').bind(id, t.id),
  ]);
  const mine = await arenaGame(env, t.id, user.id);
  return json(mine ? { game: mine.id } : { waiting: true });
}
async function arenaAction(request, env, user, action) {
  await ensureTourTables(env);
  const asked = action === 'view' && new URL(request.url).searchParams.get('t');
  const load = () => asked ? env.DB.prepare(`${ARENA_SQL} WHERE t.id = ?`).bind(asked).first() : env.DB.prepare(`${ARENA_SQL} ORDER BY a.starts_at DESC LIMIT 1`).first();
  let t = await load();
  const show = async () => arenaView(env, await load(), user);
  if (action === 'view') return arenaView(env, t, user);
  if (!user) return err('Not logged in.', 401);
  const phase = t ? arenaPhase(t) : 'none';
  if (action === 'set') {
    if (user.role !== 'admin') return err('Only the owner of the site can do that.', 403);
    if (phase === 'live' || phase === 'ending') return err('The tournament is already on.', 409);
    const b = await readJson(request), at = Math.round(Number(b.at)), len = Number(b.minutes);
    if (!(at > now() - 60000 && at < now() + 370 * DAY)) return err('Choose a day and time that is still to come.');
    if (!ARENA_MINUTES.includes(len) || !ARENA_CLOCKS.includes(b.clock)) return err('Choose a length and a clock from the list.');
    const [m, inc] = b.clock.split('+').map(Number), id = phase === 'soon' ? t.id : newToken().slice(0, 10);
    await env.DB.batch(phase === 'soon' ? [
      env.DB.prepare('UPDATE tournaments SET base_ms = ?, inc_ms = ? WHERE id = ?').bind(m * 60000, inc * 1000, id),
      env.DB.prepare('UPDATE arenas SET starts_at = ?, ends_at = ? WHERE t_id = ?').bind(at, at + len * 60000, id),
    ] : [
      env.DB.prepare("INSERT INTO tournaments (id, name, creator_id, status, variant, base_ms, inc_ms, max_players, double, created_at) VALUES (?, 'Holiday tournament', ?, 'joining', 'standard', ?, ?, ?, 0, ?)").bind(id, user.id, m * 60000, inc * 1000, ARENA_MAX, now()),
      env.DB.prepare('INSERT INTO arenas (t_id, starts_at, ends_at) VALUES (?, ?, ?)').bind(id, at, at + len * 60000),
    ]);
    return show();
  }
  if (!t) return err('The day of the tournament isn’t chosen yet.', 409);
  if (action === 'stop') { // before the start this calls it off; during it, no new games start and the ones being played still count
    if (user.role !== 'admin') return err('Only the owner of the site can do that.', 403);
    if (phase === 'soon') { await deleteTour(env, t.id); await env.DB.prepare('DELETE FROM arenas WHERE t_id = ?').bind(t.id).run(); }
    else if (phase === 'live') await env.DB.prepare('UPDATE arenas SET ends_at = ? WHERE t_id = ?').bind(now(), t.id).run();
    return show();
  }
  if (action === 'ready') return arenaReady(env, t, user);
  if (action === 'rest') { await env.DB.prepare('DELETE FROM arena_waiting WHERE t_id = ? AND user_id = ?').bind(t.id, user.id).run(); return show(); }
  if (phase !== 'soon') return err('The tournament has already started.', 409);
  if (action === 'join') {
    await env.DB.prepare('INSERT OR IGNORE INTO tournament_players (t_id, user_id, joined_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM tournament_players WHERE t_id = ?1) < ?4').bind(t.id, user.id, now(), ARENA_MAX).run();
    if (!(await env.DB.prepare('SELECT 1 FROM tournament_players WHERE t_id = ? AND user_id = ?').bind(t.id, user.id).first())) return err('The tournament is full.', 409);
  } else await env.DB.prepare('DELETE FROM tournament_players WHERE t_id = ? AND user_id = ?').bind(t.id, user.id).run();
  return show();
}

// What strangers may read on a shared page. The page of the player's own browser sends all of this, so only words the site
// itself uses are shown; the player's own words follow the same rules as the chat. Other players are never named.
const ENDINGS = new Set(['Checkmate', 'Stalemate', 'Insufficient material', 'Threefold repetition', 'Fifty-move rule', 'Resignation', 'Time', 'Time out', 'Time out vs insufficient material',
  'Draw agreed', 'No moves left', 'Game over', 'Variant win', 'King reached the centre', 'Third check', 'King exploded', 'No pieces or moves left', 'All of White’s pieces captured', 'King reached the 8th rank']);
const OPENING_NAMES = new Set([...OPENINGS.map(o => o.name), 'Both boards']);
function publicEnding(t) {
  t = String(t || '');
  if (ENDINGS.has(t)) return t;
  const bug = t.match(/^(Checkmate|Stalemate) on board ([AB])\b/), late = t.match(/ran out of time on board ([AB])\b/); // Bughouse
  return bug ? `${bug[1]} on board ${bug[2]}` : late ? `Time out on board ${late[1]}` : t === 'You resigned' ? 'Resignation' : null;
}
const publicOpening = o => OPENING_NAMES.has(o) ? o : null;
const publicClock = c => /^\d{1,4}(\.\d{1,2})?(\+\d{1,3})?$/.test(c || '') ? c : null;
const publicWords = text => text && !roomTextProblem(text) ? text : null;
// A game that was taken off the site keeps a mark in place of its link, so it can't be shared again.
const SHARE_OFF = 'off:', shareToken = sh => sh && !sh.token.startsWith(SHARE_OFF) ? sh.token : null;
const SHARE_GONE = 'This game was taken off the site after a report, so it can’t be shared.';

// Reports of a shared game go to the admin page, like the ones about players and their puzzles.
async function reportShared(request, env, user, token) {
  const b = await readJson(request);
  await ensureExtraTables(env);
  const g = await env.DB.prepare('SELECT g.user_id, u.username, n.name FROM game_shares s JOIN games g ON g.id = s.game_id JOIN users u ON u.id = g.user_id LEFT JOIN game_names n ON n.game_id = g.id WHERE s.token = ?').bind(token).first();
  if (!g) return err('This link is not shared any more.', 404);
  if (g.user_id === user.id) return err('You can’t report your own game.');
  if (!REPORT_REASONS.includes(b.reason)) return err('Please choose a reason.');
  await ensureSocialTables(env);
  const t = now();
  const n = await env.DB.prepare("SELECT COALESCE(SUM(t > ?2), 0) AS today, COALESCE(SUM(done = 0 AND json_extract(context, '$.share') = ?3), 0) AS same FROM player_reports WHERE reporter_id = ?1").bind(user.id, t - DAY, token).first();
  if (n.same) return err('You already reported this game. It’s waiting to be looked at.', 409);
  if (n.today >= REPORTS_A_DAY) return err('You’ve sent a lot of reports today. Please try again tomorrow.', 429);
  await env.DB.prepare('INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note, context) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(t, user.id, g.user_id, g.username, b.reason, String(b.note || '').trim().slice(0, 500) || null, JSON.stringify({ share: token, title: g.name || 'Shared game' })).run();
  const no = b.block ? await blockPlayer(env, user, { id: g.user_id }) : null, blocked = !!b.block && !no;
  return json({ ok: true, blocked, reply: reportReply(b.reason, 'page', blocked) });
}

// Public: a shared game, for anyone with the link.
async function sharedGame(env, token) {
  await ensureExtraTables(env);
  if (!/^[A-Za-z0-9_-]{8,20}$/.test(token)) return err('Not found.', 404);
  const g = await env.DB.prepare(
    `SELECT g.id, g.variant, g.start_fen, g.moves, g.player_color, g.preset, g.result, g.termination, g.time_control, g.opening, g.created_at, g.extra, u.username, n.name
     FROM game_shares s JOIN games g ON g.id = s.game_id JOIN users u ON u.id = g.user_id AND u.disabled = 0 LEFT JOIN game_names n ON n.game_id = g.id WHERE s.token = ?`).bind(token).first();
  if (!g) return err('This link is not shared any more.', 404);
  g.moves = g.moves ? g.moves.split(' ') : [];
  g.notes = (await notesFor(env, g.id)).filter(n => publicWords(n.text));
  delete g.id;
  g.opponent = opponentOf(g.extra) ? 'Friend' : null; g.against = botNameOf(g.preset, g.extra, false); delete g.extra;
  g.name = publicWords(g.name); g.termination = publicEnding(g.termination); g.opening = publicOpening(g.opening); g.time_control = publicClock(g.time_control);
  return json({ game: g });
}
async function getGame(env, user, id) {
  const g = await env.DB.prepare('SELECT g.*, u.username FROM games g JOIN users u ON u.id = g.user_id WHERE g.id = ?').bind(parseInt(id, 10)).first();
  if (!g || (g.user_id !== user.id && user.role !== 'admin')) return err('Game not found.', 404);
  g.moves = g.moves ? g.moves.split(' ') : [];
  await ensureExtraTables(env);
  g.notes = await notesFor(env, g.id);
  const sh = await env.DB.prepare('SELECT token FROM game_shares WHERE game_id = ?').bind(g.id).first();
  g.share = shareToken(sh);
  g.mine = g.user_id === user.id;
  const nm = g.mine ? await env.DB.prepare('SELECT name FROM game_names WHERE game_id = ?').bind(g.id).first() : null;
  g.name = nm ? nm.name : null;
  return json({ game: g });
}
async function myStats(env, user) {
  const { results } = await env.DB.prepare(
    `SELECT variant, COUNT(*) AS games, SUM(result = 'win') AS wins, SUM(result = 'draw') AS draws, SUM(result = 'loss') AS losses
     FROM games WHERE user_id = ? GROUP BY variant ORDER BY games DESC`
  ).bind(user.id).all();
  const byLevel = await env.DB.prepare(
    `SELECT preset, COUNT(*) AS games, SUM(result = 'win') AS wins, SUM(result = 'draw') AS draws, SUM(result = 'loss') AS losses
     FROM games WHERE user_id = ? GROUP BY preset ORDER BY games DESC`
  ).bind(user.id).all();
  const { pro } = await planOf(env, user);
  return json({ byVariant: results, byLevel: byLevel.results, rating: await userRating(env, user.id), variantRatings: ratingsFor(pro, await variantRatings(env, user.id)), moves: movesFor(pro, await brilliantTotals(env, user.id)) });
}
// Admin accounts are left off the leaderboards (the admin page asks for everyone with ?all=1).
async function leaderboard(env, everyone = false) {
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.username, COUNT(g.id) AS games, COALESCE(SUM(g.result = 'win'), 0) AS wins,
            COALESCE(SUM(g.result = 'draw'), 0) AS draws, COALESCE(SUM(g.result = 'loss'), 0) AS losses, MAX(g.created_at) AS last_game
     FROM users u LEFT JOIN games g ON g.user_id = u.id AND (?1 OR ${NOT_PAST}) WHERE u.disabled = 0 AND (?1 OR u.role != 'admin')
     GROUP BY u.id ORDER BY (COALESCE(SUM(g.result = 'win'), 0) + 0.5 * COALESCE(SUM(g.result = 'draw'), 0)) DESC, games DESC`
  ).bind(everyone ? 1 : 0).all();
  const rated = await env.DB.prepare(RATED_SQL + ' ORDER BY user_id, created_at, id').all();
  const byUser = new Map();
  for (const g of rated.results) { if (!byUser.has(g.user_id)) byUser.set(g.user_id, []); byUser.get(g.user_id).push(g); }
  for (const p of results) {
    const r = byUser.has(p.id) ? ratingFrom(byUser.get(p.id)) : null;
    p.rating = r && r.games ? r.rating : null; p.rated_games = r ? r.games : 0; p.provisional = r ? r.provisional : true;
  }
  results.sort((a, b) => (b.rating != null) - (a.rating != null) || (b.rating || 0) - (a.rating || 0));
  return json({ players: results.slice(0, 200) }); // cut only now: by wins alone, a strong player with few games would be missing
}


// ------------------------------------------------------------ API: games database (imported master/online games)
const DB_HOSTS = ['lichess.org', 'api.chess.com'];
async function dbMeta(env) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS count, COALESCE(MAX(id), 0) AS maxId FROM db_games').first();
  const { results } = await env.DB.prepare(
    'SELECT source, source_ref, COUNT(*) AS n, MIN(year) AS y1, MAX(year) AS y2 FROM db_games GROUP BY source, source_ref ORDER BY source, source_ref'
  ).all();
  return json({ count: row.count, maxId: row.maxId, sources: results });
}
async function dbList(env, url) {
  const after = parseInt(url.searchParams.get('after') || '0', 10) || 0;
  const limit = Math.min(1000, Math.max(1, parseInt(url.searchParams.get('limit') || '1000', 10) || 1000));
  const { results } = await env.DB.prepare(
    `SELECT id, white AS w, black AS b, white_elo AS we, black_elo AS be, result AS r, year AS y, event AS ev, eco, opening AS op, source AS src, moves AS mv
     FROM db_games WHERE id > ? ORDER BY id LIMIT ?`
  ).bind(after, limit).all();
  return json({ games: results });
}
async function dbGet(env, id) {
  const g = await env.DB.prepare('SELECT * FROM db_games WHERE id = ?').bind(parseInt(id, 10)).first();
  return g ? json({ game: g }) : err('Game not found.', 404);
}
async function dbImport(request, env) {
  const b = await readJson(request);
  if (!Array.isArray(b.games) || b.games.length > 50) return err('Send up to 50 games at a time.');
  const t = now();
  const stmts = [];
  for (const g of b.games) {
    if (!g || typeof g.moves !== 'string' || !g.moves.trim() || g.moves.length > 6000) continue;
    const year = parseInt(g.year, 10);
    stmts.push(env.DB.prepare(
      `INSERT OR IGNORE INTO db_games (source, source_ref, white, black, white_elo, black_elo, result, date, year, event, site, eco, opening, moves, ply, dedupe, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(str(g.source, 20) || 'pgn', str(g.source_ref, 120), str(g.white, 80), str(g.black, 80),
      parseInt(g.white_elo, 10) || null, parseInt(g.black_elo, 10) || null, ['1-0', '0-1', '1/2-1/2'].includes(g.result) ? g.result : '*',
      str(g.date, 12), year > 0 && year < 3000 ? year : null, str(g.event, 120), str(g.site, 160), str(g.eco, 4), str(g.opening, 120),
      g.moves.trim(), g.moves.trim().split(' ').length, str(g.dedupe, 200), t));
  }
  if (!stmts.length) return json({ ok: true, added: 0 });
  const res = await env.DB.batch(stmts);
  const added = res.reduce((n, r) => n + ((r.meta && r.meta.changes) || 0), 0);
  return json({ ok: true, added, skipped: stmts.length - added });
}
async function dbDelete(request, env) {
  const b = await readJson(request);
  if (!b.source) return err('Missing source.');
  const res = b.source_ref == null
    ? await env.DB.prepare('DELETE FROM db_games WHERE source = ? AND source_ref IS NULL').bind(String(b.source)).run()
    : await env.DB.prepare('DELETE FROM db_games WHERE source = ? AND source_ref = ?').bind(String(b.source), String(b.source_ref)).run();
  return json({ ok: true, deleted: res.meta.changes });
}
// ---------------------------------------------------------------- top events, added automatically
// Every few hours (a Cloudflare cron trigger) the site asks Lichess for the chess events it is broadcasting
// and copies the finished games of the important ones into the games database, with both players' Elo.
// "Important" = Lichess's top tier (5), or anything named like a World Championship, Candidates,
// World Cup or Olympiad. Games still being played are skipped and picked up on a later run.
const REMINDER_CRON = '7,17,27,37,47,57 12 * * *'; // 17:37–18:27 India time (must match wrangler.jsonc)
const LICHESS_UA = { 'user-agent': 'CheckBlitz (checkblitz.com) top-event import' };
const BIG_EVENT = /world (chess )?championship|candidates|world cup|olympiad/i;
function importantTour(t) {
  if (!t || !t.name || /by lichess/i.test(t.name)) return false;     // Lichess's own online shows
  return (t.tier || 0) >= 5 || BIG_EVENT.test(t.name);
}
function broadcastRows(pgnText, tourName) {
  const rows = [];
  for (const game of parsePgn(pgnText)) {
    const h = game.headers;
    const result = h.get('Result');
    if (!['1-0', '0-1', '1/2-1/2'].includes(result)) continue;            // still being played
    if (h.get('FEN') || !['standard', 'chess'].includes((h.get('Variant') || 'standard').toLowerCase())) continue;
    const start = startingPosition(h); if (start.isErr) continue;
    const pos = start.value, sans = [];
    for (const node of game.moves.mainline()) { const m = parseSan(pos, node.san); if (!m) break; sans.push(makeSan(pos, m)); pos.play(m); }
    if (sans.length < 2) continue;
    const date = (h.get('Date') || h.get('UTCDate') || '').replace(/\?/g, '').replace(/\.+$/, '');
    const white = h.get('White') || '', black = h.get('Black') || '', round = h.get('Round') || '';
    const year = parseInt(date.slice(0, 4), 10);
    rows.push({
      ref: tourName, white, black, we: parseInt(h.get('WhiteElo'), 10) || null, be: parseInt(h.get('BlackElo'), 10) || null, result, date,
      year: year > 0 ? year : null, event: (h.get('Event') || tourName) + (round ? ` · Round ${round}` : ''),
      site: h.get('GameURL') || h.get('Site') || null, eco: h.get('ECO') || null, opening: h.get('Opening') || null, moves: sans.join(' '),
      dedupe: [white, black, date, round, sans.slice(0, 40).join(' ')].join('|').slice(0, 200),
    });
  }
  return rows;
}
async function importTopEvents(env) {
  const tours = new Map();
  for (const page of [1, 2]) {
    const r = await fetch(`https://lichess.org/api/broadcast/top?page=${page}`, { headers: { ...LICHESS_UA, accept: 'application/json' } });
    if (!r.ok) break;
    const d = await r.json();
    const list = [...(page === 1 ? d.active || [] : []), ...((d.past && d.past.currentPageResults) || [])];
    for (const b of list) if (importantTour(b.tour)) tours.set(b.tour.id, b.tour.name);
  }
  let added = 0; const done = [];
  for (const [id, name] of [...tours].slice(0, 20)) {
    const r = await fetch(`https://lichess.org/api/broadcast/${id}.pgn`, { headers: LICHESS_UA });
    if (!r.ok) continue;
    const rows = broadcastRows(await r.text(), name);
    const t = now();
    for (let i = 0; i < rows.length; i += 50) {
      const res = await env.DB.batch(rows.slice(i, i + 50).map(g => env.DB.prepare(
        `INSERT OR IGNORE INTO db_games (source, source_ref, white, black, white_elo, black_elo, result, date, year, event, site, eco, opening, moves, ply, dedupe, created_at)
         VALUES ('broadcast', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(str(g.ref, 120), str(g.white, 80), str(g.black, 80), g.we, g.be, g.result, str(g.date, 12), g.year, str(g.event, 120), str(g.site, 160),
        str(g.eco, 4), str(g.opening, 120), g.moves, g.moves.split(' ').length, g.dedupe, t)));
      added += res.reduce((n, x) => n + ((x.meta && x.meta.changes) || 0), 0);
    }
    done.push({ event: name, finished: rows.length });
  }
  return { added, events: done };
}
// Admin-only pass-through to Lichess / Chess.com public endpoints (avoids browser cross-site limits).
async function dbProxy(env, url) {
  let target;
  try { target = new URL(url.searchParams.get('url') || ''); } catch (e) { return err('Bad address.'); }
  if (target.protocol !== 'https:' || !DB_HOSTS.includes(target.hostname)) return err('Only Lichess and Chess.com addresses are allowed.');
  const accept = target.hostname === 'lichess.org' ? 'application/x-chess-pgn' : 'application/json';
  const r = await fetch(target.toString(), { headers: { 'user-agent': 'CheckBlitz chess site (games database import)', accept } });
  return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/plain', 'cache-control': 'no-store' } });
}

// Endgame tablebase: every position with up to 7 pieces is solved (Syzygy 7-piece tables, 18.4 TB),
// looked up on the free public tablebase server. Results never change, so they are cached for a month.
const TB_FEN_RE = /^[1-8pnbrqkPNBRQK\/]{15,72} [wb] - (-|[a-h][36]) \d+ \d+$/;
async function tablebase(env, url) {
  const fen = String(url.searchParams.get('fen') || '').trim().replace(/_/g, ' ');
  if (!TB_FEN_RE.test(fen)) return err('Bad position (castling rights are not allowed in tablebase positions).');
  const pieces = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  if (pieces > 7) return err('The tablebase covers positions with at most 7 pieces (kings included).');
  const base = env.TB_UPSTREAM || 'https://tablebase.lichess.ovh';
  const target = `${base}/standard?fen=${encodeURIComponent(fen)}`;
  const cache = caches.default;
  const key = new Request('https://tablebase.cache/standard?fen=' + encodeURIComponent(fen));
  let r = await cache.match(key);
  if (!r) {
    let up;
    try { up = await fetch(target, { headers: { accept: 'application/json', 'user-agent': 'CheckBlitz chess site' } }); }
    catch (e) { return err('The tablebase server could not be reached. Try again in a moment.', 502); }
    if (up.status === 429) return err('The tablebase is busy. Try again in a few seconds.', 503);
    if (up.status === 404) return err('This position is not in the tablebase.', 404);
    if (!up.ok) return err(`Tablebase error (${up.status}).`, 502);
    r = new Response(await up.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=2592000' } });
    await cache.put(key, r.clone());
  }
  return new Response(r.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

// Lichess opening explorer (Masters = OTB games of 2200+ players since 1952; Lichess = all rated Lichess games).
// Needs a Lichess personal API token saved as the Worker secret LICHESS_TOKEN.
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
async function lichessExplorer(env, url) {
  const db = url.searchParams.get('db') === 'lichess' ? 'lichess' : 'masters';
  const play = (url.searchParams.get('play') || '').split(',').filter(Boolean);
  if (play.length > 80 || !play.every(m => UCI_RE.test(m))) return err('Bad moves.');
  if (!env.LICHESS_TOKEN) return json({ needToken: true }, 503);
  const q = new URLSearchParams({ play: play.join(','), moves: '15' });
  if (db === 'masters') q.set('topGames', '15');
  else { q.set('topGames', '4'); q.set('recentGames', '4'); q.set('variant', 'standard'); }
  const target = `https://explorer.lichess.org/${db}?${q}`;
  const cache = caches.default;
  const key = new Request(target);
  let r = await cache.match(key);
  if (!r) {
    const up = await fetch(target, { headers: { authorization: 'Bearer ' + env.LICHESS_TOKEN, accept: 'application/json', 'user-agent': 'CheckBlitz chess site' } });
    if (up.status === 401 || up.status === 403) return json({ badToken: true }, 503);
    if (up.status === 429) return err('Lichess is busy right now (too many requests). Try again in a minute.', 503);
    if (!up.ok) return err(`Lichess explorer error (${up.status}).`, 502);
    r = new Response(await up.text(), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${db === 'masters' ? 86400 : 3600}` } });
    await cache.put(key, r.clone());
  }
  return new Response(r.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
async function lichessGamePgn(env, url) {
  const db = url.searchParams.get('db') === 'lichess' ? 'lichess' : 'masters';
  const id = url.searchParams.get('id') || '';
  if (!/^[A-Za-z0-9]{8}$/.test(id)) return err('Bad game id.');
  const target = db === 'masters' ? `https://explorer.lichess.org/masters/pgn/${id}` : `https://lichess.org/game/export/${id}?clocks=false&evals=false`;
  const headers = { accept: 'application/x-chess-pgn', 'user-agent': 'CheckBlitz chess site' };
  if (env.LICHESS_TOKEN) headers.authorization = 'Bearer ' + env.LICHESS_TOKEN;
  const up = await fetch(target, { headers });
  if (!up.ok) return err(up.status === 404 ? 'Game not found on Lichess.' : `Lichess error (${up.status}).`, up.status === 404 ? 404 : 502);
  return new Response(await up.text(), { headers: { 'content-type': 'application/x-chess-pgn; charset=utf-8', 'cache-control': 'no-store' } });
}

// ------------------------------------------------------------ API: puzzles (Lichess puzzle set, CC0)
async function puzzleStats(env, user) {
  let st = await env.DB.prepare('SELECT * FROM puzzle_stats WHERE user_id = ?').bind(user.id).first();
  if (!st) {
    await env.DB.prepare('INSERT OR IGNORE INTO puzzle_stats (user_id, updated_at) VALUES (?, ?)').bind(user.id, now()).run();
    st = await env.DB.prepare('SELECT * FROM puzzle_stats WHERE user_id = ?').bind(user.id).first();
  }
  return st;
}
async function puzzlesMe(env, user) {
  const st = await puzzleStats(env, user);
  const { results } = await env.DB.prepare('SELECT puzzle_id AS id, ok FROM puzzle_attempts WHERE user_id = ? ORDER BY id DESC LIMIT 400').bind(user.id).all();
  await ensureSurvival(env);
  const sv = await env.DB.prepare('SELECT best FROM puzzle_survival WHERE user_id = ?').bind(user.id).first();
  return json({ stats: { ...st, rating: Math.round(st.rating), survival_best: sv ? sv.best : 0 }, recent: results });
}
const puzzleBand = r => Math.min(2900, Math.max(400, Math.floor(r / 100) * 100));
async function findPuzzle(env, request, id, band) {
  const file = new URL(`/data/puzzles/r${String(band).padStart(4, '0')}.json`, request.url);
  const r = await env.ASSETS.fetch(new Request(file));
  if (!r.ok) return null;
  const list = await r.json();
  return list.find(p => p[0] === id) || null;
}
async function puzzlesResult(request, env, user) {
  const b = await readJson(request);
  const id = String(b.id || '');
  if (!/^[A-Za-z0-9]{5,8}$/.test(id)) return err('Bad puzzle.');
  const pz = await findPuzzle(env, request, id, puzzleBand(parseInt(b.band, 10) || 0));
  if (!pz) return err('Unknown puzzle.');
  const ok = b.ok ? 1 : 0;
  const st = await puzzleStats(env, user);
  const seen = await env.DB.prepare('SELECT 1 FROM puzzle_attempts WHERE user_id = ? AND puzzle_id = ? LIMIT 1').bind(user.id, id).first();
  if (seen) {
    // Repeats are practice: no rating change.
    return json({ rated: false, rating: Math.round(st.rating), delta: 0 });
  }
  const q = await useQuota(env, user, 'puzzle', id, false, usedAt(b.late));
  if (!q.ok) return limitErr('puzzle', q);
  const K = st.played < 20 ? 60 : st.played < 60 ? 32 : 20;
  const expected = 1 / (1 + Math.pow(10, (pz[3] - st.rating) / 400));
  const change = K * (ok - expected), rating = Math.max(100, Math.min(3500, st.rating + change));
  // Once, also when two open tabs send the same result at the same moment: only the one that got the row in changes the rating.
  const row = await env.DB.prepare('INSERT INTO puzzle_attempts (user_id, puzzle_id, ok, rating_after, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM puzzle_attempts WHERE user_id = ?1 AND puzzle_id = ?2)')
    .bind(user.id, id, ok, Math.round(rating), now()).run();
  if (!row.meta.changes) return json({ rated: false, rating: Math.round(st.rating), delta: 0 });
  // Counted on what is there now: another puzzle may have been finished in another tab at the same moment.
  const { streak } = await env.DB.prepare(`UPDATE puzzle_stats SET rating = MAX(100, MIN(3500, rating + ?1)), played = played + 1, solved = solved + ?2, streak = (streak + 1) * ?2,
    best_streak = MAX(best_streak, (streak + 1) * ?2), updated_at = ?3 WHERE user_id = ?4 RETURNING streak`).bind(change, ok, now(), user.id).first();
  await markLate(env, 'puzzle', row.meta.last_row_id, endedAt(b.late));
  // Keep a solved/played count per theme (fork, pin, ...) so lessons can show where you're weak.
  try {
    await ensureThemeStats(env);
    const themes = String(pz[4] || '').split(' ').filter(t => /^[A-Za-z0-9]{2,30}$/.test(t)).slice(0, 12);
    if (themes.length) await env.DB.batch(themes.map(t => env.DB.prepare(
      'INSERT INTO puzzle_theme_stats (user_id, theme, played, solved) VALUES (?, ?, 1, ?) ON CONFLICT(user_id, theme) DO UPDATE SET played = played + 1, solved = solved + excluded.solved'
    ).bind(user.id, t, ok)));
  } catch (e) {}
  return json({ rated: true, rating: Math.round(rating), delta: Math.round(rating) - Math.round(st.rating), streak });
}
let themeStatsReady = false;
async function ensureThemeStats(env) {
  if (themeStatsReady) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS puzzle_theme_stats (user_id INTEGER NOT NULL, theme TEXT NOT NULL, played INTEGER NOT NULL DEFAULT 0, solved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, theme))').run();
  themeStatsReady = true;
}
async function puzzlesThemes(env, user) {
  await ensureThemeStats(env);
  const st = await puzzleStats(env, user);
  const { results } = await env.DB.prepare('SELECT theme, played, solved FROM puzzle_theme_stats WHERE user_id = ?').bind(user.id).all();
  const themes = {};
  for (const r of results) themes[r.theme] = { played: r.played, solved: r.solved };
  return json({ overall: { played: st.played, solved: st.solved }, themes });
}
// Scores nobody can reach are left out, so a made-up one doesn't stand at the top of the leaderboard.
const SPRINT_TOP = { rush3_best: 120, rush5_best: 200 }, SURVIVAL_TOP = 200;
const possible = (v, top) => { const n = parseInt(v, 10) || 0; return n > 0 && n <= top ? n : 0; };
async function puzzlesRush(request, env, user) {
  const b = await readJson(request);
  const col = String(b.mode) === '5' ? 'rush5_best' : 'rush3_best', score = possible(b.score, SPRINT_TOP[col]);
  await puzzleStats(env, user);
  await env.DB.prepare(`UPDATE puzzle_stats SET ${col} = MAX(${col}, ?), updated_at = ? WHERE user_id = ?`).bind(score, now(), user.id).run();
  const st = await env.DB.prepare('SELECT rush3_best, rush5_best FROM puzzle_stats WHERE user_id = ?').bind(user.id).first();
  return json({ best: st[col], stats: st });
}
// Puzzle Survival: each player's best run.
let survivalReady = false;
async function ensureSurvival(env) {
  if (survivalReady) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS puzzle_survival (user_id INTEGER PRIMARY KEY, best INTEGER NOT NULL, updated_at INTEGER NOT NULL)').run();
  survivalReady = true;
}
async function puzzlesSurvival(request, env, user) {
  const b = await readJson(request);
  const score = possible(b.score, SURVIVAL_TOP);
  await ensureSurvival(env);
  await env.DB.prepare(`INSERT INTO puzzle_survival (user_id, best, updated_at) VALUES (?, ?, ?)
    ON CONFLICT (user_id) DO UPDATE SET best = excluded.best, updated_at = excluded.updated_at WHERE excluded.best > best`).bind(user.id, score, now()).run();
  return json(await env.DB.prepare('SELECT best FROM puzzle_survival WHERE user_id = ?').bind(user.id).first());
}
async function puzzlesLeaderboard(env) {
  await ensureSurvival(env);
  const { results } = await env.DB.prepare(
    `SELECT u.username, ROUND(p.rating) AS rating, p.played, p.solved, p.best_streak, p.rush3_best, p.rush5_best, COALESCE(s.best, 0) AS survival_best
     FROM puzzle_stats p JOIN users u ON u.id = p.user_id LEFT JOIN puzzle_survival s ON s.user_id = p.user_id WHERE u.role != 'admin' AND u.disabled = 0 AND (p.played > 0 OR p.rush3_best > 0 OR p.rush5_best > 0 OR s.best > 0)
     ORDER BY p.rating DESC LIMIT 100`).all();
  return json({ players: results });
}

// ------------------------------------------------------------ API: learn from your mistakes
// Mistakes and blunders found by game review become cards that come back after a day, a week and a month (mistake-cards.js).
// Days are the player's own calendar days, sent by the page: a card is due when its day has come, at any hour.
// data.day is the day a card was last answered.
const MISTAKES_MAX = 600;
let mistakesTable = false;
async function ensureMistakes(env) {
  if (mistakesTable) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS mistakes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, pos_key TEXT NOT NULL,
      data TEXT NOT NULL, box INTEGER NOT NULL DEFAULT 0, due_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, solved INTEGER NOT NULL DEFAULT 0,
      repeats INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, UNIQUE (user_id, pos_key))`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_mistakes_due ON mistakes(user_id, due_at)'),
  ]);
  mistakesTable = true;
}
const cardDay = key => validDay(key) ? key : indiaDay(now());
const dueBefore = today => (dayNum(today) + 1) * DAY;
// How many cards the player still gets today, and all that are due.
async function cardsLeft(env, user, today) {
  const c = await env.DB.prepare(`SELECT COALESCE(SUM(box < ${LEARNED} AND due_at < ?), 0) AS due, COALESCE(SUM(json_extract(data, '$.day') = ?), 0) AS done FROM mistakes WHERE user_id = ?`)
    .bind(dueBefore(today), today, user.id).first();
  return { due: c.due, today: Math.min(c.due, Math.max(0, CARDS_A_DAY - c.done)) };
}
// The next cards: those already under way first, then mistakes made more than once, then the newest.
async function dueCards(env, user, today, n) {
  if (n < 1) return [];
  const { results } = await env.DB.prepare(`SELECT id, data, box, tries, solved, repeats FROM mistakes WHERE user_id = ? AND due_at < ? AND box < ${LEARNED}
    ORDER BY tries > 0 DESC, CASE WHEN tries > 0 THEN due_at END, repeats DESC, created_at DESC, id LIMIT ?`).bind(user.id, dueBefore(today), n).all();
  return results.map(cardOf);
}
function cardOf(r) {
  const { alt, ...d } = JSON.parse(r.data); // alt: cards saved before there could be several
  return { ...d, alts: d.alts || (alt ? [alt] : []), id: r.id, box: r.box, tries: r.tries, solved: r.solved, repeats: r.repeats };
}
const MUCI_RE = /^[a-h][1-8][a-h][1-8][qrbnk]?$/;
const FEN_RE = /^[1-8pnbrqkPNBRQK\/]{15,90} [wb] [-A-Ha-hKQkq]{1,6} (-|[a-h][36])( \d+ \d+)?$/;
function cleanMistake(m, game) {
  if (!m || typeof m !== 'object') return null;
  const fen = String(m.fen || '').trim();
  if (!FEN_RE.test(fen)) return null;
  const moves = Array.isArray(m.moves) ? m.moves.map(String) : [];
  if (moves.length < 1 || moves.length > 12 || !moves.every(u => MUCI_RE.test(u))) return null;
  const setup = m.setup == null ? null : String(m.setup);
  if (setup !== null && !MUCI_RE.test(setup)) return null;
  const alt = m.alt == null ? null : String(m.alt);
  if (alt !== null && !MUCI_RE.test(alt)) return null;
  const alts = (Array.isArray(m.alts) ? m.alts : []).slice(0, 3).map(String);
  if (!alts.every(u => MUCI_RE.test(u))) return null;
  const posKey = String(m.posKey || '').trim();
  if (!FEN_RE.test(posKey + ' 0 1') && !FEN_RE.test(posKey)) return null;
  const txt = (v, n) => (v == null ? null : String(v).slice(0, n));
  const data = {
    fen, setup, moves, alts: alt ? [alt, ...alts] : alts,
    played: txt(m.played, 6), playedSan: txt(m.playedSan, 12), bestSan: txt(m.bestSan, 12),
    cls: m.cls === 'blunder' ? 'blunder' : 'mistake', loss: Math.max(0, Math.min(100, Math.round(+m.loss || 0))),
    moveNo: Math.max(1, Math.min(999, parseInt(m.moveNo, 10) || 1)), color: m.color === 'black' ? 'black' : 'white',
    label: txt(m.label, 120), game, date: Math.max(0, parseInt(m.date, 10) || now()), variant: txt(m.variant, 24),
  };
  return { posKey: posKey.split(' ').slice(0, 4).join(' '), data: JSON.stringify(data) };
}
async function mistakesSave(request, env, user) {
  await ensureMistakes(env);
  const b = await readJson(request);
  const game = typeof b.game === 'string' ? b.game.slice(0, 24) : undefined; // which game was reviewed
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 40).map(m => cleanMistake(m, game)).filter(Boolean);
  if (!items.length) return json({ added: 0, repeated: 0, total: await mistakesCount(env, user) });
  const total0 = await mistakesCount(env, user), due = dueBefore(cardDay(b.today)); // the first time is tomorrow
  let added = 0, repeated = 0;
  for (const it of items) {
    const ex = await env.DB.prepare('SELECT id, data FROM mistakes WHERE user_id = ? AND pos_key = ?').bind(user.id, it.posKey).first();
    const old = ex && JSON.parse(ex.data), games = old ? (old.games || [old.game]).filter(Boolean) : [];
    if (ex && game && games.includes(game)) continue; // the same game reviewed again: what was practised stays
    if (ex) {
      // The same mistake again in a new game: back to the start of the queue.
      await env.DB.prepare('UPDATE mistakes SET data = ?, box = 0, due_at = ?, repeats = repeats + 1 WHERE id = ?').bind(JSON.stringify({ ...JSON.parse(it.data), games: [...games, game].filter(Boolean).slice(-20) }), due, ex.id).run();
      repeated++;
    } else if (total0 + added < MISTAKES_MAX) {
      await env.DB.prepare('INSERT INTO mistakes (user_id, pos_key, data, box, due_at, created_at) VALUES (?, ?, ?, 0, ?, ?)').bind(user.id, it.posKey, it.data, due, now()).run();
      added++;
    }
  }
  return json({ added, repeated, total: total0 + added });
}
async function mistakesCount(env, user) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM mistakes WHERE user_id = ?').bind(user.id).first();
  return r ? r.n : 0;
}
// ?today=2026-12-25: the player's day. &more=1: another set, for a player who asks for it after today's cards.
async function mistakesList(env, user, q) {
  if (!(await planOf(env, user)).pro) return json({ error: 'Your mistakes as puzzles is a Pro feature.', pro_only: true }, 402);
  await ensureMistakes(env);
  const today = cardDay(q.get('today')), left = await cardsLeft(env, user, today);
  const c = await env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(box >= ${LEARNED}), 0) AS learned, MIN(CASE WHEN box < ${LEARNED} AND due_at >= ? THEN due_at END) AS next
    FROM mistakes WHERE user_id = ?`).bind(dueBefore(today), user.id).first();
  return json({
    items: await dueCards(env, user, today, q.get('more') ? CARDS_A_DAY : left.today),
    counts: { total: c.total, learned: c.learned, ...left, nextDays: c.next ? Math.floor(c.next / DAY) - dayNum(today) : null },
  });
}
async function mistakesResult(request, env, user, id) {
  await ensureMistakes(env);
  const b = await readJson(request), today = cardDay(b.today);
  const row = await env.DB.prepare("SELECT box, due_at, json_extract(data, '$.day') AS day FROM mistakes WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!row) return err('Not found.', 404);
  // The first answer of a day counts: the same card can be open on two pages.
  if (row.day === today) return json({ box: row.box, learned: row.box >= LEARNED, days: Math.max(1, Math.floor(row.due_at / DAY) - dayNum(today)) });
  const { box, days } = answered(row.box, !!b.ok);
  await env.DB.prepare("UPDATE mistakes SET box = ?, due_at = ?, tries = tries + 1, solved = solved + ?, data = json_set(data, '$.day', ?) WHERE id = ?")
    .bind(box, (dayNum(today) + days) * DAY, b.ok ? 1 : 0, today, id).run();
  return json({ box, learned: box >= LEARNED, days });
}
async function mistakesDelete(env, user, id) {
  await ensureMistakes(env);
  await env.DB.prepare('DELETE FROM mistakes WHERE id = ? AND user_id = ?').bind(id, user.id).run();
  return json({ ok: true });
}

// ------------------------------------------------------------ API: today's practice (/training)
// One short session a day. The page chooses the steps (the puzzle files are too big to read here) from what
// trainingData tells it, and saves them when the player presses Start, so the same session waits on every device.
const TRAINING_KEEP = 60; // days kept per player, also used to not repeat the same missed puzzles
const TRAINING_KINDS = ['mistake', 'again', 'lesson', 'puzzle', 'opening'], TRAINING_PARTS = ['review', 'tactic', 'finish'];
const TRAINING_REST = 3 * DAY; // a missed puzzle that was missed again waits this long
let trainingTable = false;
async function ensureTraining(env) {
  if (trainingTable) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS training (user_id INTEGER NOT NULL, day TEXT NOT NULL, plan TEXT NOT NULL, results TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))').run();
  trainingTable = true;
}
async function trainingData(env, user, today) {
  if (!validDay(today)) return { error: 'Bad day.' };
  await Promise.all([ensureTraining(env), ensureMistakes(env), ensureThemeStats(env), ensureReviewed(env)]);
  const { pro } = await planOf(env, user);
  const row = await env.DB.prepare('SELECT plan, results FROM training WHERE user_id = ? AND day = ?').bind(user.id, today).first();
  if (row) {
    const plan = JSON.parse(row.plan), ids = plan.items.filter(x => x.kind === 'mistake').map(x => Number(x.id));
    return { pro, plan, results: JSON.parse(row.results), waiting: pro ? 0 : ids.length, mistakes: pro && ids.length ? (await env.DB.prepare(`SELECT * FROM mistakes WHERE user_id = ? AND id IN (${ids.map(() => '?').join(',')})`).bind(user.id, ...ids).all()).results.map(cardOf) : [] };
  }
  const t = now();
  const [st, themes, wrong, before, saved, reviewed] = await Promise.all([
    puzzleStats(env, user),
    env.DB.prepare('SELECT theme, played, solved FROM puzzle_theme_stats WHERE user_id = ?').bind(user.id).all(),
    env.DB.prepare('SELECT puzzle_id AS id, rating_after AS near FROM puzzle_attempts WHERE user_id = ? AND ok = 0 AND created_at < ? ORDER BY id DESC LIMIT 60').bind(user.id, t - DAY / 2).all(),
    env.DB.prepare('SELECT plan, results, t FROM training WHERE user_id = ? ORDER BY day DESC LIMIT ?').bind(user.id, TRAINING_KEEP).all(),
    cardsLeft(env, user, today),
    env.DB.prepare('SELECT 1 FROM reviewed_games WHERE user_id = ? LIMIT 1').bind(user.id).first(),
  ]);
  // Puzzles missed before come back until they are solved here once.
  const rest = new Set();
  for (const r of before.results) {
    const res = JSON.parse(r.results);
    JSON.parse(r.plan).items.forEach((x, i) => { if (x.kind === 'again' && (res[i] === 1 || t - r.t < TRAINING_REST)) rest.add(x.id); });
  }
  const overall = st.played ? Math.round(100 * st.solved / st.played) : null;
  return {
    pro, plan: null, rating: Math.round(st.rating), played: st.played, overall,
    mistakes: pro ? await dueCards(env, user, today, saved.today) : [], waiting: saved.due, reviewed: !!reviewed,
    missed: wrong.results.filter(x => !rest.has(x.id)).slice(0, 8),
    weakest: tacticScores(Object.fromEntries(themes.results.map(r => [r.theme, r])), overall).weakest,
  };
}
function cleanTraining(b) {
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 12).map(x => {
    if (!x || !TRAINING_KINDS.includes(x.kind) || !TRAINING_PARTS.includes(x.part)) return null;
    const id = String(x.id || ''), n = parseInt(x.n, 10) || 0;
    if (x.kind === 'lesson' ? !LESSON_IDS.has(id) : !(x.kind === 'opening' ? /^(white|black):[\w\/ -]{15,100}$/ : x.kind === 'mistake' ? /^\d{1,12}$/ : /^[A-Za-z0-9]{5,8}$/).test(id)) return null;
    return { kind: x.kind, part: x.part, id, n: Math.max(0, Math.min(2900, n)) }; // n: the puzzle's file, or which exercise of the lesson
  });
  if (!items.length || items.includes(null)) return null;
  const T = b.tactic || {}, pct = v => v == null ? null : Math.max(0, Math.min(100, Math.round(+v || 0)));
  return { items, tactic: { theme: String(T.theme || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 30), pct: pct(T.pct), overall: pct(T.overall) } };
}
async function trainingStart(request, env, user) {
  const b = await readJson(request), plan = cleanTraining(b);
  if (!plan || !validDay(b.today)) return err('Bad practice.');
  await ensureTraining(env);
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO training (user_id, day, plan, results, t) VALUES (?, ?, ?, ?, ?)').bind(user.id, b.today, JSON.stringify(plan), '{}', now()),
    env.DB.prepare('DELETE FROM training WHERE user_id = ? AND t < ?').bind(user.id, now() - TRAINING_KEEP * DAY),
  ]);
  return json(await trainingData(env, user, b.today));
}
// The result of one step: 1 = right first time, 0 = missed, 2 = the step could not be shown. The first answer counts.
async function trainingStep(request, env, user) {
  const b = await readJson(request), i = Number(b.i);
  if (!validDay(b.today, 7) || !Number.isInteger(i) || i < 0 || i > 11 || ![0, 1, 2].includes(b.r)) return err('Bad step.');
  await ensureTraining(env);
  await env.DB.prepare('UPDATE training SET results = json_insert(results, ?, ?) WHERE user_id = ? AND day = ?').bind(`$."${i}"`, b.r, user.id, b.today).run();
  return json({ ok: true });
}

// ------------------------------------------------------------ API: which saved games you have reviewed
let reviewedTable = false;
async function ensureReviewed(env) {
  if (reviewedTable) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS reviewed_games (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, reviewed_at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))'),
    // How many brilliant and great moves the player made in each reviewed game (one row per game, so re-reviewing never double-counts).
    env.DB.prepare('CREATE TABLE IF NOT EXISTS review_counts (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, brilliant INTEGER NOT NULL, great INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))'),
  ]);
  // Every move label for the game, as JSON ({"best": 12, "miss": 1, …}); older rows don't have it yet.
  const { results: cols } = await env.DB.prepare('PRAGMA table_info(review_counts)').all();
  if (!cols.some(c => c.name === 'counts')) {
    try { await env.DB.prepare('ALTER TABLE review_counts ADD COLUMN counts TEXT').run(); } catch (e) { /* added by another request */ }
  }
  reviewedTable = true;
}
const MOVE_CLASSES = ['brilliant', 'great', 'speculative', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder'];
async function brilliantTotals(env, userId) {
  await ensureReviewed(env);
  const r = await env.DB.prepare('SELECT COALESCE(SUM(brilliant), 0) AS brilliant, COALESCE(SUM(great), 0) AS great, COUNT(*) AS games FROM review_counts WHERE user_id = ?').bind(userId).first();
  // Totals of every move label, from the games whose full counts are known.
  const { results } = await env.DB.prepare('SELECT counts FROM review_counts WHERE user_id = ? AND counts IS NOT NULL').bind(userId).all();
  const all = Object.fromEntries(MOVE_CLASSES.map(c => [c, 0]));
  for (const row of results) { let c = {}; try { c = JSON.parse(row.counts) || {}; } catch (e) {} for (const k of MOVE_CLASSES) all[k] += c[k] | 0; }
  return { brilliant: r.brilliant, great: r.great, reviewed: r.games, counts: all, counted: results.length };
}
async function reviewedList(env, user) {
  await ensureReviewed(env);
  const { results } = await env.DB.prepare('SELECT game_id FROM reviewed_games WHERE user_id = ?').bind(user.id).all();
  const { results: full } = await env.DB.prepare('SELECT game_id FROM review_counts WHERE user_id = ? AND counts IS NOT NULL').bind(user.id).all();
  return json({ ids: results.map(r => r.game_id), full: full.map(r => r.game_id) });
}
// The player's own games with brilliant or speculative moves, newest first (the total on Stats and Profile, game by game). Pro.
async function brilliantGames(env, user, kind) {
  if (!(await planOf(env, user)).pro) return err('This list is part of Pro.', 403);
  const n = kind === 'speculative' ? "CASE WHEN json_valid(rc.counts) THEN COALESCE(json_extract(rc.counts, '$.speculative'), 0) ELSE 0 END" : 'rc.brilliant';
  await ensureReviewed(env); await ensureExtraTables(env);
  const { results } = await env.DB.prepare(
    `SELECT g.id, g.variant, g.preset, g.result, g.opening, g.created_at, g.extra, n.name, ${n} AS n
     FROM review_counts rc JOIN games g ON g.id = rc.game_id AND g.user_id = rc.user_id LEFT JOIN game_names n ON n.game_id = g.id
     WHERE rc.user_id = ? AND ${n} > 0 ORDER BY g.created_at DESC, g.id DESC`).bind(user.id).all();
  return json({ games: results.map(({ extra, ...g }) => ({ ...g, opponent: opponentOf(extra) })) });
}
// The player's latest lost games with their moves, newest first, for "What to work on next" on Stats (src/lost-games.js).
// Blindfold games are left out: pieces are lost in them for another reason.
async function lostGames(env, user) {
  const { results } = await env.DB.prepare(
    `SELECT id, start_fen, moves, player_color, termination, opening FROM games
     WHERE user_id = ? AND result = 'loss' AND variant IN ('standard', 'chess960') AND COALESCE(extra, '') NOT LIKE '%"bf":%'
     ORDER BY created_at DESC, id DESC LIMIT ?`).bind(user.id, LOOK_AT).all();
  return json({ games: results.map(g => ({ ...g, moves: g.moves ? g.moves.split(' ') : [] })) });
}
async function reviewedMark(request, env, user) {
  await ensureReviewed(env);
  const b = await readJson(request);
  const id = parseInt(b.id, 10);
  if (!(id > 0)) return err('Bad game.');
  const g = await env.DB.prepare(`SELECT g.ply_count, g.variant, g.start_fen, g.player_color, rc.brilliant AS had
    FROM games g LEFT JOIN review_counts rc ON rc.game_id = g.id AND rc.user_id = g.user_id WHERE g.id = ? AND g.user_id = ?`).bind(id, user.id).first();
  if (!g) return err('Not your game.', 404);
  const cap = Math.ceil((g.ply_count || 0) / 2);
  // From a set-up position a player can make as many brilliant moves as they like, so those don't count. (What a game
  // got before this rule stays as it is.)
  const counted = usualStart(g.variant, g.start_fen, g.player_color);
  const br = counted ? Math.max(0, Math.min(cap, parseInt(b.brilliant, 10) || 0)) : g.had || 0, gr = Math.max(0, Math.min(cap, parseInt(b.great, 10) || 0));
  let counts = null;
  if (b.counts && typeof b.counts === 'object') {
    const c = {}; let total = 0;
    for (const k of MOVE_CLASSES) { c[k] = Math.max(0, Math.min(cap, parseInt(b.counts[k], 10) || 0)); total += c[k]; }
    if (!counted) c.brilliant = br;
    if (total <= cap) counts = JSON.stringify(c);
  }
  await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO reviewed_games (user_id, game_id, reviewed_at) VALUES (?, ?, ?)').bind(user.id, id, now()),
    env.DB.prepare('INSERT OR REPLACE INTO review_counts (user_id, game_id, brilliant, great, counts) VALUES (?, ?, ?, ?, ?)').bind(user.id, id, br, gr, counts),
  ]);
  return json({ ok: true, counted, totals: movesFor((await planOf(env, user)).pro, await brilliantTotals(env, user.id)) });
}

// ------------------------------------------------------------ API: story mode (/story)
// An island is won when a won game against its boss is saved. The count is also kept in its own table, for islands won
// before signing up and so that it never goes down.
let storyTable = false;
async function ensureStory(env) {
  if (storyTable) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS story (user_id INTEGER PRIMARY KEY, won INTEGER NOT NULL, updated_at INTEGER NOT NULL)').run();
  storyTable = true;
}
async function storyWon(env, user, before = 0) {
  await ensureStory(env);
  const [row, wins] = await Promise.all([
    env.DB.prepare('SELECT won FROM story WHERE user_id = ?').bind(user.id).first(),
    env.DB.prepare(`SELECT DISTINCT json_extract(extra, '$.story') AS i, preset FROM games WHERE user_id = ? AND result = 'win' AND variant = 'standard' AND json_valid(extra) AND json_extract(extra, '$.story') IS NOT NULL`).bind(user.id).all(),
  ]);
  const have = row ? row.won : 0, won = islandsWon(wins.results.map(g => ({ i: g.i, elo: +String(g.preset).slice(1) })), Math.max(have, before));
  if (won > have) await env.DB.prepare('INSERT INTO story (user_id, won, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET won = MAX(won, excluded.won), updated_at = excluded.updated_at').bind(user.id, won, now()).run();
  return json({ won });
}
// Someone who played without an account and then made one: { won } islands so far.
async function storyAdopt(request, env, user) {
  const { won } = await readJson(request);
  return Number.isInteger(won) && won >= 0 && won <= STORY.length ? storyWon(env, user, won) : err('Bad progress.');
}

// ------------------------------------------------------------ API: guess the move (/games/guess)
// The best result of a player in each famous game. A worse one never replaces it.
let guessTable = false;
async function ensureGuess(env) {
  if (guessTable) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS guess_games (user_id INTEGER NOT NULL, game TEXT NOT NULL, points INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game))').run();
  guessTable = true;
}
async function guessData(env, user) {
  await ensureGuess(env);
  const { results } = await env.DB.prepare('SELECT game, points FROM guess_games WHERE user_id = ?').bind(user.id).all();
  return json({ best: Object.fromEntries(results.map(r => [r.game, r.points])) });
}
async function guessSave(request, env, user) {
  const list = Object.entries(cleanBest((await readJson(request)).best));
  if (!list.length) return err('Bad result.');
  await ensureGuess(env);
  await env.DB.batch(list.map(([game, points]) => env.DB.prepare('INSERT INTO guess_games (user_id, game, points, t) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, game) DO UPDATE SET points = MAX(points, excluded.points), t = excluded.t').bind(user.id, game, points, now())));
  return guessData(env, user);
}

// ------------------------------------------------------------ API: the chess school (/school)
// The rules are in school-core.js. Progress is one JSON document per player; lessons finished here and on the
// Lessons page are the same ones, and a bot is beaten when a won game against it is saved.
let schoolTable = false;
async function ensureSchool(env) {
  if (schoolTable) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS school (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL, updated_at INTEGER NOT NULL)').run();
  schoolTable = true;
}
const SCHOOL_BOTS = COURSE.map(k => k.bot);
async function schoolData(env, user) {
  await Promise.all([ensureSchool(env), ensureFeatureTables(env)]);
  const [{ pro }, row, done, wins] = await Promise.all([
    planOf(env, user),
    env.DB.prepare('SELECT data FROM school WHERE user_id = ?').bind(user.id).first(),
    env.DB.prepare('SELECT lesson_id AS id FROM lesson_done WHERE user_id = ?').bind(user.id).all(),
    // A clean enough win: the bot itself at its own strength, from the normal start, without hints. Take-backs are fine.
    env.DB.prepare(`SELECT DISTINCT json_extract(extra, '$.bot') AS bot FROM games WHERE user_id = ? AND result = 'win' AND variant = 'standard' AND json_valid(extra)
      AND (${SCHOOL_BOTS.map(b => `(json_extract(extra, '$.bot') = '${b}' AND preset = 'e${BOTS[b].elo}')`).join(' OR ')})
      AND COALESCE(json_extract(extra, '$.hints'), 0) = 0 AND COALESCE(json_extract(extra, '$.odds'), 'none') = 'none' AND COALESCE(json_extract(extra, '$.fix'), 0) = 0`).bind(user.id).all(),
  ]);
  return { pro, state: row ? JSON.parse(row.data) : null, lessons: done.results.map(r => r.id).filter(placeOfLesson), bots: SCHOOL_BOTS.map(b => wins.results.some(w => w.bot === b)) };
}
// One thing the player did: { today, ev } (see applyEvent). 'start' and 'adopt' only count when there is no progress yet.
async function schoolStep(request, env, user) {
  const b = await readJson(request), ev = b.ev && typeof b.ev === 'object' ? b.ev : {};
  if (!validDay(b.today)) return err('Bad day.');
  await Promise.all([ensureSchool(env), ensureFeatureTables(env)]);
  const { pro } = await planOf(env, user), who = { guest: false, pro };
  const finished = ids => ids.length ? env.DB.batch(ids.map(id => env.DB.prepare('INSERT OR IGNORE INTO lesson_done (user_id, lesson_id, created_at) VALUES (?, ?, ?)').bind(user.id, id, now()))) : null;
  const mayRead = id => { const p = placeOfLesson(id); return p && !topicLock(who, ...p); };
  if (ev.kind === 'start' || ev.kind === 'adopt') {
    const lvl = Number.isInteger(ev.lvl) && ev.lvl >= 100 && ev.lvl <= 3000 ? ev.lvl : null, S = ev.kind === 'start' ? newState(landFor(lvl), lvl) : cleanState(ev.state);
    if (!S) return err('Bad progress.');
    let made = await env.DB.prepare('INSERT OR IGNORE INTO school (user_id, data, ver, updated_at) VALUES (?, ?, 1, ?)').bind(user.id, JSON.stringify(S), now()).run();
    // Started on another device, but nothing done there yet: what they did before signing up takes its place.
    // Nothing that is there gets lost by it: the higher land stays open, and so do the days, the grades and today's warm-up.
    for (let i = 0; i < 4 && ev.kind === 'adopt' && !made.meta.changes; i++) {
      const row = await env.DB.prepare('SELECT data, ver FROM school WHERE user_id = ?').bind(user.id).first(), J = JSON.parse(row.data);
      if (Object.keys(J.hw || {}).length || Object.keys(J.test || {}).length) break;
      if (!Object.keys(S.hw).length && !Object.keys(S.days).length && !S.warm && S.open <= J.open) break; // nothing done before either
      const days = { ...S.days }; for (const [d, m] of Object.entries(J.days || {})) days[d] = days[d] ? [days[d][0] + m[0], days[d][1] + m[1]] : m;
      const more = J.open > S.open || (J.open === S.open && S.lvl == null), warm = J.warm && !(S.warm && S.warm.day > J.warm.day) ? J.warm : S.warm, 
        T = { ...J, ...(more ? {} : { open: S.open, cur: S.cur, placed: S.placed, lvl: S.lvl }), hw: S.hw, miss: [...new Set([...(J.miss || []), ...S.miss])], days, warm };
      made = await env.DB.prepare('UPDATE school SET data = ?, ver = ver + 1, updated_at = ? WHERE user_id = ? AND ver = ?').bind(JSON.stringify(T), now(), user.id, row.ver).run();
    }
    if (ev.kind === 'adopt') await finished((Array.isArray(ev.lessons) ? ev.lessons : []).filter(id => typeof id === 'string' && mayRead(id)).slice(0, 60));
    return json(await schoolData(env, user));
  }
  // Two windows can be open: when the other one saved first, take its progress and add this step to it.
  for (let i = 0; i < 4; i++) {
    const row = await env.DB.prepare('SELECT data, ver FROM school WHERE user_id = ?').bind(user.id).first();
    if (!row) return err('Start your training first.');
    const S = JSON.parse(row.data);
    if (ev.kind === 'lesson') {
      const p = placeOfLesson(ev.id);
      if (!p || p[0] > S.open || !mayRead(ev.id)) return err('That lesson is not open.');
      await finished([ev.id]);
    } else { const no = applyEvent(S, ev, who, b.today); if (no) return err(no); }
    const saved = await env.DB.prepare('UPDATE school SET data = ?, ver = ver + 1, updated_at = ? WHERE user_id = ? AND ver = ?').bind(JSON.stringify(S), now(), user.id, row.ver).run();
    if (saved.meta.changes) return json({ ok: true });
  }
  return err('Please try again.', 503);
}

// ------------------------------------------------------------ API: opening traps (/traps)
// Which traps a player has tried on the bot. What each player may open is in traps-core.js.
let trapsTable = false;
async function ensureTraps(env) {
  if (trapsTable) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS traps_done (user_id INTEGER NOT NULL, trap TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, trap))').run();
  trapsTable = true;
}
async function trapsData(env, user) {
  await ensureTraps(env);
  const [{ pro }, { results }] = await Promise.all([planOf(env, user), env.DB.prepare('SELECT trap FROM traps_done WHERE user_id = ?').bind(user.id).all()]);
  return { pro, done: results.map(r => r.trap).filter(trapById) };
}
async function trapsDone(request, env, user) {
  const { ids } = await readJson(request), { pro } = await planOf(env, user);
  const list = (Array.isArray(ids) ? ids.slice(0, 50) : []).map(trapById).filter(t => t && trapOpen(t, pro));
  if (!list.length) return err('That trap is not open.');
  await ensureTraps(env);
  await env.DB.batch(list.map(t => env.DB.prepare('INSERT OR IGNORE INTO traps_done (user_id, trap, t) VALUES (?, ?, ?)').bind(user.id, t.id, now())));
  return json(await trapsData(env, user));
}

// ------------------------------------------------------------ API: opening study (/opening-study)
// Which lines of which openings a player knows. What each player may open is in opening-study-core.js.
let openingStudyTable = false;
async function ensureOpeningStudy(env) {
  if (openingStudyTable) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS opening_study (user_id INTEGER NOT NULL, part TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, part))').run();
  openingStudyTable = true;
}
async function openingStudyData(env, user) {
  await ensureOpeningStudy(env);
  const [{ pro }, { results }] = await Promise.all([planOf(env, user), env.DB.prepare('SELECT part FROM opening_study WHERE user_id = ?').bind(user.id).all()]);
  return { pro, done: results.map(r => r.part).filter(studyOfPart) };
}
async function openingStudyDone(request, env, user) {
  const { parts } = await readJson(request), { pro } = await planOf(env, user);
  const list = (Array.isArray(parts) ? parts.slice(0, 100) : []).filter(p => { const s = studyOfPart(p); return s && studyOpen(s, pro); });
  if (!list.length) return err('That opening is not open.');
  await ensureOpeningStudy(env);
  await env.DB.batch(list.map(p => env.DB.prepare('INSERT OR IGNORE INTO opening_study (user_id, part, t) VALUES (?, ?, ?)').bind(user.id, p, now())));
  return json(await openingStudyData(env, user));
}

// ------------------------------------------------------------ API: checkmate patterns (/mates)
// Which patterns a player has learned. What each player may open is in mates-core.js.
let matesTable = false;
async function ensureMates(env) {
  if (matesTable) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS mates_done (user_id INTEGER NOT NULL, mate TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, mate))').run();
  matesTable = true;
}
async function matesData(env, user) {
  await ensureMates(env);
  const [{ pro }, { results }] = await Promise.all([planOf(env, user), env.DB.prepare('SELECT mate FROM mates_done WHERE user_id = ?').bind(user.id).all()]);
  return { pro, done: results.map(r => r.mate).filter(mateById) };
}
async function matesDone(request, env, user) {
  const { ids } = await readJson(request), { pro } = await planOf(env, user);
  const list = (Array.isArray(ids) ? ids.slice(0, 50) : []).filter(id => mateById(id) && mateOpen(mateById(id), pro));
  if (!list.length) return err('That pattern is not open.');
  await ensureMates(env);
  await env.DB.batch(list.map(id => env.DB.prepare('INSERT OR IGNORE INTO mates_done (user_id, mate, t) VALUES (?, ?, ?)').bind(user.id, id, now())));
  return json(await matesData(env, user));
}

// ------------------------------------------------------------ API: win the won game (/won-game) and save the draw (/won-game?save, here &save=1)
// How a player did with the position of a day: how many tries, on which one it was won, and the shortest win. A win is only
// believed with its moves (won-core.js plays them again). `crowd` is how everybody did that day, without names.
const wonTables = new Set();
async function wonGame(request, env, user) {
  const q = new URL(request.url).searchParams, day = q.get('day'), save = q.has('save'), table = save ? 'saved_draws' : 'won_games', week = Array.from({ length: 9 }, (_, i) => addDays(new Date().toISOString().slice(0, 10), i - 7)); // tomorrow too: it has begun in the east. And a day more: in the west the week began earlier
  if (!hasBegun(day) || !week.includes(day)) return err('Bad date.');
  if (!wonTables.has(table)) {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS ${table} (day TEXT NOT NULL, user_id INTEGER NOT NULL, tries INTEGER NOT NULL, won INTEGER NOT NULL, moves INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (day, user_id))`).run();
    wonTables.add(table);
  }
  if (request.method === 'POST') {
    const b = await readJson(request), tries = Math.min(999, Math.floor(b.tries)), line = Array.isArray(b.line) && b.line.length <= 600 && b.line.every(m => typeof m === 'string') ? b.line : [];
    if (!(tries >= 1)) return err('Bad tries.');
    const moves = b.won >= 1 && line.length ? (save ? savedIn : wonIn)(day, line) : 0, won = moves ? Math.min(tries, Math.floor(b.won)) : 0;
    await env.DB.prepare(`INSERT INTO ${table} (day, user_id, tries, won, moves, t) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (day, user_id) DO UPDATE SET tries = MAX(tries, ?3),
      won = CASE WHEN won = 0 THEN ?4 WHEN ?4 = 0 THEN won ELSE MIN(won, ?4) END, moves = CASE WHEN moves = 0 THEN ?5 WHEN ?5 = 0 THEN moves ELSE MIN(moves, ?5) END`).bind(day, user.id, tries, won, moves, now()).run();
  }
  const [mine, all] = await env.DB.batch([
    env.DB.prepare(`SELECT day, tries, won, moves FROM ${table} WHERE day IN (${week.map(() => '?').join(', ')}) AND user_id = ?`).bind(...week, user.id),
    env.DB.prepare(`SELECT COUNT(*) AS players, COALESCE(SUM(won > 0), 0) AS won, COALESCE(SUM(won = 1), 0) AS first FROM ${table} WHERE day = ?`).bind(day),
  ]);
  return json({ day, days: mine.results, crowd: all.results[0] });
}

// ------------------------------------------------------------ API: the endgame ladder (/endgames/ladder)
// How a player did on each step: how many tries, on which one it was won, and the fewest moves. As above, a win is only
// believed with its moves (endgame-ladder-core.js plays them again).
let ladderTable = false;
async function endgameLadder(request, env, user) {
  if (!ladderTable) {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS endgame_ladder (user_id INTEGER NOT NULL, step TEXT NOT NULL, tries INTEGER NOT NULL, won INTEGER NOT NULL, moves INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, step))').run();
    ladderTable = true;
  }
  if (request.method === 'POST') {
    const b = await readJson(request), tries = Math.min(999, Math.floor(b.tries)), line = Array.isArray(b.line) && b.line.length <= 600 && b.line.every(m => typeof m === 'string') ? b.line : [];
    if (!stepById(b.step)) return err('Bad step.');
    if (!(tries >= 1)) return err('Bad tries.');
    const moves = b.won >= 1 && line.length ? climbed(b.step, line) : 0, won = moves ? Math.min(tries, Math.floor(b.won)) : 0;
    await env.DB.prepare(`INSERT INTO endgame_ladder (user_id, step, tries, won, moves, t) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (user_id, step) DO UPDATE SET tries = MAX(tries, ?3),
      won = CASE WHEN won = 0 THEN ?4 WHEN ?4 = 0 THEN won ELSE MIN(won, ?4) END, moves = CASE WHEN moves = 0 THEN ?5 WHEN ?5 = 0 THEN moves ELSE MIN(moves, ?5) END, t = CASE WHEN won = 0 THEN ?6 ELSE t END`).bind(user.id, b.step, tries, won, moves, now()).run();
  }
  const { results } = await env.DB.prepare('SELECT step, tries, won, moves FROM endgame_ladder WHERE user_id = ?').bind(user.id).all();
  return json({ steps: results.filter(r => stepById(r.step)) });
}

// ------------------------------------------------------------ API: blindfold training records (per level)
let blindfoldTable = false;
async function ensureBlindfold(env) {
  if (blindfoldTable) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS blindfold_stats (user_id INTEGER NOT NULL, level INTEGER NOT NULL, wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, level))').run();
  blindfoldTable = true;
}
async function blindfoldGet(env, user) {
  await ensureBlindfold(env);
  const { results } = await env.DB.prepare('SELECT level, wins, draws, losses FROM blindfold_stats WHERE user_id = ?').bind(user.id).all();
  return json({ levels: Object.fromEntries(results.map(r => [r.level, { wins: r.wins, draws: r.draws, losses: r.losses }])) });
}
// Pages from before the result came along with the game (extra.bf) still send it on its own.
async function blindfoldResult(request, env, user) {
  const b = await readJson(request);
  const level = parseInt(b.level, 10);
  if (!(level >= 1 && level <= 5) || !['win', 'draw', 'loss'].includes(b.result)) return err('Bad result.');
  await addBlindfold(env, user, level, b.result);
  return json({ ok: true });
}
async function addBlindfold(env, user, level, result) {
  await ensureBlindfold(env);
  const col = { win: 'wins', draw: 'draws', loss: 'losses' }[result];
  await env.DB.prepare(`INSERT INTO blindfold_stats (user_id, level, ${col}, updated_at) VALUES (?, ?, 1, ?)
    ON CONFLICT(user_id, level) DO UPDATE SET ${col} = ${col} + 1, updated_at = excluded.updated_at`).bind(user.id, level, now()).run();
}

// ------------------------------------------------------------ router
async function handleApi(request, env, path, ctx) {
  const method = request.method;
  // Razorpay's server calls this one, so it can't pass the same-site check; its HMAC signature is checked instead.
  if (path === '/api/pro/webhook' && method === 'POST') return proWebhook(request, env);
  if (method !== 'GET' && !sameOrigin(request)) return err('Bad origin.', 403);

  if (path === '/api/signup' && method === 'POST') return signup(request, env);
  if (path === '/api/login' && method === 'POST') return login(request, env);
  if (path === '/api/google' && method === 'GET') return googleInfo(request, env);
  { const go = path.match(/^\/api\/google\/(login|signup|connect|disconnect|password)$/); if (go && method === 'POST') return googleAction(request, env, go[1]); }
  if (path === '/api/logout' && method === 'POST') return logout(request, env);
  if (path === '/api/recover' && method === 'POST') return recover(request, env);
  if (path === '/api/passkey' || path.startsWith('/api/passkey/')) return passkeyApi(request, env, path);
  if (path === '/api/beta' || path.startsWith('/api/beta/')) return BETA().api(request, env, path);
  if (path.startsWith('/api/reset-email')) return resetApi(request, env, path, () => currentUser(request, env), work => ctx.waitUntil(work));

  const sg = path.match(/^\/api\/shared\/([A-Za-z0-9_-]+)$/);
  if (sg && method === 'GET') return sharedGame(env, sg[1]);
  const sr = path.match(/^\/api\/shared\/([A-Za-z0-9_-]{8,20})\/report$/);
  if (sr && method === 'POST') { const u = await currentUser(request, env); return u ? reportShared(request, env, u, sr[1]) : err('Not logged in.', 401); }
  // Endgame tablebase lookups work for guests too (the tablebase page is open to everyone).
  if (path === '/api/tablebase' && method === 'GET') return tablebase(env, new URL(request.url));
  if (path === '/api/gotw' && method === 'GET') return gotwApi(env);
  if (path === '/api/errors' && method === 'POST') return browserError(request, env);
  if (path === '/api/contact' && method === 'POST') return contactSend(request, env);
  const user = await currentUser(request, env);
  // Admins' own use isn't added to the totals on their dashboard.
  if (path === '/api/count' && method === 'POST') { const { what } = await readJson(request); return (user && user.role === 'admin') || await countUse(env, what) ? json({ ok: true }) : err('Unknown.'); }
  if (path === '/api/challenge' && method === 'GET') return challengeApi(env, user);
  { const vs = path.match(/^\/api\/video-puzzles\/(\d+)\/solved$/); if (vs && method === 'POST') { await ensureVideoTable(env); await env.DB.prepare('UPDATE video_puzzles SET solves = solves + 1 WHERE id = ?').bind(parseInt(vs[1], 10)).run(); return json({ ok: true }); } }
  const pp = path.match(PP_API);
  if (pp && pp[2] === 'tried' && method === 'POST') return PP().tried(request, env, user, pp[1]);
  { const du = path.match(DU_API); if (du && method === (du[2] ? 'POST' : 'GET')) return DU().action(request, env, user, du[1], du[2]); }
  { const ho = path.match(/^\/api\/holiday(?:\/(join|leave|ready|rest|set|stop))?$/); if (ho && method === (ho[1] ? 'POST' : 'GET')) return arenaAction(request, env, user, ho[1] || 'view'); }
  if (path === '/api/passport' && method === 'GET') return json(user ? await passportData(env, user.id, await userRating(env, user.id), botElo) : { guest: true });
  if (path === '/api/quests' && method === 'GET') return json(user ? await questsData(env, user.id, new URL(request.url).searchParams.get('tz')) : { guest: true });
  if (path === '/api/leaderboards' && method === 'GET') return leaderboardsApi(env, user);
  if (path === '/api/leagues' && method === 'GET') { await ensureNotices(env); return json(await leaguePage(env, user, now())); }
  if (path === '/api/push/key' && method === 'GET') return json({ key: (await vapidKeys(env)).public_key });
  if (path === '/api/push/subscribe' && method === 'POST') return pushSubscribe(request, env, user);
  if (path === '/api/push/unsubscribe' && method === 'POST') return pushUnsubscribe(request, env);
  if (path === '/api/push/state' && method === 'POST') return pushState(request, env, user);
  if (path === '/api/push/turns-off' && method === 'POST') return turnAlertsOff(request, env);
  if (path === '/api/me' && method === 'GET') return user ? json({ user: { ...user, ...(await planOf(env, user)), recovery: await hasRecovery(env, user.id), friendRequests: await requestCount(env, user.id).catch(() => 0), friendNews: await friendNews(env, user.id).catch(() => null), notice: await nextNotice(env, user, request.cf && request.cf.timezone).catch(() => null) } }) : err('Not logged in.', 401);
  const ol = path.match(/^\/api\/online\/([A-Za-z0-9_-]{6,20})(?:\/(join|move|resign|draw|rematch|chat|saved|cancel|watch|away))?$/);
  // Only a press on the site acts on a game. A link somebody sends, opened in the address bar, must not resign it or take a seat.
  if (ol && ol[2] && !['saved', 'away'].includes(ol[2]) && method !== 'POST') return err('Not found.', 404);
  // After a move, or when a friend has joined: tell the other player, if they asked for that and aren't here.
  const thenAlert = (res, id, actorId) => { if (res.ok && ctx) ctx.waitUntil(turnAlert(env, id, actorId).catch(e => logError(env, 'server', 'turn alert', e && e.message, e && e.stack))); return res; };
  const moves = !!ol && method === 'POST' && ['move', 'join', 'rematch'].includes(ol[2]);
  // A rematch is a new game, and it may be the other player who goes first.
  const alertAfter = async (res, actorId) => {
    if (ol[2] !== 'rematch') return thenAlert(res, ol[1], actorId);
    const j = res.ok ? await res.clone().json() : {};
    return j.started ? thenAlert(res, j.id, actorId) : res;
  };
  if (ol && ol[2] === 'away') { if (user && method === 'POST') await gameSeen(env, user, ol[1], true); return json({ ok: true }); }
  if (ol && !user) { const res = await guestOnline(request, env, ol[1], ol[2] || 'view'); return moves ? alertAfter(res) : res; }
  if (!user) return err('Not logged in.', 401);
  if (path === '/api/password' && method === 'POST') return changePassword(request, env, user);
  // Has this player done enough to be offered the app? Three games or ten puzzles (src/nav.html asks, at most until it has been shown).
  if (path === '/api/app-offer' && method === 'GET') {
    const n = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM (SELECT 1 FROM games WHERE user_id = ?1 LIMIT 3)) AS games, (SELECT COUNT(*) FROM (SELECT 1 FROM puzzle_attempts WHERE user_id = ?1 LIMIT 10)) AS puzzles').bind(user.id).first();
    return json({ offer: n.games >= 3 || n.puzzles >= 10 });
  }
  if (path === '/api/notices/seen' && method === 'POST') return noticeSeen(request, env, user);
  if (path === '/api/username' && method === 'POST') return changeUsername(request, env, user);
  if (path === '/api/recovery' && method === 'POST') return recoveryCreate(request, env, user);
  if (path === '/api/endgames/stars' && (method === 'GET' || method === 'POST')) return endgameStars(request, env, user);
  if (path === '/api/feature-optin' && (method === 'GET' || method === 'POST')) return featureOptin(request, env, user);
  if (path === '/api/vision/best' && (method === 'GET' || method === 'POST')) return visionBest(request, env, user);
  if (path === '/api/leaderboard/week' && method === 'GET') return weeklyLeaderboard(env);
  if (path === '/api/games' && method === 'POST') return saveGame(request, env, user);
  if (path === '/api/blindfold' && method === 'GET') return blindfoldGet(env, user);
  if (path === '/api/blindfold/result' && method === 'POST') return blindfoldResult(request, env, user);
  if (path === '/api/reviewed' && method === 'GET') return reviewedList(env, user);
  if (path === '/api/reviewed' && method === 'POST') return reviewedMark(request, env, user);
  if (path === '/api/brilliant-games' && method === 'GET') return brilliantGames(env, user, new URL(request.url).searchParams.get('kind'));
  if (path === '/api/lost-games' && method === 'GET') return lostGames(env, user);
  if (path === '/api/games' && method === 'GET') { const key = new URL(request.url).searchParams.get('key'); return key === null ? listGames(env, user) : gameWithKey(env, user, key); }
  const gm = path.match(/^\/api\/games\/(\d+)$/);
  if (gm && method === 'GET') return getGame(env, user, gm[1]);
  const gs = path.match(/^\/api\/games\/(\d+)\/share$/);
  if (gs && (method === 'POST' || method === 'DELETE')) return shareGame(env, user, gs[1], method === 'POST');
  const gsi = path.match(/^\/api\/games\/(\d+)\/share\/image$/);
  if (gsi && method === 'PUT') return saveShareImage(request, env, user, gsi[1]);
  const gn = path.match(/^\/api\/games\/(\d+)\/notes$/);
  if (gn && method === 'PUT') return saveNote(request, env, user, gn[1]);
  const gname = path.match(/^\/api\/games\/(\d+)\/name$/);
  if (gname && method === 'PUT') return nameGame(request, env, user, gname[1]);
  if (path === '/api/stats' && method === 'GET') return myStats(env, user);
  const pf = path.match(/^\/api\/profile\/([^/]+)$/);
  if (pf && method === 'GET') { let name; try { name = decodeURIComponent(pf[1]); } catch (e) { return err('No player with that name.', 404); } return profile(env, user, name, new URL(request.url)); }
  if (path === '/api/player-puzzles' && method === 'GET') return PP().mine(env, user);
  if (path === '/api/player-puzzles' && method === 'POST') return PP().make(request, env, user);
  if (path === '/api/duels' && method === 'GET') return DU().mine(env, user);
  if (path === '/api/duels' && method === 'POST') return DU().make(request, env, user);
  if (pp && !pp[2] && method === 'DELETE') return PP().remove(env, user, pp[1]);
  if (pp && pp[2] === 'report' && method === 'POST') return PP().report(request, env, user, pp[1]);
  if (path === '/api/friends' && method === 'GET') return json(await friendsData(env, user));
  if (path === '/api/friends' && method === 'POST') return friendsAction(request, env, user);
  if (path === '/api/watching' && (method === 'GET' || method === 'POST')) return watchSetting(request, env, user);
  if (path === '/api/spark' && (method === 'GET' || method === 'POST')) return sparkSetting(request, env, user);
  if (path === '/api/friends/rival' && method === 'GET') return rival(env, user, new URL(request.url).searchParams.get('u'));
  if (path === '/api/friends/news' && method === 'GET') return json(await friendNews(env, user.id));
  if (path === '/api/friends/challenge' && method === 'POST') {
    const res = await friendChallenge(request, env, user), j = res.ok ? await res.clone().json() : {};
    return j.status === 'active' ? thenAlert(res, j.id, user.id) : res; // both had challenged each other, so it started a game
  }
  if (path === '/api/friends/challenge/end' && method === 'POST') return friendChallengeEnd(request, env, user);
  if (path === '/api/player-reports' && method === 'POST') return reportPlayer(request, env, user);
  if (path === '/api/online' && method === 'POST') return onlineCreate(request, env, user);
  if (path === '/api/online' && method === 'GET') return onlineList(env, user);
  if (path === '/api/push/turns-on' && method === 'POST') return turnAlertsOn(request, env, user);
  if (ol) { const res = await onlineAction(request, env, user, ol[1], ol[2] || 'view'); return moves ? alertAfter(res, user.id) : res; }
  if (path === '/api/rooms' && method === 'GET') return roomList(env, user);
  if (path === '/api/rooms' && method === 'POST') return roomCreate(request, env, user);
  if (path === '/api/rooms/join' && method === 'POST') return roomJoin(request, env, user);
  const rc = path.match(/^\/api\/rooms\/code\/([A-Za-z0-9-]{1,20})$/);
  if (rc && method === 'GET') return roomLook(env, user, rc[1]);
  const rm = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{12})(?:\/(say|unsend|report|challenge|tournament|battle|cancel|leave|rename|expiry|code|remove|allow|delete|club|accept|decline|helper|lead|points))?$/);
  if (rm && (rm[2] && rm[2] !== 'points' ? method === 'POST' : method === 'GET')) return roomAction(request, env, user, rm[1], rm[2] || 'view');
  if (path === '/api/tournaments' && method === 'POST') return tourCreate(request, env, user);
  if (path === '/api/tournaments' && method === 'GET') return tourList(env, user);
  const tr = path.match(/^\/api\/tournaments\/([A-Za-z0-9_-]{6,20})(?:\/(join|leave|start|finish|accept|ready))?$/);
  if (tr && (tr[2] ? method === 'POST' : method === 'GET')) return tourAction(request, env, user, tr[1], tr[2] || 'view');
  if (path === '/api/coach' && method === 'GET') return getCoach(env, user);
  if (path === '/api/find-elo' && method === 'GET') return findElo(env, user);
  if (path === '/api/past-self' && method === 'GET') return pastSelf(env, user);
  // Ask your coach (/coach/ask): the player's games to count, what Stockfish found in them, and a famous game with the same beginning.
  if (path === '/api/ask-coach' && method === 'GET') { await ensureReviewed(env); return json(await coachGames(env, user, (await planOf(env, user)).pro)); }
  if (path === '/api/ask-coach/moves' && method === 'GET') return json({ games: await coachMoves(env, user) });
  if (path === '/api/ask-coach/check' && method === 'POST') { const wrong = await saveCheck(env, user, await readJson(request)); return wrong ? err(wrong) : json({ ok: true }); }
  if (path === '/api/ask-coach/events' && method === 'GET') {
    const key = new Request('https://games.cache/coach-events-1'), kept = await caches.default.match(key).catch(() => null); if (kept) return json(await kept.json()); // the same for everybody
    const events = { events: await newsList(env) };
    if (events.events.length) await caches.default.put(key, new Response(JSON.stringify(events), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } })).catch(() => {});
    return json(events);
  }
  if (path === '/api/ask-coach/search' && method === 'GET') { // ?line=e4 e5, ?player=Tal, or neither: may this player look something up now?
    await ensureExtraTables(env);
    const q = new URL(request.url).searchParams, game = await gameGoing(env, user);
    if (game) return json({ playing: game });
    const year = /^\d{4}$/.test(q.get('year') || '') ? +q.get('year') : null; // ?a=Fischer&b=Spassky&year=1972, ?whole=the moves of a game, ?move=Nf3
    const find = async () => q.has('line') ? openingGames(env, q.get('line')) : q.has('player') ? playerGames(await publicGameList(env), q.get('player').slice(0, 60)) : q.has('a') ? pairGames(env, await publicGameList(env), q.get('a').slice(0, 60), (q.get('b') || '').slice(0, 60), year)
      : q.has('whole') ? gamesWith(env, q.get('whole').slice(0, 3000)) : moveCount(env, q.get('move'));
    if (q.has('who')) return json({ yes: isPlayer(await publicGameList(env), q.get('who').slice(0, 60)) });
    if (!['line', 'player', 'a', 'whole', 'move'].some(k => q.has(k))) return json({ ok: true });
    // The database allows only so many rows a day: an answer is the same for everybody and kept for six hours.
    const key = new Request('https://games.cache/coach-2?' + new URLSearchParams(['line', 'player', 'a', 'b', 'whole', 'move', 'year'].filter(k => q.has(k)).map(k => [k, k === 'line' || k === 'whole' || k === 'move' ? q.get(k) : q.get(k).toLowerCase()])));
    const kept = await caches.default.match(key).catch(() => null); if (kept) return json(await kept.json());
    // Counting a move reads every game, and "the whole game" can read many: a few a day for each player, and a limit for all together.
    if (q.has('whole') || q.has('move')) { const n = async k => (await countTry(env, [k], now(), 86400000))[0]; if (await n('coachscan:' + user.id) > 40 || await n('coachscan') > 300) return err('Enough for today.', 429); }
    const found = await find();
    if (found) await caches.default.put(key, new Response(JSON.stringify(found), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${LIST_HOURS * 3600}` } })).catch(() => {});
    return found ? json(found) : err('Bad question.');
  }
  if (path === '/api/ask-coach/unanswered' && method === 'POST') {
    const [asked] = await countTry(env, ['coachq:' + user.id], now(), 86400000); if (asked > 40) return json({ ok: true }); // a day
    await keepQuestion(env, (await readJson(request)).q); return json({ ok: true });
  }
  if (path === '/api/ask-coach/famous' && method === 'GET') return await ensureExtraTables(env), json({ game: await famousLike(env, new URL(request.url).searchParams.get('line') || '') });
  if (path === '/api/ladder' && method === 'GET') return json({ beaten: await ladderBeaten(env, user.id) });
  if (path === '/api/ladder/win' && method === 'POST') return ladderWin(request, env, user);
  if (path === '/api/visitor' && method === 'POST') return visitorAdopt(request, env, user);
  if (path === '/api/coach' && method === 'PUT') return putCoach(request, env, user);
  if (path === '/api/repertoire' && method === 'GET') return getRepertoire(env, user);
  if (path === '/api/repertoire' && method === 'PUT') return putRepertoire(request, env, user);
  if (path === '/api/progress' && method === 'GET') return progress(env, user, new URL(request.url));
  if (path === '/api/lessons/done' && method === 'GET') return lessonsDone(env, user);
  if (path === '/api/lessons/done' && method === 'POST') return lessonDone(request, env, user);
  if (path === '/api/letter' && (method === 'GET' || method === 'POST')) return letter(request, env, user);
  if (path === '/api/report' && method === 'GET') return report(env, user, new URL(request.url));
  if (path === '/api/year' && method === 'GET') {
    const q = new URL(request.url).searchParams, year = Number(q.get('year')), tz = parseInt(q.get('tz') || '0', 10);
    if (!Number.isInteger(year) || year < FIRST_YEAR || year > new Date().getUTCFullYear() + 1) return err('Bad year.');
    return json({ name: user.username, ...await yearData(env, user.id, year, tz >= -840 && tz <= 840 ? tz : 0) });
  }
  if (path === '/api/rating' && method === 'GET') { const r = await userRating(env, user.id); delete r.history; return json(r); }
  if (path === '/api/leaderboard' && method === 'GET') return leaderboard(env, user.role === 'admin' && new URL(request.url).searchParams.get('all') === '1');
  if (path === '/api/db/meta' && method === 'GET') return dbMeta(env);
  if (path === '/api/db/games' && method === 'GET') return dbList(env, new URL(request.url));
  const dm = path.match(/^\/api\/db\/games\/(\d+)$/);
  if (dm && method === 'GET') return dbGet(env, dm[1]);
  if (path === '/api/puzzles/me' && method === 'GET') return puzzlesMe(env, user);
  if (path === '/api/puzzles/themes' && method === 'GET') return puzzlesThemes(env, user);
  if (path === '/api/puzzles/result' && method === 'POST') return puzzlesResult(request, env, user);
  if (path === '/api/puzzles/daily' && (method === 'GET' || method === 'POST')) return dailyPuzzleApi(request, env, user);
  if (path === '/api/battles' && method === 'POST') return battleCreate(request, env, user);
  const bt = path.match(/^\/api\/battles\/([A-Za-z0-9_-]{6,20})(?:\/(join|score|rematch))?$/);
  if (bt && (bt[2] ? method === 'POST' : method === 'GET')) return battleAction(request, env, user, bt[1], bt[2] || 'view');
  if (path === '/api/plan' && method === 'GET') return planInfo(env, user);
  if (path === '/api/invites' && method === 'GET') return invitesInfo(env, user);
  if (path === '/api/quota' && method === 'POST') return quotaApi(request, env, user);
  if (path === '/api/pro/redeem' && method === 'POST') return redeemPro(request, env, user);
  if (path === '/api/pro/order' && method === 'POST') return createProOrder(request, env, user);
  if (path === '/api/pro/verify' && method === 'POST') return verifyProPayment(request, env, user);
  if (path === '/api/puzzles/rush' && method === 'POST') return puzzlesRush(request, env, user);
  if (path === '/api/puzzles/survival' && method === 'POST') return puzzlesSurvival(request, env, user);
  if (path === '/api/puzzles/leaderboard' && method === 'GET') return puzzlesLeaderboard(env);
  // The level test: start a new puzzle player's rating at their tested level (only before 10 puzzles).
  if (path === '/api/puzzles/seed' && method === 'POST') {
    const b = await readJson(request);
    if (!Number.isFinite(Number(b.rating))) return err('Bad rating.');
    const r = Math.round(Math.max(400, Math.min(2600, Number(b.rating))));
    const st = await puzzleStats(env, user);
    if (st.played >= 10) return json({ ok: false, kept: Math.round(st.rating), reason: 'You already have a puzzle rating from your puzzles.' });
    await env.DB.prepare('UPDATE puzzle_stats SET rating = ?, updated_at = ? WHERE user_id = ?').bind(r, now(), user.id).run();
    return json({ ok: true, rating: r });
  }
  if (path === '/api/quests/open' && method === 'POST') { const got = await openChest(env, user.id, (await readJson(request)).day); return got ? json(got) : err('There is no chest to open.'); }
  if (path === '/api/story' && method === 'GET') return storyWon(env, user);
  if (path === '/api/story' && method === 'POST') return storyAdopt(request, env, user);
  if (path === '/api/guess' && method === 'GET') return guessData(env, user);
  if (path === '/api/guess' && method === 'POST') return guessSave(request, env, user);
  if (path === '/api/school' && method === 'GET') return json(await schoolData(env, user));
  if (path === '/api/school' && method === 'POST') return schoolStep(request, env, user);
  if (path === '/api/opening-study' && method === 'GET') return json(await openingStudyData(env, user));
  if (path === '/api/opening-study' && method === 'POST') return openingStudyDone(request, env, user);
  if (path === '/api/traps' && method === 'GET') return json(await trapsData(env, user));
  if (path === '/api/traps' && method === 'POST') return trapsDone(request, env, user);
  if (path === '/api/mates' && method === 'GET') return json(await matesData(env, user));
  if (path === '/api/mates' && method === 'POST') return matesDone(request, env, user);
  if (path === '/api/endgame-ladder' && (method === 'GET' || method === 'POST')) return endgameLadder(request, env, user);
  if (path === '/api/won-game' && (method === 'GET' || method === 'POST')) return wonGame(request, env, user);
  if (path === '/api/training' && method === 'GET') return json(await trainingData(env, user, new URL(request.url).searchParams.get('today')));
  if (path === '/api/training' && method === 'POST') return trainingStart(request, env, user);
  if (path === '/api/training/step' && method === 'POST') return trainingStep(request, env, user);
  if (path === '/api/mistakes' && method === 'GET') return mistakesList(env, user, new URL(request.url).searchParams);
  if (path === '/api/mistakes' && method === 'POST') return mistakesSave(request, env, user);
  const mk = path.match(/^\/api\/mistakes\/(\d+)(\/result)?$/);
  if (mk && mk[2] && method === 'POST') return mistakesResult(request, env, user, mk[1]);
  if (mk && !mk[2] && method === 'DELETE') return mistakesDelete(env, user, mk[1]);
  if (path === '/api/tablebase' && method === 'GET') return tablebase(env, new URL(request.url));
  if (path === '/api/db/lichess' && method === 'GET') return lichessExplorer(env, new URL(request.url));
  if (path === '/api/db/lichess-pgn' && method === 'GET') return lichessGamePgn(env, new URL(request.url));
  if (path.startsWith('/api/db/') && method !== 'GET' || path === '/api/db/proxy') {
    if (user.role !== 'admin') return err('Admins only.', 403);
    if (path === '/api/db/import' && method === 'POST') return dbImport(request, env);
    if (path === '/api/db/delete' && method === 'POST') return dbDelete(request, env);
    if (path === '/api/db/proxy' && method === 'GET') return dbProxy(env, new URL(request.url));
    if (path === '/api/db/top-events' && method === 'POST') return json({ ok: true, ...(await importTopEvents(env)) });
  }

  if (path.startsWith('/api/admin/')) {
    if (user.role !== 'admin') return err('Admins only.', 403);
    if (path === '/api/admin/beta' || path.startsWith('/api/admin/beta/')) return BETA().admin(request, env, path);
    if (path === '/api/admin/codes' && method === 'GET') return adminListCodes(env);
    if (path === '/api/admin/coach-questions' && method === 'GET') return json({ questions: await unanswered(env) });
    if (path === '/api/admin/coach-questions' && method === 'POST') { await forgetQuestion(env, (await readJson(request)).q); return json({ questions: await unanswered(env) }); }
    if (path === '/api/admin/payments' && method === 'GET') return adminPayments(request, env);
    if (path === '/api/admin/pro-codes' && method === 'GET') return adminProCodes(env);
    if (path === '/api/admin/video-puzzles' && (method === 'GET' || method === 'POST')) return adminVideoPuzzles(request, env, method);
    { const vh = path.match(/^\/api\/admin\/video-puzzles\/(\d+)\/hide$/); if (vh && method === 'POST') { await ensureVideoTable(env); const b = await readJson(request); await env.DB.prepare('UPDATE video_puzzles SET hidden = ? WHERE id = ?').bind(b.hidden ? 1 : 0, parseInt(vh[1], 10)).run(); return json({ ok: true }); } }
    if (path === '/api/admin/pro-codes' && method === 'POST') return adminMakeProCodes(request, env, user);
    if (path === '/api/admin/codes' && method === 'POST') return adminCreateCodes(request, env, user);
    let m = path.match(/^\/api\/admin\/codes\/([A-Za-z0-9-]+)$/);
    if (m && method === 'DELETE') return adminRevokeCode(env, m[1]);
    if (path === '/api/admin/users' && method === 'GET') return adminListUsers(env);
    if (path === '/api/admin/dashboard' && method === 'GET') return adminDashboard(env, new URL(request.url));
    if (path === '/api/admin/gotw' && (method === 'GET' || method === 'POST')) return adminGotw(request, env);
    if (path === '/api/admin/spark' && method === 'GET') return json(await sparkCount(env));
    if (path === '/api/admin/spark/games' && method === 'GET') return new Response(await sparkFile(env), { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
    if (path === '/api/admin/backups' && method === 'GET') return adminBackups(env);
    if (path === '/api/admin/backups/step' && method === 'POST') return json(await backupStep(env, true));
    const bkm = path.match(/^\/api\/admin\/backups\/(\d{12})(?:\/(\d{1,4}))?$/);
    if (bkm && method === 'GET') return adminBackupPart(env, bkm[1], bkm[2] === undefined ? null : parseInt(bkm[2], 10));
    if (path === '/api/admin/errors' && method === 'GET') return adminErrors(env);
    if (path === '/api/admin/errors' && method === 'POST') return adminErrorsAction(request, env);
    if (path === '/api/admin/messages' && method === 'GET') return adminMessages(env);
    if (path === '/api/admin/messages' && method === 'POST') return adminMessageAction(request, env);
    if (path === '/api/admin/player-puzzles' && (method === 'GET' || method === 'POST')) return PP().admin(request, env);
    if (path === '/api/admin/player-reports' && method === 'GET') return adminReports(env);
    if (path === '/api/admin/player-reports' && method === 'POST') return adminReportAction(request, env);
    m = path.match(/^\/api\/admin\/users\/(\d+)$/);
    if (m && method === 'POST') return adminUpdateUser(request, env, user, m[1]);
    if (m && method === 'DELETE') return adminDeleteUser(env, user, m[1]);
  }
  return err('Not found.', 404);
}

// Cross-origin isolation (needed for SharedArrayBuffer in the Fairy-Stockfish engine).
function isolate(res) {
  const r = new Response(res.body, res);
  r.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  r.headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  r.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return r;
}
async function page(env, request, name) {
  const url = new URL(request.url);
  url.pathname = name;
  url.search = '';
  const r = isolate(await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET', headers: request.headers })));
  const version = r.headers.get('etag');
  if (r.status === 200 && version) r.headers.set('x-page-version', version.replace(/^W\//, ''));
  return r;
}
// A browser that has a page already sends the version it has (src/sw.js). If that is still the one, it doesn't get the whole
// page again, only word that it is the same. Pages that are filled in here have no version. An etag would do this by itself,
// but Cloudflare takes it off the pages of checkblitz.com.
function samePage(request, res) {
  const have = request.headers.get('x-have-page');
  if (!have || res.status !== 200 || res.headers.get('x-page-version') !== have) return res;
  const headers = new Headers(res.headers);
  for (const h of ['content-length', 'content-encoding', 'etag']) headers.delete(h);
  headers.set('x-page-same', '1');
  headers.set('cache-control', 'no-store');
  if (res.body) res.body.cancel().catch(() => {});
  return new Response(null, { status: 200, headers });
}
// A video file. Safari only plays videos from servers that answer Range requests with the asked-for part
// (206), and seeking needs it in every browser, so the part is cut out here if the asset server sent it all.
async function videoFile(env, request) {
  const res = await env.ASSETS.fetch(new Request(request.url, { method: 'GET' }));
  if (res.status !== 200) return isolate(res);
  const r = isolate(res);
  r.headers.set('content-type', 'video/mp4');
  r.headers.set('accept-ranges', 'bytes');
  r.headers.set('cache-control', 'public, max-age=86400');
  const m = (request.headers.get('range') || '').match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return request.method === 'HEAD' ? new Response(null, r) : r;
  const buf = await res.arrayBuffer(), size = buf.byteLength;
  const start = m[1] ? +m[1] : Math.max(0, size - +m[2]);
  const end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  const headers = new Headers(r.headers);
  if (start >= size || start > end) { headers.set('content-range', `bytes */${size}`); headers.delete('content-length'); return new Response(null, { status: 416, headers }); }
  headers.set('content-range', `bytes ${start}-${end}/${size}`);
  headers.set('content-length', String(end - start + 1));
  return new Response(request.method === 'HEAD' ? null : buf.slice(start, end + 1), { status: 206, headers });
}
// Public pages: fill in the site address (for search engines and link previews), and tell the
// offline cache not to keep them, so a logged-out page never replaces the app's saved copy of "/".
async function publicPage(res, origin) {
  if (!res.ok) return res;
  const r = new Response((await res.text()).split('__ORIGIN__').join(origin), res);
  r.headers.set('x-public-page', '1');
  r.headers.delete('x-page-version');
  r.headers.set('cache-control', 'no-cache');
  return r;
}
// A link that leads nowhere: say so, and show the way back.
// tools/build.mjs writes the same page to public/404.html, for the addresses that skip the Worker (run_worker_first in wrangler.jsonc).
// For an address that doesn't exist.
const nothingHere = request => request.headers.get('accept')?.includes('text/html') ? notFoundPage() : new Response('Not found', { status: 404 });
function notFoundPage(what) {
  return new Response(notFoundHtml(what),
    { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
function noDbPage() {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="font-family:system-ui;background:#fff6e2;color:#123a5c;padding:32px;max-width:560px;margin:auto">
<h2>Almost there: database not connected</h2>
<p>In Cloudflare, open this Pages project → <b>Settings</b> → <b>Bindings</b> → <b>Add</b> → <b>D1 database</b>.
Set <b>Variable name</b> to <code>DB</code>, choose <b>rook-replay-db</b>, save, then upload the zip again.</p></body>`,
    { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

// The private test page: src/beta.js.
const BETA = () => beta({ now, json, err, readJson, currentUser, getCookie, hashPassword, checkPassword, countTry, uncount, networkOf, shortHash, randomKey: () => b64(randomBytes(32)), safeEqual, page, isolate, nothingHere });
// Pages a visitor can use without an account (after choosing "Play now" for the home page).
const BOARD_LINK = /[?&](bf|challenge|coach|dbgame|explore|explorer|fen|findelo|import|ladder|legend|lichess|past|practice|review|school|story|strength)=/; // what src/app.js reads from the address
// Pages that are the same for everybody.
const OPEN_PAGES = new Set(['/tour', '/credits', '/contact', '/terms', '/refunds', '/privacy', '/game-of-the-week', '/gif']);
const GUEST_COOKIE = 'cb_guest=1; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
const GUEST_PAGES = new Set(['/', '/board', '/learning', '/playing', '/other', '/whats-new', '/coach', '/coach/ask', '/ladder', '/find-my-elo', '/pro', '/challenge', '/level', '/leaderboard', '/leagues', '/puzzles', '/puzzle-maker', '/lessons', '/school', '/opening-study', '/traps', '/mates', '/two-minute-lesson', '/won-game', '/games/guess', '/story', '/quests', '/passport', '/legends', '/legends/you', '/endgames', '/endgames/ladder', '/endgames/tablebase', '/tablebase', '/coords', '/vision', '/opening-quiz', '/clock', '/two-players', '/offline', '/analysis']);
// ------------------------------------------------------------ visitor stats
// One row per page view (pages only, not files or API calls), kept for 120 days, shown on the admin page.
// No cookies and no IP addresses are stored: a visitor is a hash of address + browser + day, so the same
// person counts once a day and can't be followed from one day to the next.
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|discord|telegram|embedly|curl|wget|python|httpclient/i;
const VISITS_TABLE = 'CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, path TEXT NOT NULL, ref TEXT, vid TEXT NOT NULL, member INTEGER NOT NULL DEFAULT 0, t INTEGER NOT NULL)';
async function logVisit(request, env, url) {
  const ua = request.headers.get('user-agent') || '';
  if (!ua || BOT_UA.test(ua) || request.headers.get('x-for-later')) return; // x-for-later: src/sw.js keeps the page for a time without internet, nobody opened it
  const t = now(), day = indiaDay(t);
  let path = url.pathname.replace(/\.html$/, '') || '/';
  if (path.startsWith('/g/')) path = '/g/…'; else if (path.startsWith('/p/')) path = '/p/…'; else if (path.startsWith('/duel/')) path = '/duel/…'; else if (path.startsWith('/play/')) path = '/play/…'; else if (/^\/(room|club)s?\//.test(path)) path = path.slice(0, path.indexOf('/', 1)) + '/…';
  let ref = (url.searchParams.get('utm_source') || '').slice(0, 40);
  if (!ref && path === '/puzzles' && url.searchParams.has('day')) ref = 'puzzle post'; // the link in the owner's daily post (src/post-text.js)
  if (!ref) { try { const r = new URL(request.headers.get('referer') || ''); if (r.hostname !== url.hostname && !r.hostname.endsWith('checkblitz.com')) ref = r.hostname.replace(/^www\./, ''); } catch (e) {} }
  const vid = (await sha256([request.headers.get('cf-connecting-ip') || '', ua, day].join('|'))).slice(0, 16);
  // 0: not logged in, 1: a player, 2: an admin (the dashboard leaves those out).
  const user = await currentUser(request, env), member = !user ? 0 : user.role === 'admin' ? 2 : 1;
  // "/" is counted for new visitors only: the dashboard reads a player's "/" as the board, which was there until
  // the board got its own address. For players and guests it is now the choice between Training, Just play and Other.
  if (path === '/' && (user || getCookie(request, 'cb_guest') === '1')) path = '/home';
  await env.DB.prepare(VISITS_TABLE).run();
  await env.DB.prepare('INSERT INTO visits (day, path, ref, vid, member, t) VALUES (?, ?, ?, ?, ?, ?)').bind(day, path, ref || null, vid, member, t).run();
  if (Math.random() < 0.02) {
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS visits_day ON visits (day)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_visits_t ON visits (t)').run(); // the dashboard asks by time
    await env.DB.prepare('DELETE FROM visits WHERE day < ?').bind(indiaDay(t - 120 * 86400 * 1000)).run();
  }
}
async function adminDashboard(env, url) {
  await env.DB.prepare(VISITS_TABLE).run();
  const days = parseInt(url.searchParams.get('days'), 10);
  return json(await dashboardData(env, [7, 30, 90].includes(days) ? days : 30, url.searchParams.get('admins') === '1'));
}

// ------------------------------------------------------------ endgame challenge stars, vision trainer scores
const LESSON_COUNT = 59; // kept in step with src/lesson-data.json by tools/build.mjs
const STARS_TABLE = 'CREATE TABLE IF NOT EXISTS endgame_stars (user_id INTEGER NOT NULL, challenge TEXT NOT NULL, stars INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, challenge))';
const VISION_TABLE = 'CREATE TABLE IF NOT EXISTS vision_best (user_id INTEGER NOT NULL, drill TEXT NOT NULL, best INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, drill))';
const VISION_DRILLS = ['hanging', 'checks', 'safe', 'open-easy', 'open-hard']; // vision drills and the opening quiz levels
async function endgameStars(request, env, user) {
  await env.DB.prepare(STARS_TABLE).run();
  if (request.method === 'GET') { // for another device of this player
    const { results } = await env.DB.prepare('SELECT challenge, stars FROM endgame_stars WHERE user_id = ?').bind(user.id).all();
    return json({ stars: Object.fromEntries(results.map(r => [r.challenge, r.stars])) });
  }
  const b = await readJson(request);
  const id = String(b.id || ''), n = parseInt(b.stars, 10);
  if (!CHALLENGES.some(c => c.id === id) || !(n >= 1 && n <= 3)) return err('Bad challenge.');
  await env.DB.prepare('INSERT INTO endgame_stars (user_id, challenge, stars, t) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, challenge) DO UPDATE SET stars = MAX(stars, excluded.stars), t = excluded.t')
    .bind(user.id, id, n, now()).run();
  return json({ ok: true });
}
async function visionBest(request, env, user) {
  await env.DB.prepare(VISION_TABLE).run();
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT drill, best FROM vision_best WHERE user_id = ?').bind(user.id).all();
    return json({ best: Object.fromEntries(results.map(r => [r.drill, r.best])) });
  }
  const b = await readJson(request);
  const drill = String(b.drill || ''), score = parseInt(b.score, 10);
  if (!VISION_DRILLS.includes(drill) || !(score >= 0 && score <= 150)) return err('Bad score.');
  await env.DB.prepare('INSERT INTO vision_best (user_id, drill, best, t) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, drill) DO UPDATE SET best = MAX(best, excluded.best), t = excluded.t')
    .bind(user.id, drill, score, now()).run();
  return visionBest(new Request(request.url), env, user);
}
// Counts for the newer badges. Each table may not exist yet, so every query is allowed to fail.
async function extraStats(env, userId) {
  const safe = async (fn, dflt) => { try { return await fn(); } catch (e) { return dflt; } };
  const [st, vis, bat, tours] = await Promise.all([
    safe(() => env.DB.prepare('SELECT COALESCE(SUM(stars), 0) AS total, COALESCE(SUM(stars = 3), 0) AS three FROM endgame_stars WHERE user_id = ?').bind(userId).first(), { total: 0, three: 0 }),
    safe(() => env.DB.prepare("SELECT COALESCE(MAX(CASE WHEN drill NOT LIKE 'open-%' THEN best END), 0) AS best, COALESCE(MAX(CASE WHEN drill LIKE 'open-%' THEN best END), 0) AS quiz FROM vision_best WHERE user_id = ?").bind(userId).first(), { best: 0, quiz: 0 }),
    safe(() => env.DB.prepare(`SELECT COUNT(*) AS played, COALESCE(SUM(CASE WHEN creator_id = ? THEN c_score > o_score ELSE o_score > c_score END), 0) AS won
      FROM puzzle_battles WHERE (creator_id = ? OR opponent_id = ?) AND starts_at IS NOT NULL AND starts_at + minutes * 60000 < ?`).bind(userId, userId, userId, now()).first(), { played: 0, won: 0 }),
    safe(async () => {
      await ensureTourTables(env);
      const { results } = await env.DB.prepare("SELECT t.id FROM tournaments t JOIN tournament_players p ON p.t_id = t.id AND p.user_id = ? WHERE t.status = 'finished' AND NOT EXISTS (SELECT 1 FROM team_battles b WHERE b.t_id = t.id) ORDER BY t.finished_at DESC LIMIT 30").bind(userId).all();
      let won = 0;
      for (const r of results) {
        const [pl, gm] = await Promise.all([
          env.DB.prepare('SELECT p.user_id, u.username FROM tournament_players p JOIN users u ON u.id = p.user_id WHERE p.t_id = ?').bind(r.id).all(),
          env.DB.prepare(`SELECT tg.white_id, tg.black_id, o.status, o.result, ${LATE_SQL} FROM tournament_games tg JOIN tournaments t ON t.id = tg.t_id LEFT JOIN online_games o ON o.id = tg.game_id WHERE tg.t_id = ?`).bind(r.id).all(),
        ]);
        const S = tourStandings(pl.results, gm.results);
        if (S.length && S[0].played && S.some(p => p.rank === 1 && p.id === userId)) won++;
      }
      return { played: results.length, won };
    }, { played: 0, won: 0 }),
  ]);
  return { stars: st.total, threeStars: st.three, vision: vis.best, quiz: vis.quiz || 0, battlesPlayed: bat.played, battlesWon: bat.won, toursPlayed: tours.played, toursWon: tours.won };
}

// ------------------------------------------------------------ password recovery codes
// An email address is only optional (src/reset-email.js), so each account gets a recovery code (shown once, when it's made). With
// the username and the code, anyone who forgot their password can choose a new one; the code is then used
// up and a new one is shown. Only a hash of the code is stored. Admins can also set a new password.
const RECOVERY_TABLE = 'CREATE TABLE IF NOT EXISTS recovery_codes (user_id INTEGER PRIMARY KEY, code_hash TEXT NOT NULL, created_at INTEGER NOT NULL)';
const normRecovery = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function makeRecoveryCode() {
  const r = randomBytes(12); let s = '';
  for (const b of r) s += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return s.match(/.{4}/g).join('-');
}
async function newRecoveryCode(env, userId) {
  await env.DB.prepare(RECOVERY_TABLE).run();
  const code = makeRecoveryCode();
  await env.DB.prepare('INSERT INTO recovery_codes (user_id, code_hash, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash, created_at = excluded.created_at')
    .bind(userId, await sha256('recovery:' + userId + ':' + normRecovery(code)), now()).run();
  return code;
}
async function hasRecovery(env, userId) {
  try { return !!(await env.DB.prepare('SELECT 1 FROM recovery_codes WHERE user_id = ?').bind(userId).first()); }
  catch (e) { return false; } // table not made yet
}
// Logged in: make a new code (the old one stops working). Asks for the password, so someone using a
// logged-in device for a minute can't take over the account.
async function recoveryCreate(request, env, user) {
  const b = await readJson(request);
  const wrong = await confirmPassword(env, user.id, String(b.password || ''), 'That password is not right.');
  if (wrong) return wrong;
  return json({ ok: true, code: await newRecoveryCode(env, user.id) });
}
async function recover(request, env) {
  const b = await readJson(request);
  const username = String(b.username || '').trim(), code = normRecovery(b.code), password = String(b.password || '');
  if (password.length < 8) return err('The new password must be at least 8 characters.');
  if (password.length > 200) return err('The new password can’t be longer than 200 characters.');
  // Only by network: a code is far too long to guess, and a limit for each name would let anyone keep its owner out.
  const t = now(), net = await shortHash('recover:' + networkOf(request));
  const [netTries, tries] = await countTry(env, [`r:${net}`, `r:${net}:${await shortHash('name:' + username.toLowerCase())}`], t, 3600000);
  if (netTries > 10 || tries > 5) return err('Too many tries. Please wait an hour and try again.', 429);
  const wrong = 'That username and recovery code don’t match.';
  const u = await env.DB.prepare('SELECT id, username, role, disabled FROM users WHERE username = ?').bind(username).first();
  await env.DB.prepare(RECOVERY_TABLE).run();
  const rc = u ? await env.DB.prepare('SELECT code_hash FROM recovery_codes WHERE user_id = ?').bind(u.id).first() : null;
  if (!u || !rc || code.length !== 12 || !safeEqual(new TextEncoder().encode(await sha256('recovery:' + u.id + ':' + code)), new TextEncoder().encode(rc.code_hash))) return err(wrong, 403);
  if (u.disabled) return err('This account has been disabled.', 403);
  const fresh = await hashPassword(password);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?').bind(fresh.hash, fresh.salt, t, u.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
  ]);
  await clearTries(env, u);
  const next = await newRecoveryCode(env, u.id);
  await adoptFriendGames(env, request, u.id);
  const cookie = await startSession(env, u.id);
  return json({ ok: true, code: next, user: { id: u.id, username: u.username, role: u.role } }, 200, { 'set-cookie': cookie });
}

// Or by email, for players who added an address (src/reset-email.js).
const resetApi = resetEmails({ now, json, err, readJson, sha256, shortHash, hashPassword, randomBytes, confirmPassword, countTry, uncount, networkOf, startSession, adoptFriendGames, clearTries, ensureNotices: env => ensureNotices(env), logError });

// Logging in with a fingerprint, face or screen lock (src/passkeys.js).
const passkeyApi = passkeys({ now, json, err, readJson, shortHash, randomBytes, getCookie, currentUser, confirmPassword, countTry, uncount, networkOf, logIn, ensureNotices: env => ensureNotices(env), NO_PASSWORD });

// ------------------------------------------------------------ weekly leaderboards
// The week starts on Monday at midnight, India time. Admin accounts are left off, like the other boards.
const IST_MS = 5.5 * 3600000;
function weekStart(t = now()) {
  const day = Math.floor((t + IST_MS) / DAY), dow = (day + 3) % 7; // 1 Jan 1970 was a Thursday; Monday = 0
  return (day - dow) * DAY - IST_MS;
}
async function weeklyLeaderboard(env) {
  const start = weekStart(), end = start + 7 * DAY;
  await ensureLate(env);
  const [games, rated, pz, late] = await Promise.all([
    env.DB.prepare(`SELECT u.username, g.user_id, COUNT(*) AS games, SUM(g.result = 'win') AS wins, SUM(g.result = 'draw') AS draws, SUM(g.result = 'loss') AS losses
      FROM games g JOIN users u ON u.id = g.user_id WHERE g.created_at >= ? AND u.role != 'admin' AND u.disabled = 0 AND g.preset IS NOT NULL AND COALESCE(g.extra, '') NOT LIKE '%${NOT_REAL}%' AND ${inWeek('game', 'g.id', start)} GROUP BY g.user_id`).bind(start).all(),
    env.DB.prepare(RATED_SQL + ' AND user_id IN (SELECT DISTINCT user_id FROM games WHERE created_at >= ?) ORDER BY user_id, created_at, id').bind(start).all(),
    env.DB.prepare(`SELECT u.username, COUNT(*) AS tried, SUM(a.ok) AS solved FROM puzzle_attempts a JOIN users u ON u.id = a.user_id
      WHERE a.created_at >= ? AND u.role != 'admin' AND u.disabled = 0 AND ${inWeek('puzzle', 'a.id', start)} GROUP BY a.user_id`).bind(start).all(),
    env.DB.prepare("SELECT id FROM late_results WHERE kind = 'game' AND ended < ?").bind(start).all(),
  ]);
  const old = new Set(late.results.map(l => l.id));
  const byUser = new Map();
  for (const g of rated.results) { if (!byUser.has(g.user_id)) byUser.set(g.user_id, []); byUser.get(g.user_id).push(g); }
  const bots = games.results.map(p => {
    const R = byUser.has(p.user_id) ? ratingFrom(byUser.get(p.user_id)) : null;
    const change = R ? R.history.filter(h => Number(h.t) >= start && !old.has(h.id)).reduce((a, h) => a + h.d, 0) : 0;
    return { username: p.username, games: p.games, wins: p.wins, draws: p.draws, losses: p.losses, points: p.wins + p.draws / 2, ratingChange: Math.round(change) };
  }).sort((a, b) => b.points - a.points || b.ratingChange - a.ratingChange || b.games - a.games).slice(0, 50);
  const puzzles = pz.results.map(p => ({ username: p.username, solved: p.solved || 0, tried: p.tried })).filter(p => p.solved)
    .sort((a, b) => b.solved - a.solved || a.tried - b.tried).slice(0, 50);
  return json({ start, end, bots, puzzles });
}

// ------------------------------------------------------------ puzzle battles (race a friend)
// One player makes a battle and sends the link; when a friend joins, a 5-second countdown starts and both
// race through the same puzzles (the list comes from a shared random seed, so both browsers pick the same
// ones) for 3 or 5 minutes. Three mistakes and you're out. Most puzzles solved wins. Scores are sent as
// you play, and each browser polls to show the other player's score.
const BATTLE_TABLE = `CREATE TABLE IF NOT EXISTS puzzle_battles (id TEXT PRIMARY KEY, creator_id INTEGER NOT NULL, opponent_id INTEGER, seed INTEGER NOT NULL, minutes INTEGER NOT NULL,
  starts_at INTEGER, c_score INTEGER NOT NULL DEFAULT 0, o_score INTEGER NOT NULL DEFAULT 0, c_miss INTEGER NOT NULL DEFAULT 0, o_miss INTEGER NOT NULL DEFAULT 0,
  c_done INTEGER NOT NULL DEFAULT 0, o_done INTEGER NOT NULL DEFAULT 0, rematch_id TEXT, created_at INTEGER NOT NULL)`;
const BATTLE_COUNTDOWN = 5000, BATTLE_STRIKES = 3, BATTLES_A_DAY = 200;
const battleEnd = b => b.starts_at ? b.starts_at + b.minutes * 60000 : null;
function battleStatus(b, t = now()) {
  if (!b.opponent_id || !b.starts_at) return 'waiting';
  if (t < b.starts_at) return 'countdown';
  if (t >= battleEnd(b) + 1500 || (b.c_done && b.o_done)) return 'finished';
  return 'playing';
}
async function battleView(env, b, user) {
  const ids = [b.creator_id, b.opponent_id].filter(Boolean);
  const { results } = await env.DB.prepare(`SELECT id, username FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  const nm = Object.fromEntries(results.map(u => [u.id, u.username]));
  const t = now(), status = battleStatus(b, t);
  const you = user.id === b.creator_id ? 'c' : user.id === b.opponent_id ? 'o' : null;
  const side = k => ({ name: nm[k === 'c' ? b.creator_id : b.opponent_id] || null, score: b[k + '_score'], misses: b[k + '_miss'], done: !!b[k + '_done'] || status === 'finished' });
  let winner = null;
  if (status === 'finished') winner = b.c_score === b.o_score ? 'draw' : b.c_score > b.o_score ? 'c' : 'o';
  return { id: b.id, minutes: b.minutes, seed: b.seed, status, startsAt: b.starts_at, endsAt: battleEnd(b), now: t, you, strikes: BATTLE_STRIKES,
    c: side('c'), o: side('o'), winner, rematch: b.rematch_id };
}
async function battleCreate(request, env, user) {
  await env.DB.prepare(BATTLE_TABLE).run();
  const b = await readJson(request);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM puzzle_battles WHERE creator_id = ? AND created_at > ?').bind(user.id, now() - DAY).first();
  if (n.n >= BATTLES_A_DAY) return err('You’ve made a lot of battles today. Please try again tomorrow.', 429);
  const id = newToken().slice(0, 10), seed = randomBytes(4).reduce((a, x) => a * 256 + x, 0) >>> 0;
  await env.DB.prepare('INSERT INTO puzzle_battles (id, creator_id, seed, minutes, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, user.id, seed, b.minutes === 5 ? 5 : 3, now()).run();
  return json({ id });
}
async function battleAction(request, env, user, id, action) {
  await env.DB.prepare(BATTLE_TABLE).run();
  const b = await env.DB.prepare('SELECT * FROM puzzle_battles WHERE id = ?').bind(id).first();
  if (!b) return err('Battle not found.', 404);
  if (action === 'view') return json(await battleView(env, b, user));
  if (action === 'join') {
    if (b.creator_id === user.id) return err('Send the link to a friend — you can’t battle yourself.', 400);
    if (b.opponent_id && b.opponent_id !== user.id) return err('Someone else already joined this battle.', 409);
    if (!b.opponent_id) {
      const apart = await blockedApart(env, user, [b.creator_id], 'You can’t join this battle.');
      if (apart) return apart;
      const r = await env.DB.prepare('UPDATE puzzle_battles SET opponent_id = ?, starts_at = ? WHERE id = ? AND opponent_id IS NULL').bind(user.id, now() + BATTLE_COUNTDOWN, id).run();
      if (r.meta.changes !== 1) return err('Someone else already joined this battle.', 409);
    }
    return json(await battleView(env, await env.DB.prepare('SELECT * FROM puzzle_battles WHERE id = ?').bind(id).first(), user));
  }
  const k = user.id === b.creator_id ? 'c' : user.id === b.opponent_id ? 'o' : null;
  if (!k) return err('You are not in this battle.', 403);
  if (action === 'score') {
    // Accepted while the battle runs, and for a few seconds after time runs out (for the last puzzle in flight).
    const st = battleStatus(b), t = now(), lateOk = t >= battleEnd(b) && t < battleEnd(b) + 5000;
    if (b[k + '_done'] || st === 'waiting' || st === 'countdown' || (st === 'finished' && !lateOk)) return json(await battleView(env, b, user));
    const body = await readJson(request);
    // Scores only go up, by at most one puzzle per second of play (a simple check against made-up scores).
    const maxScore = Math.max(0, Math.floor((Math.min(now(), battleEnd(b)) - b.starts_at) / 1000));
    const score = Math.max(b[k + '_score'], Math.min(maxScore, parseInt(body.score, 10) || 0));
    const miss = Math.max(b[k + '_miss'], Math.min(BATTLE_STRIKES, parseInt(body.misses, 10) || 0));
    const done = body.done || miss >= BATTLE_STRIKES ? 1 : b[k + '_done'];
    await env.DB.prepare(`UPDATE puzzle_battles SET ${k}_score = ?, ${k}_miss = ?, ${k}_done = ? WHERE id = ?`).bind(score, miss, done, id).run();
    return json(await battleView(env, await env.DB.prepare('SELECT * FROM puzzle_battles WHERE id = ?').bind(id).first(), user));
  }
  if (action === 'rematch') {
    if (battleStatus(b) !== 'finished') return err('The battle is still going.', 409);
    if (b.rematch_id) return json({ id: b.rematch_id });
    const apart = await blockedApart(env, user, [b.creator_id, b.opponent_id], 'You can’t start a rematch of this battle.');
    if (apart) return apart;
    if (!(await env.DB.prepare('SELECT 1 FROM users WHERE id = ? AND disabled = 0').bind(k === 'c' ? b.opponent_id : b.creator_id).first())) return err('This player isn’t on CheckBlitz any more.', 409);
    const nid = newToken().slice(0, 10), seed = randomBytes(4).reduce((a, x) => a * 256 + x, 0) >>> 0;
    // Both players are already in, so it starts after a short countdown (a little longer, so the other player's page notices).
    await env.DB.prepare('INSERT INTO puzzle_battles (id, creator_id, opponent_id, seed, minutes, starts_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(nid, user.id, k === 'c' ? b.opponent_id : b.creator_id, seed, b.minutes, now() + 8000, now()).run();
    await env.DB.prepare('UPDATE puzzle_battles SET rematch_id = ? WHERE id = ? AND rematch_id IS NULL').bind(nid, id).run();
    const after = await env.DB.prepare('SELECT rematch_id FROM puzzle_battles WHERE id = ?').bind(id).first();
    return json({ id: after.rematch_id });
  }
  return err('Unknown action.', 400);
}

// ------------------------------------------------------------ game of the week (public page)
// Players opt in (profile page) to let their games be featured: the page shows their username. Each week
// (Monday to Sunday, India time) the best rated win against a bot is picked: the stronger the bot, the
// better, with a bonus for brilliant moves found in a review. An admin can pick a different game.
const GOTW_TABLES = [
  'CREATE TABLE IF NOT EXISTS feature_optin (user_id INTEGER PRIMARY KEY, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS gotw (week_start INTEGER PRIMARY KEY, game_id INTEGER NOT NULL, picked_by TEXT NOT NULL, t INTEGER NOT NULL)',
];
async function ensureGotw(env) { await env.DB.batch(GOTW_TABLES.map(q => env.DB.prepare(q))); }
async function gotwCandidates(env, start, limit = 5) {
  await Promise.all([ensureFeatureTables(env), ensureLate(env)]);
  const { results } = await env.DB.prepare(`SELECT g.id, g.preset, g.ply_count, g.created_at, g.player_color, g.termination, u.username, COALESCE(rc.brilliant, 0) AS brilliant
    FROM games g JOIN users u ON u.id = g.user_id JOIN feature_optin f ON f.user_id = g.user_id
    LEFT JOIN review_counts rc ON rc.game_id = g.id AND rc.user_id = g.user_id
    WHERE g.created_at >= ? AND g.created_at < ? AND g.result = 'win' AND g.ply_count >= 20 AND g.extra LIKE '%"rated":true%' AND u.disabled = 0 AND ${inWeek('game', 'g.id', start)}`).bind(start, start + 7 * DAY).all();
  return results.map(r => ({ ...r, score: (botElo(r.preset) || 0) + 150 * r.brilliant - r.ply_count })).sort((a, b) => b.score - a.score).slice(0, limit);
}
async function gotwGame(env, id) {
  const g = await env.DB.prepare(`SELECT g.id, g.variant, g.start_fen, g.moves, g.player_color, g.preset, g.result, g.termination, g.ply_count, g.created_at, g.opening, u.username,
    COALESCE(rc.brilliant, 0) AS brilliant, (SELECT 1 FROM feature_optin f WHERE f.user_id = g.user_id) AS optin
    FROM games g JOIN users u ON u.id = g.user_id LEFT JOIN review_counts rc ON rc.game_id = g.id AND rc.user_id = g.user_id WHERE g.id = ?`).bind(id).first();
  if (!g || !g.optin) return null; // the player has turned featuring off since
  return { id: g.id, variant: g.variant, startFen: g.start_fen, moves: g.moves ? g.moves.split(' ') : [], you: g.player_color, player: g.username,
    bot: g.preset === 'max' ? 'Stockfish (full strength)' : botElo(g.preset) ? `Stockfish ${botElo(g.preset)}` : 'Stockfish', result: g.result,
    termination: publicEnding(g.termination), plies: g.ply_count, date: g.created_at, opening: publicOpening(g.opening), brilliant: g.brilliant };
}
// The pick for a finished week (made and saved the first time someone asks).
async function gotwPick(env, start) {
  const have = await env.DB.prepare('SELECT game_id FROM gotw WHERE week_start = ?').bind(start).first();
  if (have) return have.game_id;
  if (start + 7 * DAY > now()) return null; // the week isn't over yet
  const [top] = await gotwCandidates(env, start, 1);
  if (!top) return null;
  await env.DB.prepare("INSERT OR IGNORE INTO gotw (week_start, game_id, picked_by, t) VALUES (?, ?, 'auto', ?)").bind(start, top.id, now()).run();
  return top.id;
}
async function gotwApi(env) {
  await ensureGotw(env);
  const last = weekStart() - 7 * DAY;
  await gotwPick(env, last);
  const { results } = await env.DB.prepare('SELECT week_start, game_id FROM gotw ORDER BY week_start DESC LIMIT 12').all();
  const weeks = [];
  for (const w of results) { const g = await gotwGame(env, w.game_id); if (g) weeks.push({ start: w.week_start, game: g }); }
  return json({ weeks, thisWeekEnds: weekStart() + 7 * DAY }, 200, { 'cache-control': 'public, max-age=60' });
}
async function featureOptin(request, env, user) {
  await ensureGotw(env);
  if (request.method === 'POST') {
    const b = await readJson(request);
    if (b.on) await env.DB.prepare('INSERT OR IGNORE INTO feature_optin (user_id, t) VALUES (?, ?)').bind(user.id, now()).run();
    else await env.DB.prepare('DELETE FROM feature_optin WHERE user_id = ?').bind(user.id).run();
  }
  const r = await env.DB.prepare('SELECT 1 FROM feature_optin WHERE user_id = ?').bind(user.id).first();
  return json({ on: !!r });
}
async function adminGotw(request, env) {
  await ensureGotw(env);
  const last = weekStart() - 7 * DAY;
  if (request.method === 'POST') {
    const b = await readJson(request), id = parseInt(b.gameId, 10), start = parseInt(b.week, 10);
    if (![last, weekStart()].includes(start)) return err('You can pick for last week or this week.');
    const g = await gotwGame(env, id); if (!g) return err('That game can’t be featured (the player hasn’t allowed it).', 400);
    await env.DB.prepare("INSERT INTO gotw (week_start, game_id, picked_by, t) VALUES (?, ?, 'admin', ?) ON CONFLICT(week_start) DO UPDATE SET game_id = excluded.game_id, picked_by = 'admin', t = excluded.t")
      .bind(start, id, now()).run();
  }
  const out = [];
  for (const start of [last, weekStart()]) {
    const cur = await env.DB.prepare('SELECT game_id, picked_by FROM gotw WHERE week_start = ?').bind(start).first();
    out.push({ start, picked: cur ? cur.game_id : null, pickedBy: cur ? cur.picked_by : null, candidates: await gotwCandidates(env, start, 8) });
  }
  return json({ weeks: out });
}

// ------------------------------------------------------------ daily backups
// Cloudflare already keeps every minute of the last 7 days (D1 Time Travel). On top of that, a copy of the
// database is written to Workers KV (binding BACKUPS) about once a day: kept 15 days, and copies made on the
// 1st of a month for 190 days. Each cron run copies one slice (~150 KB) so a run never uses much CPU; a full
// copy takes a few runs. Sessions (log-in tokens), visit logs, daily usage counters and preview pictures are
// left out, and so is the chat in rooms, so it is really gone when its room is deleted: they can't be needed to rebuild the site. Admins can list and download copies on the admin page.
const BK_SKIP = new Set(['beta_settings', 'beta_expected', 'sessions', 'visits', 'usage', 'signup_log', 'share_images', 'errors', 'email_codes', 'reset_links', 'room_messages', 'room_wrong_codes', 'turn_alerts', 'turn_sent', 'sqlite_sequence']);
const BK_BUDGET = 150000, BK_PAGE = 250;
const bkCell = v => v instanceof ArrayBuffer ? { $b64: b64(v) } : Array.isArray(v) ? { $b64: b64(new Uint8Array(v)) } : v;
async function backupStep(env, force = false) {
  if (!env.BACKUPS) return { error: 'Backups are not connected.' };
  const t = now();
  let st = await env.BACKUPS.get('bk:state', 'json');
  if (!st || st.done) {
    if (st && st.done && !force && t - st.started < 20 * 3600000) return st;
    const { results } = await env.DB.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
    const tables = results.filter(r => !BK_SKIP.has(r.name) && !/^(sqlite_|_cf_)/.test(r.name));
    st = { id: new Date(t).toISOString().slice(0, 16).replace(/\D/g, ''), started: t, tables: tables.map(r => ({ name: r.name, sql: r.sql, rows: 0, rowid: !/WITHOUT ROWID/i.test(r.sql) })),
      ti: 0, after: 0, chunk: 0, bytes: 0, done: false };
  }
  const ttl = new Date(st.started).getUTCDate() === 1 ? 190 * 86400 : 15 * 86400;
  const parts = []; let size = 0;
  while (st.ti < st.tables.length && size < BK_BUDGET) {
    const tb = st.tables[st.ti], name = '"' + tb.name.replace(/"/g, '""') + '"';
    const q = tb.rowid ? env.DB.prepare(`SELECT rowid AS __rowid, * FROM ${name} WHERE rowid > ? ORDER BY rowid LIMIT ${BK_PAGE}`).bind(st.after)
      : env.DB.prepare(`SELECT * FROM ${name} LIMIT ${BK_PAGE} OFFSET ?`).bind(st.after);
    const { results } = await q.all();
    if (results.length) {
      const rows = results.map(r => { const o = {}; for (const k in r) if (k !== '__rowid') o[k] = bkCell(r[k]); return o; });
      const text = JSON.stringify(rows);
      parts.push({ table: tb.name, rows }); size += text.length; tb.rows += rows.length;
      st.after = tb.rowid ? results[results.length - 1].__rowid : st.after + results.length;
    }
    if (results.length < BK_PAGE) { st.ti++; st.after = 0; }
  }
  if (parts.length) {
    await env.BACKUPS.put(`bk:c:${st.id}:${st.chunk}`, JSON.stringify(parts), { expirationTtl: ttl });
    st.chunk++; st.bytes += size;
  }
  if (st.ti >= st.tables.length) {
    st.done = true; st.finished = now();
    const manifest = { id: st.id, started: st.started, finished: st.finished, chunks: st.chunk, bytes: st.bytes, keepDays: ttl / 86400,
      tables: st.tables.map(x => ({ name: x.name, sql: x.sql, rows: x.rows })) };
    await env.BACKUPS.put(`bk:m:${st.id}`, JSON.stringify(manifest), { expirationTtl: ttl,
      metadata: { started: st.started, finished: st.finished, chunks: st.chunk, bytes: st.bytes, rows: st.tables.reduce((a, x) => a + x.rows, 0), keepDays: ttl / 86400 } });
  }
  await env.BACKUPS.put('bk:state', JSON.stringify(st));
  return st;
}
async function adminBackups(env) {
  if (!env.BACKUPS) return json({ connected: false, backups: [] });
  const [list, st] = await Promise.all([env.BACKUPS.list({ prefix: 'bk:m:' }), env.BACKUPS.get('bk:state', 'json')]);
  const backups = list.keys.map(k => ({ id: k.name.slice(5), ...(k.metadata || {}) })).sort((a, b) => b.started - a.started);
  const progress = st && !st.done ? { id: st.id, started: st.started, tables: st.tables.length, tablesDone: st.ti, chunks: st.chunk } : null;
  return json({ connected: true, backups, progress });
}
async function adminBackupPart(env, id, part) {
  if (!env.BACKUPS || !/^\d{12}$/.test(id)) return err('Not found.', 404);
  const v = await env.BACKUPS.get(part === null ? `bk:m:${id}` : `bk:c:${id}:${part}`);
  return v === null ? err('Not found.', 404) : new Response(v, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

// ------------------------------------------------------------ error alerts
// Errors from the server and from visitors' browsers are kept (one row per distinct error and page, with a
// count) so they show up on the admin page. No IP addresses are stored. Old rows go after 30 days.
const ERRORS_TABLE = 'CREATE TABLE IF NOT EXISTS errors (sig TEXT PRIMARY KEY, kind TEXT NOT NULL, path TEXT, message TEXT NOT NULL, detail TEXT, ua TEXT, user_id INTEGER, count INTEGER NOT NULL, first_t INTEGER NOT NULL, last_t INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)';
const ERROR_DAYS = 30; // as the privacy page says
// Runs with the timed jobs, so old rows also go when there are no new errors.
async function errorCleanup(env) {
  await env.DB.prepare(ERRORS_TABLE).run();
  await env.DB.prepare('DELETE FROM errors WHERE last_t < ?').bind(now() - ERROR_DAYS * 86400000).run();
}
async function logError(env, kind, path, message, detail, ua, userId) {
  try {
    if (!env.DB) return;
    message = String(message || 'Unknown error').slice(0, 300); detail = detail ? String(detail).slice(0, 1500) : null;
    path = String(path || '').replace(/\?.*$/, '').replace(/^\/(play|g|games|tournaments|rooms?|clubs?|duel|beta|api\/(?:rooms|online|games|tournaments|battles|duels|mistakes))\/[^/]+/, '/$1/…').slice(0, 120);
    const sig = (await sha256([kind, path, message].join('|'))).slice(0, 24), t = now();
    await env.DB.prepare(ERRORS_TABLE).run();
    await env.DB.prepare('DELETE FROM errors WHERE last_t < ?').bind(t - ERROR_DAYS * 86400000).run();
    // Anyone can send reports, so a flood of made-up ones is cut off: 200 new ones an hour, and only the latest 1000 are kept.
    // One that is already on the list still counts.
    if (kind === 'browser') {
      const n = await env.DB.prepare("SELECT SUM(first_t > ?2) AS lately, SUM(sig = ?1) AS known FROM errors WHERE kind = 'browser'").bind(sig, t - 3600000).first();
      if (!n.known && n.lately >= 200) return;
      if (!n.known) await env.DB.prepare("DELETE FROM errors WHERE sig IN (SELECT sig FROM errors WHERE kind = 'browser' ORDER BY last_t DESC LIMIT -1 OFFSET 999)").run();
    }
    await env.DB.prepare(`INSERT INTO errors (sig, kind, path, message, detail, ua, user_id, count, first_t, last_t) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(sig) DO UPDATE SET count = count + 1, last_t = excluded.last_t, detail = excluded.detail, ua = excluded.ua, user_id = excluded.user_id, seen = 0`)
      .bind(sig, kind, path, message, detail, ua ? String(ua).slice(0, 200) : null, userId || null, t, t).run();
  } catch (e) { console.log('logError failed', e && e.message); }
}
async function browserError(request, env) {
  let b; try { b = await readJson(request); } catch (e) { return json({ ok: false }); }
  const u = await currentUser(request, env).catch(() => null);
  await logError(env, 'browser', b.path, b.message, [b.source, b.stack].filter(Boolean).join('\n'), request.headers.get('user-agent'), u && u.id);
  return json({ ok: true });
}
async function adminErrors(env) {
  await env.DB.prepare(ERRORS_TABLE).run();
  const { results } = await env.DB.prepare('SELECT sig, kind, path, message, detail, ua, count, first_t, last_t, seen FROM errors ORDER BY last_t DESC LIMIT 60').all();
  return json({ errors: results, unseen: results.filter(r => !r.seen).length });
}
async function adminErrorsAction(request, env) {
  await env.DB.prepare(ERRORS_TABLE).run();
  const b = await readJson(request);
  if (b.action === 'seen') await env.DB.prepare('UPDATE errors SET seen = 1').run();
  else if (b.action === 'clear') await env.DB.prepare('DELETE FROM errors').run();
  return adminErrors(env);
}

// ------------------------------------------------------------ notices for one player
// A short message for one player, shown under the menu on the next page they open (see showNotice in src/nav.html)
// until they close it or have had time to read it. Only one is given at a time, the oldest first.
let noticesReady = false;
async function ensureNotices(env) {
  if (noticesReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, created_at INTEGER NOT NULL, seen_at INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_notices_user ON notices(user_id, seen_at)'),
  ]);
  noticesReady = true;
}
async function nextNotice(env, user, zone) {
  await ensureNotices(env);
  if (user.role !== 'admin') { // admins always have Pro
    try { await ensurePlanTables(env); await ensureReviewed(env); proFree(env) ? await freeNotice(env, user.id, now()) : await trialNotice(env, user.id, now(), zone || 'Asia/Kolkata', FREE_LIMITS); }
    catch (e) { await logError(env, 'server', 'trial notice', e && e.message, e && e.stack); }
  }
  return await env.DB.prepare('SELECT id, kind, title, body FROM notices WHERE user_id = ? AND seen_at IS NULL ORDER BY id LIMIT 1').bind(user.id).first() || sparkQuestion(env, user.id);
}
// "Help train Spark" (src/spark.js): the player's answer, from the question or from Settings.
async function sparkSetting(request, env, user) {
  if (request.method === 'POST') {
    const { on } = await readJson(request);
    if (typeof on !== 'boolean') return err('Bad choice.');
    if (on && !sparkAsks(env)) return err('We don’t use players’ games for Spark any more.', 409); // from a page that was still open
    await setSparkChoice(env, user.id, on, now());
  }
  return json(await sparkChoice(env, user.id));
}
async function noticeSeen(request, env, user) {
  await ensureNotices(env);
  const id = parseInt((await readJson(request)).id, 10);
  if (!(id > 0)) return err('Bad notice.');
  await env.DB.prepare('UPDATE notices SET seen_at = ? WHERE id = ? AND user_id = ? AND seen_at IS NULL').bind(now(), id, user.id).run();
  return json({ ok: true });
}

// ------------------------------------------------------------ contact form
// Messages go to the admin page (there is no site email yet). At most 5 messages per network a day.
const CONTACT_TABLE = 'CREATE TABLE IF NOT EXISTS contact_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, user_id INTEGER, name TEXT, reply_to TEXT, topic TEXT, message TEXT NOT NULL, ip_hash TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)';
// Spam check: Cloudflare Turnstile (https://developers.cloudflare.com/turnstile/). It is on only when the Worker
// has a secret called TURNSTILE_SECRET (Cloudflare > Workers > learn > Settings > Variables and Secrets). Without
// it the contact page has no widget and nothing is checked, so the form always works. Never put the secret in this
// file: the repository is public. The site key below is public by design.
const TURNSTILE_SITE_KEY = '0x4AAAAAAG8dFCORg9ngeTNo';
const TURNSTILE_HOSTS = ['checkblitz.com', 'www.checkblitz.com'];
// Returns null when the visitor passed, or the error response to send back.
async function turnstileProblem(request, env, token, action) {
  if (!env.TURNSTILE_SECRET) return null;
  if (typeof token !== 'string' || !token || token.length > 2048) return err('The spam check wasn’t finished. Please reload the page and try again.', 403);
  let r;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: request.headers.get('cf-connecting-ip') || '' }),
    });
    r = await res.json();
  } catch (e) {
    console.error('Turnstile: could not reach siteverify', String(e));
    return err('The spam check isn’t answering right now. Please try again in a minute.', 503);
  }
  if (r.success && r.action === action && TURNSTILE_HOSTS.includes(r.hostname)) return null;
  const codes = r['error-codes'] || [];
  console.error('Turnstile: refused', JSON.stringify({ codes, action: r.action, hostname: r.hostname }));
  if (codes.some(c => c === 'invalid-input-secret' || c === 'missing-input-secret')) return err('The spam check isn’t set up correctly on our side. Please try again later.', 503);
  return err('The spam check didn’t pass. Please try again.', 403);
}
// The contact page, with the widget's site key filled in when the check is on. The widget comes from another
// site, which the cross-origin isolation headers would block; this page doesn't use the engine, so it goes without them.
async function contactPage(res, env) {
  const on = !!env.TURNSTILE_SECRET;
  const r = new Response((await res.text()).replace('__TURNSTILE_KEY__', on ? TURNSTILE_SITE_KEY : ''), res);
  if (on) for (const h of ['Cross-Origin-Opener-Policy', 'Cross-Origin-Embedder-Policy']) r.headers.delete(h);
  return r;
}
// The number of a message, for the person who sent it and for /admin. It is worked out from what is saved with the message, so
// it isn't stored, and it says nothing about how many messages there are. It opens nothing: it's only for talking about a message.
async function ticketOf(m) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ticket:${m.id}:${m.t}:${m.ip_hash}`)));
  return 'CB-' + [...bytes.slice(0, 6)].map(x => '23456789BCDFGHJKMNPQRSTVWXZ'[x % 27]).join(''); // no letters that look like digits, and no vowels, so no words
}
async function contactSend(request, env) {
  const b = await readJson(request);
  if (b.website) return json({ ok: true, reply: contactReply('other', null, String(b.email || '').slice(0, 120)) }); // honeypot: bots fill in the hidden field
  const message = String(b.message || '').trim();
  if (message.length < 5) return err('Please write a message.');
  if (message.length > 3000) return err('Please keep your message under 3,000 characters.');
  const replyTo = String(b.email || '').trim().slice(0, 120);
  if (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo)) return err('That email address doesn’t look right.');
  await env.DB.prepare(CONTACT_TABLE).run();
  const ipHash = (await sha256('contact:' + networkOf(request))).slice(0, 32), t = now();
  const topic = ['help', 'payment', 'refund', 'bug', 'idea', 'other'].includes(b.topic) ? b.topic : 'other';
  const u = await currentUser(request, env).catch(() => null);
  const sent = async m => json({ ok: true, reply: contactReply(topic, u && u.username, replyTo, await ticketOf(m)) });
  // The same message again is a re-send after a lost answer (its Turnstile token is used up by then): it's already here.
  const same = 'SELECT id, t, ip_hash FROM contact_messages WHERE ip_hash = ? AND t > ? AND topic = ? AND message = ? AND reply_to IS ? AND (user_id IS NULL OR ? IS NULL OR user_id = ?)', sameIs = [ipHash, t - 86400000, topic, message, replyTo || null, u && u.id, u && u.id];
  const here = await env.DB.prepare(same).bind(...sameIs).first();
  if (here) {
    // They logged in and sent it again, as the first answer says: now we know whose it is and can write back.
    if (u) await env.DB.prepare('UPDATE contact_messages SET user_id = ? WHERE id = ? AND user_id IS NULL').bind(u.id, here.id).run();
    return sent(here);
  }
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM contact_messages WHERE ip_hash = ? AND t > ?').bind(ipHash, t - 86400000).first();
  if (n.n >= 5) return err('You’ve sent a lot of messages today. Please try again tomorrow.', 429);
  const spam = await turnstileProblem(request, env, b.turnstile, 'contact');
  if (spam) return spam;
  await env.DB.prepare(`INSERT INTO contact_messages (t, user_id, name, reply_to, topic, message, ip_hash) SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (${same})`)
    .bind(t, u ? u.id : null, String(b.name || '').trim().slice(0, 80) || null, replyTo || null, topic, message, ipHash, ...sameIs).run();
  return sent(await env.DB.prepare(same).bind(...sameIs).first());
}
// The "done" column: 0 = open, 1 = closed without a thank-you, 2 = fixed, and the player was thanked on the site.
// The thank-you for a fixed message. It repeats the start of what they wrote, so they know which message it is about.
function thanksFor(m) {
  const said = Array.from(m.message.replace(/\s+/g, ' ').trim());
  return {
    title: m.topic === 'idea' ? 'Thank you for your idea! It’s now part of CheckBlitz.' : 'Thank you for telling us! The problem you wrote about is fixed.',
    quote: 'You wrote: “' + (said.length > 90 ? said.slice(0, 90).join('').trim() + '…' : said.join('')) + '”',
  };
}
async function adminMessages(env) {
  await env.DB.prepare(CONTACT_TABLE).run();
  const { results } = await env.DB.prepare(`SELECT m.id, m.t, m.ip_hash, m.name, m.reply_to, m.topic, m.message, m.done, u.username FROM contact_messages m LEFT JOIN users u ON u.id = m.user_id
    ORDER BY m.done > 0, m.t DESC LIMIT 100`).all();
  return json({ emails: await complaintList(env), messages: await Promise.all(results.map(async ({ ip_hash, ...m }) => ({ ...m, ticket: await ticketOf({ ...m, ip_hash }), thanks: thanksFor(m) }))), open: results.filter(m => !m.done).length });
}
async function adminMessageAction(request, env) {
  await env.DB.prepare(CONTACT_TABLE).run();
  const b = await readJson(request), id = parseInt(b.id, 10);
  if (b.action === 'done') await env.DB.prepare('UPDATE contact_messages SET done = 1 WHERE id = ? AND done = 0').bind(id).run();
  else if (b.action === 'thank') {
    const m = await env.DB.prepare('SELECT m.topic, m.message, m.done, u.id AS uid FROM contact_messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.id = ?').bind(id).first();
    if (!m) return err('That message is gone.', 404);
    if (!m.uid) return err('This message didn’t come from an account, so there is nobody to show a thank-you to.');
    const note = String(b.note || '').trim();
    if (note.length > 300) return err('Please keep the note under 300 characters.');
    await ensureNotices(env);
    const th = thanksFor(m);
    // Together, and only while it isn't thanked yet, so pressing twice can't thank someone twice.
    await env.DB.batch([
      env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) SELECT user_id, 'fixed', ?, ?, ? FROM contact_messages WHERE id = ? AND done < 2")
        .bind(th.title, th.quote + (note ? '\n' + note : ''), now(), id),
      env.DB.prepare('UPDATE contact_messages SET done = 2 WHERE id = ?').bind(id),
    ]);
  }
  else if (b.action === 'delete') await env.DB.prepare('DELETE FROM contact_messages WHERE id = ?').bind(id).run();
  return adminMessages(env);
}

export default {
  // An email to complaints@checkblitz.com.
  email: (message, env) => complaintEmail(message, env, { now, hash: async s => (await sha256(s)).slice(0, 32), ticketOf, logError }),
  // Cron trigger (see wrangler.jsonc): add finished games from World Championships and other top events.
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    // Daily puzzle reminders: several runs in the evening (India time), each sending to up to 40 people.
    if (event.cron === REMINDER_CRON) { ctx.waitUntil(sendDailyReminders(env).catch(e => console.log('reminders failed', e && e.message))); return; }
    ctx.waitUntil(importTopEvents(env).catch(e => console.log('top-event import failed', e && e.message)));
    ctx.waitUntil(updateNews(env, LICHESS_UA).catch(e => logError(env, 'server', 'cron: chess events', e && e.message, e && e.stack)));
    ctx.waitUntil(complaintCleanup(env, now()).catch(e => logError(env, 'server', 'cron: complaint emails', e && e.message, e && e.stack)));
    if (resetMode(env)) ctx.waitUntil(resetCleanup(env, now()).catch(e => logError(env, 'server', 'cron: reset links', e && e.message, e && e.stack)));
    ctx.waitUntil(errorCleanup(env).catch(e => console.log('error clean-up failed', e && e.message)));
    ctx.waitUntil(challengeCleanup(env).catch(e => logError(env, 'server', 'cron: challenges', e && e.message, e && e.stack)));
    ctx.waitUntil(watchCleanup(env).catch(e => logError(env, 'server', 'cron: watchers', e && e.message, e && e.stack)));
    ctx.waitUntil(guestCleanup(env).then(() => duelCleanup(env)).catch(e => logError(env, 'server', 'cron: guests', e && e.message, e && e.stack)));
    ctx.waitUntil(turnCleanup(env).catch(e => logError(env, 'server', 'cron: alerts', e && e.message, e && e.stack)));
    ctx.waitUntil(roomCleanup(env).catch(e => logError(env, 'server', 'cron: rooms', e && e.message, e && e.stack)));
    ctx.waitUntil(ensureNotices(env).then(() => closeSeasons(env, now())).catch(e => logError(env, 'server', 'cron: leagues', e && e.message, e && e.stack)));
    ctx.waitUntil(ensureNotices(env).then(() => tellAboutLetters(env, now())).catch(e => logError(env, 'server', 'cron: letters', e && e.message, e && e.stack)));
    ctx.waitUntil(backupStep(env).catch(e => logError(env, 'backup', 'cron', e && e.message, e && e.stack)));
  },
  async fetch(request, env, ctx) {
    let res;
    try { res = await handle(request, env, ctx); }
    catch (e) {
      if (ctx) ctx.waitUntil(logError(env, 'server', new URL(request.url).pathname, e && e.message, e && e.stack, request.headers.get('user-agent')));
      const read = request.method === 'GET' || request.method === 'HEAD';
      if (read && !new URL(request.url).pathname.startsWith('/api/')) return protect(new Response(restingHtml(), { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '300' } }), '/');
      return new Response('Something went wrong. Please try again in a minute.', { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    res = protect(res, new URL(request.url).pathname);
    try {
      const url = new URL(request.url);
      if (request.method === 'GET' && env.DB && ctx && res.status === 200 && !url.pathname.startsWith('/api/') && (res.headers.get('content-type') || '').includes('text/html')) ctx.waitUntil(logVisit(request, env, url).catch(() => {}));
    } catch (e) {}
    return samePage(request, res);
  },
};
// Tells the browser to keep other websites from showing our pages inside theirs (only the daily puzzle is made for that),
// not to guess file types, and not to give other sites the full address of the page a player comes from.
function protect(res, path) {
  if (res.status === 101) return res;
  const r = new Response(res.body, res), h = r.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  if (!h.has('Referrer-Policy')) h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (path !== '/embed/daily') {
    h.set('X-Frame-Options', 'SAMEORIGIN');
    if (!h.has('Content-Security-Policy')) h.set('Content-Security-Policy', "frame-ancestors 'self'");
  }
  return r;
}
async function handle(request, env, ctx, gated) {
  {
    const url = new URL(request.url);
    let path = url.pathname;
    // An update that is only for testers so far (src/beta-updates.js).
    if (!gated && env.DB && BETA().touches(path)) return BETA().gate(request, env, path, () => handle(request, env, ctx, true));

    // The site lives at checkblitz.com: the old workers.dev address, www. and plain http:// forward there,
    // keeping the rest of the address. Only page loads (GET/HEAD) move; anything else (a game in progress on an old tab,
    // say) keeps working where it is.
    const host = url.hostname;
    if ((host.endsWith('.workers.dev') || host === 'www.checkblitz.com' || (host === 'checkblitz.com' && url.protocol === 'http:')) && (request.method === 'GET' || request.method === 'HEAD')) {
      return Response.redirect('https://checkblitz.com' + url.pathname + url.search, 301);
    }

    // A famous game's moves, for the GIF maker (open to everyone, like the game pages).
    { const pg = path.match(/^\/api\/public\/game\/(\d+)$/); if (pg && env.DB) {
      const g = await env.DB.prepare(`SELECT white, black, result, year, event, moves FROM db_games WHERE id = ? AND source IN ${PUBLIC_SOURCES}`).bind(parseInt(pg[1], 10)).first();
      return g ? json(g) : err('Game not found.', 404);
    } }
    if (path.startsWith('/api/')) {
      if (!env.DB) return err('Database not connected.', 503);
      try { return await handleApi(request, env, path, ctx); }
      catch (e) {
        if (!(e && e.message === 'Expected JSON')) { const p = logError(env, 'server', path, e && e.message, e && e.stack, request.headers.get('user-agent')); if (ctx) ctx.waitUntil(p); else await p; }
        return e && e.message === 'Expected JSON' ? err('Expected JSON.') : err('Something went wrong.', 500); }
    }

    // Engine files (public). Served with cross-origin isolation so the variant engine can use threads.
    if ((path.startsWith('/engine/') || path.startsWith('/data/')) && request.method === 'GET') return isolate(await env.ASSETS.fetch(request));
    // Piece sets (public SVG files).
    if (/^\/pieces\/[a-z-]+\/[wb][KQRBNP]\.svg$/.test(path) && request.method === 'GET') {
      const r = isolate(await env.ASSETS.fetch(request));
      if (r.ok) r.headers.set('cache-control', 'public, max-age=86400');
      return r;
    }
    // Install-as-app files (public, so the home-screen icon works before logging in).
    if ((path === '/manifest.webmanifest' || path === '/sw.js' || /^\/icons\/[a-z0-9-]+\.png$/.test(path)) && request.method === 'GET') {
      const r = isolate(await env.ASSETS.fetch(request));
      if (path === '/sw.js') r.headers.set('cache-control', 'no-cache');
      if (path === '/manifest.webmanifest') r.headers.set('content-type', 'application/manifest+json');
      return r;
    }

    // Landing-page screenshots (public).
    if (/^\/landing\/[a-z-]+\.webp$/.test(path) && request.method === 'GET') {
      const r = isolate(await env.ASSETS.fetch(request));
      if (r.ok) r.headers.set('cache-control', 'public, max-age=86400');
      return r;
    }
    // The tour video on the landing page (public).
    if (/^\/video\/[a-z0-9-]+\.mp4$/.test(path) && (request.method === 'GET' || request.method === 'HEAD')) return videoFile(env, request);
    // Search engines: only the public pages are listed; everything else needs a login anyway.
    // The embeddable daily puzzle (shown inside other websites) and the page that explains it.
    if ((path === '/embed/daily' || path === '/embed') && (request.method === 'GET' || request.method === 'HEAD')) {
      const res = await env.ASSETS.fetch(new Request(new URL(path === '/embed' ? '/embedinfo' : '/embed', url).toString(), { headers: request.headers }));
      const r = new Response(res.body, res);
      r.headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
      if (path === '/embed/daily') { r.headers.set('Content-Security-Policy', 'frame-ancestors *'); r.headers.set('Cache-Control', 'public, max-age=600'); r.headers.delete('X-Frame-Options'); }
      return r;
    }
    if (path === '/sitemap-games.xml' && env.DB) return gamesSitemap(env);
    if (env.DB && (path === '/games' || path === '/games/')) return gamesIndex(env, request);
    if (path === '/islands') return Response.redirect(new URL('/', request.url).toString(), 302); // the old map with five islands
    // The list of video puzzles was removed; old links to it go to the puzzles page.
    if (path === '/videos' || path === '/videos/') return Response.redirect(new URL('/puzzles', request.url).toString(), 302);
    { const vm = path.match(/^\/v\/(\d+)$/); if (vm && env.DB) return videoPuzzlePage(env, request, parseInt(vm[1], 10)); }
    { const pm = path.match(PP_PAGE); if (pm && env.DB && (request.method === 'GET' || request.method === 'HEAD')) return PP().show(request, env, await currentUser(request, env), pm[1], url.origin); }
    { const dm = path.match(DU_PAGE); if (dm && env.DB && (request.method === 'GET' || request.method === 'HEAD')) return DU().show(request, env, await currentUser(request, env), dm[1], url.origin); }
    { const gm = path.match(/^\/games\/(\d+)(?:-[a-z0-9-]*)?$/); if (gm && env.DB) return gamePage(env, request, parseInt(gm[1], 10)); }
    if (path === '/robots.txt') return new Response(`User-agent: *\nAllow: /$\nAllow: /level$\nAllow: /find-my-elo$\nAllow: /embed$\nAllow: /privacy\nAllow: /credits\nAllow: /terms$\nAllow: /refunds$\nAllow: /contact$\nAllow: /game-of-the-week$\nAllow: /vision$\nAllow: /opening-quiz$\nAllow: /api/gotw$\nAllow: /openings/\nAllow: /learn/\nAllow: /puzzles$\nAllow: /lessons$\nAllow: /learning$\nAllow: /playing$\nAllow: /other$\nAllow: /whats-new$\nAllow: /school$\nAllow: /opening-study$\nAllow: /traps$\nAllow: /mates$\nAllow: /two-minute-lesson$\nAllow: /two-players$\nAllow: /won-game$\nAllow: /story$\nAllow: /legends$\nAllow: /endgames$\nAllow: /endgames/ladder$\nAllow: /endgames/tablebase$\nAllow: /coords$\nAllow: /analysis$\nAllow: /games\nAllow: /tour$\nAllow: /video/\nAllow: /v/\nAllow: /gif$\nAllow: /challenge$\nAllow: /data/\nAllow: /sitemap.xml\nAllow: /pieces/\nAllow: /icons/\nAllow: /landing/\nDisallow: /\n\nSitemap: ${url.origin}/sitemap.xml\nSitemap: ${url.origin}/sitemap-games.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
    if (path === '/sitemap.xml') return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${url.origin}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n  <url><loc>${url.origin}/privacy</loc><changefreq>yearly</changefreq><priority>0.3</priority></url>\n</urlset>\n`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });

    // Normalise page paths so /index.html, /admin.html etc. can't skip the checks.
    const clean = path.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
    if (BETA_PATH.test(path) && env.DB) return BETA().show(request, env, clean.replace(/(.)\/$/, '$1')); // the private test page (src/beta.js)
    // A player's own year in chess: nobody else can open it.
    if (clean === '/year' && request.method === 'GET') {
      if (!env.DB) return noDbPage();
      return await currentUser(request, env) ? page(env, request, '/year') : redirect('/login?next=/year');
    }
    if (path === '/openings' || path === '/learn') return Response.redirect(new URL(path + '/', request.url).toString(), 301);
    if (/^\/g\/[A-Za-z0-9_-]{8,20}\.jpg$/.test(path) && request.method === 'GET') return env.DB ? shareImage(env, path.slice(3, -4)) : noDbPage();
    if (/^\/g\/[A-Za-z0-9_-]{8,20}$/.test(path) && request.method === 'GET') return env.DB ? sharePageWithPreview(await page(env, request, '/share'), env, path.slice(3), url.origin) : noDbPage();
    if (/^\/battle\/[A-Za-z0-9_-]{6,20}$/.test(path) && request.method === 'GET') {
      if (!env.DB) return noDbPage();
      const u = await currentUser(request, env);
      return redirect(u ? '/puzzles?battle=' + path.slice(8) : '/login?signup=1&next=' + encodeURIComponent(path));
    }
    if (/^\/tournaments\/[A-Za-z0-9_-]{6,20}$/.test(path) && request.method === 'GET') {
      if (!env.DB) return noDbPage();
      const u = await currentUser(request, env);
      return u ? page(env, request, '/tournaments') : redirect('/login?signup=1&next=' + encodeURIComponent(path));
    }
    // /room/<code> is the link people share; /rooms/<id> is the room itself, for the people in it. The same for clubs.
    if (/^\/(room|club)\/[A-Za-z0-9-]{1,20}$|^\/(room|club)s\/[A-Za-z0-9_-]{12}$/.test(path) && request.method === 'GET') {
      if (!env.DB) return noDbPage();
      const u = await currentUser(request, env);
      return u ? page(env, request, '/rooms') : redirect('/login?signup=1&next=' + encodeURIComponent(path));
    }
    if (/^\/play\/[A-Za-z0-9_-]{6,20}$/.test(path) && request.method === 'GET') {
      if (!env.DB) return noDbPage();
      const u = await currentUser(request, env), id = path.slice(6);
      await ensureExtraTables(env);
      // Without an account: an invite link opens the game. Games of a room, a tournament or the friends list need a log-in.
      if (!u && !(await isLinkGame(env, id)) && !(await friendGuest(request, env))) return redirect('/login?next=' + encodeURIComponent(path));
      const res = await page(env, request, '/play');
      return u ? res : invitePage(res, env, id, url.origin);
    }
    // Open to visitors too: they are asked to log in when they join.
    if (clean === '/holiday' && env.DB) return await currentUser(request, env) ? page(env, request, '/holiday') : publicPage(await page(env, request, '/holiday'), url.origin);
    const isPage = clean === '/guest' || clean === '/' || clean === '/board' || clean === '/learning' || clean === '/playing' || clean === '/other' || clean === '/whats-new' || clean === '/login' || clean === '/reset-password' || clean === '/admin' || clean === '/admin/puzzle' || clean === '/stats' || clean === '/database' || clean === '/bughouse' || clean === '/puzzles' || clean === '/endgames' || clean === '/lessons' || clean === '/clock' || clean === '/two-players' || clean === '/offline' || clean === '/profile' || clean === '/settings' || clean === '/friends' || clean === '/rivals' || clean === '/coords' || clean === '/vision' || clean === '/coach' || clean === '/coach/ask' || clean === '/ladder' || clean === '/opening-study' || clean === '/traps' || clean === '/mates' || clean === '/two-minute-lesson' || clean === '/won-game' || clean === '/puzzle-maker' || clean === '/story' || clean === '/quests' || clean === '/passport' || clean === '/legends' || clean === '/legends/you' || clean === '/games/guess' || clean === '/find-my-elo' || clean === '/opening-quiz' || clean === '/achievements' || clean === '/analysis' || clean === '/repertoire' || clean === '/play' || clean === '/tournaments' || clean === '/rooms' || clean === '/clubs' || clean === '/endgames/ladder' || clean === '/endgames/tablebase' || clean === '/tablebase' || clean === '/blindfold' || clean === '/tour' || clean === '/privacy' || clean === '/credits' || clean === '/terms' || clean === '/refunds' || clean === '/contact' || clean === '/game-of-the-week' || clean === '/report' || clean === '/training' || clean === '/school' || clean === '/pro' || clean === '/gif' || clean === '/challenge' || clean === '/level' || clean === '/leaderboard' || clean === '/leagues' || clean === '/embed' || /^\/(invite|games)(\/|$)/.test(clean);
    if (!isPage) {
      // Only the three pages exist; block direct access to anything else except the favicon.
      if (clean === '/favicon.ico') return Response.redirect(new URL('/icons/favicon-32.png', request.url).toString(), 302);
      return nothingHere(request);
    }
    if (!env.DB) return noDbPage();

    // If the database gives no answer, nobody knows who this is. The pages anyone may open are still shown, the way they look to someone
    // who plays: they work like without internet (a game is kept on the device and saved later). Everything else says it is taking a break.
    let user, resting = false;
    try { user = await currentUser(request, env); }
    catch (e) {
      if (!GUEST_PAGES.has(clean) && !OPEN_PAGES.has(clean)) throw e;
      user = null; resting = true;
      if (ctx) ctx.waitUntil(logError(env, 'server', path, e && e.message, e && e.stack, request.headers.get('user-agent')).catch(() => {}));
    }
    if (clean === '/login') { const nx = url.searchParams.get('next'); return user ? redirect(nx && /^\/[A-Za-z0-9/_?=&%.,+~-]*$/.test(nx) && !nx.startsWith('//') ? nx : '/') : withGoogle(env, await page(env, request, '/login')); }
    // The link in an email. It works on any device, also one where someone is logged in.
    if (clean === '/reset-password') return resetMode(env) ? withGoogle(env, await page(env, request, '/login')) : redirect('/login');
    if (clean === '/tour') return publicPage(await page(env, request, '/tour'), url.origin);
    if (clean === '/credits') return publicPage(await page(env, request, '/credits'), url.origin);
    if (clean === '/contact') return contactPage(await publicPage(await page(env, request, clean), url.origin), env);
    if (clean === '/terms' || clean === '/refunds' || clean === '/privacy') return sparkWords(env, await mailWords(env, await sellerWords(env, await payWords(env, await freeWords(env, await publicPage(await page(env, request, clean), url.origin))))));
    if (clean === '/game-of-the-week') return publicPage(await page(env, request, '/gotw'), url.origin);
    // Logged-out visitors: the home page shows the landing page, unless they chose a side or "Play now" (/guest), which
    // lets them play the bots and use puzzles, lessons, endgames, the analysis board and the trainers without an
    // account. Games, ratings and stats need an account.
    if (clean === '/guest') {
      const keep = new URLSearchParams();
      for (const k of ['practice', 'fen', 'side', 'strength', 'coach', 'ladder', 'findelo']) if (url.searchParams.get(k)) keep.set(k, url.searchParams.get(k).slice(0, 120));
      // to: the side they picked on the opening page before they came to the log-in page (src/login.html).
      const side = ['/learning', '/playing'].find(p => p === url.searchParams.get('to'));
      const to = side || '/board' + (keep.toString() ? '?' + keep.toString() : '');
      return user ? redirect(to) : new Response(null, { status: 302, headers: { location: to, 'set-cookie': GUEST_COOKIE } });
    }
    // A friend's invite link: remember who sent it (30 days) and open sign-up.
    const inv = clean.match(/^\/invite\/([A-Za-z0-9_-]{3,20})$/);
    if (inv) return new Response(null, { status: 302, headers: { location: user ? '/' : '/login?signup=1&ref=' + inv[1], 'set-cookie': `cb_ref=${inv[1]}; Path=/; Max-Age=2592000; SameSite=Lax; Secure` } });
    const guest = resting || (!user && getCookie(request, 'cb_guest') === '1');
    // The board was at "/" until the home page became the choice between Training, Just play and Other. Old links still open it.
    if (clean === '/' && BOARD_LINK.test(url.search)) return redirect('/board' + url.search);
    if (!user && clean === '/' && !guest) return publicPage(await page(env, request, '/welcome'), url.origin);
    if (clean === '/gif') return page(env, request, '/gif');
    if (!user && !GUEST_PAGES.has(clean)) return redirect('/login?next=' + encodeURIComponent(clean + url.search));
    if (clean === '/admin') return user.role === 'admin' ? page(env, request, '/admin') : redirect('/');
    if (clean === '/admin/puzzle') return user.role === 'admin' ? page(env, request, '/post') : redirect('/');
    if (clean === '/stats') return page(env, request, '/stats');
    if (clean === '/database') return page(env, request, '/database');
    if (clean === '/bughouse') return page(env, request, '/bughouse');
    if (clean === '/puzzles') return page(env, request, '/puzzles');
    if (clean === '/puzzle-maker') return page(env, request, '/puzzle-maker');
    if (clean === '/endgames/ladder') return page(env, request, '/endgame-ladder');
    if (clean === '/endgames/tablebase') return page(env, request, '/tablebase');
    if (clean === '/tablebase') return redirect('/endgames/tablebase' + new URL(request.url).search);
    if (clean === '/endgames') return page(env, request, '/endgames');
    if (clean === '/lessons') return page(env, request, '/lessons');
    if (clean === '/clock') return page(env, request, '/clock');
    if (clean === '/two-players') return page(env, request, '/two-players');
    if (clean === '/offline') return page(env, request, '/offline');
    if (clean === '/profile') return page(env, request, '/profile');
    if (clean === '/settings') return withGoogle(env, await page(env, request, '/settings'));
    if (clean === '/friends') return page(env, request, '/friends');
    if (clean === '/rivals') return page(env, request, '/rivals');
    if (clean === '/coords') return page(env, request, '/coords');
    if (clean === '/vision') return page(env, request, '/vision');
    if (clean === '/coach') return page(env, request, '/coach');
    if (clean === '/coach/ask') return page(env, request, '/ask-coach');
    if (clean === '/ladder') return page(env, request, '/ladder');
    if (clean === '/story') return page(env, request, '/story');
    if (clean === '/quests') return page(env, request, '/quests');
    if (clean === '/passport') return page(env, request, '/passport');
    if (clean === '/legends') return page(env, request, '/legends');
    if (clean === '/legends/you') return page(env, request, '/past-self');
    if (clean === '/games/guess') return page(env, request, '/guess');
    if (clean === '/find-my-elo') return page(env, request, '/find-my-elo');
    if (clean === '/opening-quiz') return page(env, request, '/quiz');
    if (clean === '/achievements') return page(env, request, '/achievements');
    if (clean === '/blindfold') return page(env, request, '/blindfold');
    if (clean === '/report') return page(env, request, '/report');
    if (clean === '/training') return page(env, request, '/training');
    if (clean === '/school') return freeWords(env, await page(env, request, '/school'));
    if (clean === '/opening-study') return page(env, request, '/opening-study');
    if (clean === '/traps') return page(env, request, '/traps');
    if (clean === '/mates') return page(env, request, '/mates');
    if (clean === '/two-minute-lesson') return page(env, request, '/two-minute-lesson');
    if (clean === '/won-game') return page(env, request, '/won-game');
    if (clean === '/pro') {
      // When payments are switched on, the Pro page loads Razorpay's checkout from razorpay.com, which the
      // cross-origin isolation headers would block; the Pro page doesn't use the engine, so it goes without them.
      const r = await payWords(env, await freeWords(env, await page(env, request, '/pro')));
      r.headers.delete('x-page-version'); // filled in here
      if (paymentsOn(env)) for (const h of ['Cross-Origin-Opener-Policy', 'Cross-Origin-Embedder-Policy']) r.headers.delete(h);
      return r;
    }
    if (clean === '/challenge') return page(env, request, '/challenge');
    if (clean === '/level') return page(env, request, '/level');
    if (clean === '/leaderboard') return page(env, request, '/leaderboard');
    if (clean === '/leagues') return page(env, request, '/leagues');
    if (clean === '/board') return page(env, request, '/');
    if (clean === '/learning' || clean === '/playing' || clean === '/other' || clean === '/whats-new') {
      const r = await page(env, request, clean);
      if (!user && !guest) r.headers.append('set-cookie', GUEST_COOKIE);
      return r;
    }
    if (clean === '/analysis') return page(env, request, '/analysis');
    if (clean === '/repertoire') return page(env, request, '/repertoire');
    if (clean === '/play') return page(env, request, '/play');
    if (clean === '/tournaments') return page(env, request, '/tournaments');
    if (clean === '/rooms' || clean === '/clubs') return page(env, request, '/rooms');
    return page(env, request, '/home');
  }
}
