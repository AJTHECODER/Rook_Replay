// Choosing a new password by email. A player can add an email address in Settings (never a must). Anyone who forgets their
// password types that address on the log-in page and gets a link that works once.
// Many players are children, so the address itself is never saved: only a one-way code of it and a hint such as p•••@example.com.
// The address is typed again whenever an email has to go to it, and the code tells which accounts it belongs to. Several
// accounts can share one, because brothers and sisters may use the same parent's address.
//
// The emails go out through Resend (https://resend.com/docs/api-reference/emails/send-email). It is off until the Worker secret
// RESEND_API_KEY is there: a key with "Sending access" for checkblitz.com only. Never put it in this file: the repository is
// public. Then RESET_EMAILS in wrangler.jsonc decides who gets it: 'test' = only admins see it in Settings, and the log-in
// page only offers it at /login?reset=email, 'on' = everyone, empty = nobody.
// Click tracking has to stay off at Resend: it would send players through another address before they reach the link.
const FROM = 'CheckBlitz <no-reply@checkblitz.com>';
const SITE = 'https://checkblitz.com';
const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const WORKS_FOR = 30 * MINUTE; // links and codes; the emails and the pages say so too
const CODE_TRIES = 5, ACCOUNTS_EACH = 5; // wrong codes, and accounts that can share one address
const CODES_A_DAY = 5, LINKS_AN_HOUR = 3, LINKS_A_DAY = 6, ASKS_AN_HOUR = 30; // for one player or address, for one address (twice), from one network (a whole school may share it)
// Resend's free plan sends 100 emails a day and 3,000 a month; 95 a day stays under both. Codes, which can wait, get no more
// than 60 of them, so a forgotten password still gets its link. One network gets 20 of each, so nobody can use them all up.
const EMAILS_A_DAY = 95, CODES_A_DAY_ALL = 60, FROM_ONE_NETWORK = 20;

export const resetMode = env => (env.RESET_EMAILS === 'on' || env.RESET_EMAILS === 'test') && env.RESEND_API_KEY ? env.RESET_EMAILS : '';

// Only plain letters: some others turn into a plain one in small letters (the Kelvin sign into k), and a link must never go
// to an address that only looks like the player's. The email is sent to exactly what comes out here.
export function cleanEmail(text) {
  const e = String(text || '').trim();
  return e.length <= 120 && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(e) ? e.toLowerCase() : '';
}
export const hintOf = email => email[0] + '•••' + email.slice(email.lastIndexOf('@'));

export const codeEmail = (username, code) => ({
  subject: 'Your CheckBlitz code',
  text: `Hello,

The code is ${code}

It works for 30 minutes. Type it in on the CheckBlitz page where you asked for it.

The player ${username} wants to use this email address for one thing: choosing a new password if they forget theirs. We never send news or ads. If this is your child's account, please check that this is fine with you before you give them the code.

If you don't know what this is about, you don't need to do anything. Without the code, your address won't be used.

CheckBlitz
https://checkblitz.com
`,
});
export const linkEmail = links => ({
  subject: 'Choose a new CheckBlitz password',
  text: `Hello,

Someone, probably you, forgot a CheckBlitz password. ${links.length > 1 ? 'This email address belongs to more than one account. Open the link of the right one' : 'Open this link'} to choose a new password:

${links.map(l => `${l.username}:\n${l.url}`).join('\n\n')}

${links.length > 1 ? 'Each link works' : 'The link works'} once, for the next 30 minutes. Please don't send it to anyone.

If nobody asked for this, you don't need to do anything. The password stays the same.

CheckBlitz
https://checkblitz.com
`,
});

let ready = false;
async function ensure(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS account_emails (user_id INTEGER PRIMARY KEY, email_hash TEXT NOT NULL, hint TEXT NOT NULL, created_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_account_emails_hash ON account_emails(email_hash)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS email_codes (user_id INTEGER PRIMARY KEY, email_hash TEXT NOT NULL, hint TEXT NOT NULL, code_hash TEXT NOT NULL, until INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0)'),
    // salt: the account's password salt when the link was made. Any new password changes it, and with that every older link stops working.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS reset_links (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, salt TEXT NOT NULL, until INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_reset_links_user ON reset_links(user_id)'),
  ]);
  ready = true;
}
export async function resetCleanup(env, t) {
  await ensure(env);
  await env.DB.batch([env.DB.prepare('DELETE FROM email_codes WHERE until < ?').bind(t), env.DB.prepare('DELETE FROM reset_links WHERE until < ?').bind(t)]);
}

// tools: what this shares with worker.js.
export function resetEmails({ now, json, err, readJson, sha256, shortHash, hashPassword, randomBytes, confirmPassword, countTry, uncount, networkOf, startSession, adoptFriendGames, clearTries, ensureNotices, logError }) {
  // Slow on purpose, like a password's hash, so that someone with a copy of the database can't quickly try a list of addresses.
  const emailHash = async email => (await hashPassword(email, btoa('checkblitz-email'))).hash;
  const letters = bytes => btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
  // Error messages can have addresses in them, and those stay out of our lists.
  const log = (env, what, e) => logError(env, 'server', 'email: ' + what, [e && e.code, String((e && e.message) || e).replace(/\S+@\S+/g, '(address)')].filter(Boolean).join(' '));
  const LATER = 'We can’t send emails right now. Please try again later.';

  async function send(env, to, mail) {
    const ask = {
      method: 'POST', body: JSON.stringify({ from: FROM, to: [to], ...mail, headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' } }),
      // Resend turns requests without a User-Agent away. With the same Idempotency-Key, a second try never sends a second email.
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY.trim(), 'content-type': 'application/json', 'user-agent': 'CheckBlitz/1.0', 'idempotency-key': crypto.randomUUID() },
    };
    for (let again = true; ; again = false) {
      let r, why = {};
      try {
        r = await fetch((env.TEST_RESEND || 'https://api.resend.com') + '/emails', { ...ask, signal: AbortSignal.timeout(10000) }); // TEST_RESEND: the tests stand in for Resend (tests/server.mjs)
        if (r.ok) return;
        why = await r.json().catch(() => ({}));
      } catch (e) { if (!again) throw e; }
      // Busy, or trouble on their side: one more try. A daily or monthly limit is a 429 too, but trying again doesn't help there.
      if (again && (!r || r.status >= 500 || why.name === 'rate_limit_exceeded')) { await new Promise(ok => setTimeout(ok, 1000)); continue; }
      throw Object.assign(new Error(why.message || 'no reason given'), { code: `${r.status} ${why.name || ''}`.trim(), badAddress: r.status === 422 });
    }
  }
  // Counts these tries, each with its own limit: [key, limit, ms]. True if one of them is over; then none of them counts.
  async function tooMany(env, limits) {
    const t = now(), keys = limits.map(l => l[0]);
    let over = false;
    for (const [key, limit, ms] of limits) if ((await countTry(env, [key], t, ms))[0] > limit) over = true;
    if (over) await uncount(env, keys, t);
    return over;
  }

  // ---------------------------------------------------------- Settings
  const mayUse = (env, user) => !!user && (resetMode(env) === 'on' || (resetMode(env) === 'test' && user.role === 'admin'));
  async function view(env, user) {
    if (!mayUse(env, user)) return json({ on: false });
    await ensure(env);
    const [mine, code] = await Promise.all([
      env.DB.prepare('SELECT hint FROM account_emails WHERE user_id = ?').bind(user.id).first(),
      env.DB.prepare('SELECT hint FROM email_codes WHERE user_id = ? AND until > ? AND tries < ?').bind(user.id, now(), CODE_TRIES).first(),
    ]);
    return json({ on: true, hint: mine ? mine.hint : '', waiting: code ? code.hint : '' });
  }
  // The password is asked for, so nobody can take over an account on a device that was left logged in.
  async function add(request, env, user) {
    const b = await readJson(request), email = cleanEmail(b.email);
    if (!email) return err('That email address doesn’t look right.');
    const wrong = await confirmPassword(env, user.id, String(b.password || ''), 'That password is not right.');
    if (wrong) return wrong;
    if (await tooMany(env, [['ec:' + user.id, CODES_A_DAY, DAY], ['ea:' + await shortHash('mail:' + email), CODES_A_DAY, DAY], ['en:' + await shortHash('codes:' + networkOf(request)), FROM_ONE_NETWORK, DAY], ['mail:codes', CODES_A_DAY_ALL, DAY], ['mail:all', EMAILS_A_DAY, DAY]])) return err('Too many codes were sent today. Please try again tomorrow.', 429);
    await ensure(env);
    const code = String(new DataView(randomBytes(4).buffer).getUint32(0) % 1000000).padStart(6, '0'), hint = hintOf(email); // a code of six digits, with five tries
    await env.DB.prepare('INSERT OR REPLACE INTO email_codes (user_id, email_hash, hint, code_hash, until, tries) VALUES (?, ?, ?, ?, ?, 0)')
      .bind(user.id, await emailHash(email), hint, await sha256(`email-code:${user.id}:${code}`), now() + WORKS_FOR).run();
    try { await send(env, email, codeEmail(user.username, code)); }
    catch (e) {
      await env.DB.prepare('DELETE FROM email_codes WHERE user_id = ?').bind(user.id).run();
      await log(env, 'code not sent', e);
      return e && e.badAddress ? err('We couldn’t send an email to that address. Please check it.') : err(LATER, 503);
    }
    return json({ ok: true, waiting: hint });
  }
  const notice = (env, user, title) => env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) VALUES (?, 'email', ?, ?, ?)")
    .bind(user.id, title, 'If that wasn’t you, change your password in Settings.', now());
  async function confirm(request, env, user) {
    const code = String((await readJson(request)).code || '').replace(/\s/g, '');
    await ensure(env); await ensureNotices(env);
    // The try is counted before the code is looked at, so many at the same moment don't get past the limit.
    const c = await env.DB.prepare('UPDATE email_codes SET tries = tries + 1 WHERE user_id = ? AND until > ? AND tries < ? RETURNING email_hash, hint, code_hash, tries').bind(user.id, now(), CODE_TRIES).first();
    if (!c) return err('That code doesn’t work any more. Please ask for a new one.', 410);
    if (c.code_hash !== await sha256(`email-code:${user.id}:${code}`)) return c.tries < CODE_TRIES ? err('That is not the right code.', 403) : err('That is not the right code. Please ask for a new one.', 410);
    const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM account_emails WHERE email_hash = ? AND user_id != ?').bind(c.email_hash, user.id).first();
    if (n >= ACCOUNTS_EACH) return err(`${ACCOUNTS_EACH} accounts already use this email address, and that is the most.`, 409);
    await env.DB.batch([
      env.DB.prepare('INSERT OR REPLACE INTO account_emails (user_id, email_hash, hint, created_at) VALUES (?, ?, ?, ?)').bind(user.id, c.email_hash, c.hint, now()),
      env.DB.prepare('DELETE FROM email_codes WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM reset_links WHERE user_id = ?').bind(user.id), // those went to the address before this one
      notice(env, user, `Your account now has an email address: ${c.hint}`),
    ]);
    return json({ ok: true, hint: c.hint });
  }
  async function remove(request, env, user) {
    const wrong = await confirmPassword(env, user.id, String((await readJson(request)).password || ''), 'That password is not right.');
    if (wrong) return wrong;
    await ensure(env); await ensureNotices(env);
    const had = await env.DB.prepare('SELECT 1 FROM account_emails WHERE user_id = ?').bind(user.id).first();
    await env.DB.batch([
      ...['account_emails', 'email_codes', 'reset_links'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(user.id)),
      ...(had ? [notice(env, user, 'The email address was removed from your account')] : []),
    ]);
    return json({ ok: true });
  }

  // ---------------------------------------------------------- the log-in page
  // The answer never says whether an account has this address: everything that depends on that happens after it (`later`).
  // That today's emails are used up is said, because it is the same for every address.
  async function forgot(request, env, later) {
    const email = cleanEmail((await readJson(request)).email);
    if (!email) return err('That email address doesn’t look right.');
    if (await tooMany(env, [['fn:' + await shortHash('forgot:' + networkOf(request)), ASKS_AN_HOUR, HOUR], ['fa:' + await shortHash('mail:' + email), LINKS_AN_HOUR, HOUR]])) return err('Too many tries. Please wait an hour and try again.', 429);
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM recover_log WHERE k = 'mail:all' AND t > ?").bind(now() - DAY).first();
    if (n >= EMAILS_A_DAY) return err('We can’t send any more emails today. Please use your recovery code, or try again tomorrow.', 503);
    later(sendLinks(request, env, email).catch(e => log(env, 'reset link not sent', e)));
    return json({ ok: true });
  }
  async function sendLinks(request, env, email) {
    await ensure(env);
    const { results } = await env.DB.prepare('SELECT u.id, u.username, u.password_salt AS salt FROM account_emails a JOIN users u ON u.id = a.user_id WHERE a.email_hash = ? AND u.disabled = 0 ORDER BY u.username LIMIT ?').bind(await emailHash(email), ACCOUNTS_EACH).all();
    if (!results.length) return;
    if (await tooMany(env, [['fd:' + await shortHash('mail:' + email), LINKS_A_DAY, DAY], ['fs:' + await shortHash('forgot:' + networkOf(request)), FROM_ONE_NETWORK, DAY], ['mail:all', EMAILS_A_DAY, DAY]])) throw new Error('a daily limit was reached');
    // The part after # stays in the browser: it is in no server's logs, and programs that check links in emails don't use the link up.
    const links = results.map(u => ({ ...u, token: letters(randomBytes(32)) })), until = now() + WORKS_FOR, site = env.TEST_RESEND ? new URL(request.url).origin : SITE;
    await env.DB.batch(await Promise.all(links.map(async l => env.DB.prepare('INSERT INTO reset_links (token_hash, user_id, salt, until) VALUES (?, ?, ?, ?)').bind(await sha256('reset:' + l.token), l.id, l.salt, until))));
    await send(env, email, linkEmail(links.map(l => ({ username: l.username, url: `${site}/reset-password#${l.token}` }))));
  }
  const GONE = 'This link doesn’t work any more. Links work once, for 30 minutes. Please ask for a new one.';
  const LINK = 'FROM reset_links l JOIN users u ON u.id = l.user_id AND u.password_salt = l.salt AND u.disabled = 0 WHERE l.token_hash = ? AND l.until > ?';
  // Whose link is it? Shown above the form, and it lets the browser save the new password under the right name.
  async function look(request, env) {
    const token = String((await readJson(request)).token || '');
    await ensure(env);
    const u = await env.DB.prepare('SELECT u.username ' + LINK).bind(await sha256('reset:' + token), now()).first();
    return u ? json({ username: u.username }) : err(GONE, 410);
  }
  async function reset(request, env) {
    const b = await readJson(request), password = String(b.password || ''), t = now();
    if (password.length < 8) return err('The new password must be at least 8 characters.');
    if (password.length > 200) return err('The new password can’t be longer than 200 characters.');
    await ensure(env);
    const link = await sha256('reset:' + String(b.token || ''));
    const u = await env.DB.prepare('SELECT u.id, u.username, u.role ' + LINK).bind(link, t).first();
    if (!u) return err(GONE, 410);
    const fresh = await hashPassword(password);
    // Changing the salt is what uses the link up, in the same step: a second try with it finds nothing to change.
    const [done] = await env.DB.batch([
      env.DB.prepare('UPDATE users SET password_hash = ?1, password_salt = ?2, failed_logins = 0, locked_until = NULL, last_login_at = ?3 WHERE id = ?4 AND disabled = 0 AND EXISTS (SELECT 1 FROM reset_links l WHERE l.token_hash = ?5 AND l.until > ?3 AND l.user_id = users.id AND l.salt = users.password_salt)').bind(fresh.hash, fresh.salt, t, u.id, link),
      // Every device is logged out, in case someone else knew the old password. This one logs in again below.
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND (SELECT password_salt FROM users WHERE id = ?1) = ?2').bind(u.id, fresh.salt),
      env.DB.prepare('DELETE FROM reset_links WHERE user_id = ?1 AND (SELECT password_salt FROM users WHERE id = ?1) = ?2').bind(u.id, fresh.salt),
    ]);
    if (!done.meta.changes) return err(GONE, 410);
    await clearTries(env, u);
    await adoptFriendGames(env, request, u.id); // like any other way of logging in
    return json({ ok: true, user: u }, 200, { 'set-cookie': await startSession(env, u.id) });
  }

  // Everything under /api/reset-email. `later` keeps work going after the answer. Null: not one of these.
  return async function resetApi(request, env, path, currentUser, later) {
    const what = path.slice('/api/reset-email'.length), post = request.method === 'POST', gone = () => err('Not found.', 404);
    if (what === '' && !post) return json({ on: resetMode(env) }); // for the log-in page
    if (what === '/mine' && !post) return view(env, await currentUser());
    if (!resetMode(env) || !post) return gone();
    if (what === '/forgot') return forgot(request, env, later);
    if (what === '/look') return look(request, env);
    if (what === '/reset') return reset(request, env);
    const act = { '/add': add, '/confirm': confirm, '/remove': remove }[what];
    if (!act) return gone();
    const user = await currentUser();
    return !user ? err('Not logged in.', 401) : mayUse(env, user) ? act(request, env, user) : gone();
  };
}
