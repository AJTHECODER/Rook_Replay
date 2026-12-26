// Emails to complaints@checkblitz.com. Cloudflare Email Routing hands them to this Worker (routing rule: Send to a Worker > learn).
// First the email goes on to the private inbox, then the sender gets an automatic reply with a ticket number.
// The inbox is the Worker secret COMPLAINTS_INBOX, and must be a verified destination address in Email Routing. Never put it in
// this file: the repository is public.
// How reply() and forward() work: https://developers.cloudflare.com/email-service/api/route-emails/email-handler/
export const ADDRESS = 'complaints@checkblitz.com';
const DAY = 86400000;
const KEEP_DAYS = 90; // as the privacy page says
const A_DAY = { sender: 5, all: 100 }; // automatic replies, so nobody can use us to flood someone. The emails themselves always go on.
// No address and no text of the email is kept, only what is needed to find it in the inbox by its ticket number.
// replied: 1 = an automatic reply went out, 0 = it didn't, so a person has to answer.
const TABLE = 'CREATE TABLE IF NOT EXISTS complaint_emails (mail_hash TEXT PRIMARY KEY, t INTEGER NOT NULL, ticket TEXT NOT NULL, from_hash TEXT NOT NULL, replied INTEGER NOT NULL)';

// The words of the reply. The subject doesn't repeat theirs, so nobody can use it to send their own words from our address.
export function complaintReply(ticket) {
  return {
    subject: `We got your email (${ticket})`,
    text: `Hello,

Thank you for writing to CheckBlitz. Your email has arrived, and a person will read it.

Your ticket number is ${ticket}. If you write to us again about this, please include it.

We aim to settle every complaint within one month.

If you left any of these out, you can reply to this email and add them:
- your CheckBlitz username
- what happened, and when
- if it is about a payment: the date you paid and the payment ID on your receipt

Please never send us your password or card number. We don't need them.

This is an automatic reply.

CheckBlitz
https://checkblitz.com
`,
  };
}

// Emails sent by a machine get no reply: two machines could go on answering each other for ever.
export function fromMachine(from, headers) {
  const h = name => (headers.get(name) || '').trim();
  const [, name, domain] = /^(.*)@([^@]+)$/.exec(from.trim().toLowerCase()) || [];
  return !name // bounces have no sender
    || domain === 'checkblitz.com'
    || /^(mailer-daemon|postmaster|(.*[-_.])?bounces?|(.*[-_.])?(no|do-?not|donot)[-_.]?reply)([-+=_.].*)?$/.test(name)
    || !/^(no\b.*)?$/i.test(h('auto-submitted'))
    || /\b(all|oof|autoreply)\b/i.test(h('x-auto-response-suppress'))
    || /\b(bulk|junk|list|auto_reply)\b/i.test(h('precedence'))
    || /^multipart\/report\b/i.test(h('content-type'))
    || ['list-id', 'list-unsubscribe', 'x-autoreply', 'x-autorespond'].some(n => headers.has(n));
}

// tools: { now, hash, ticketOf, logError } from worker.js.
export async function complaintEmail(message, env, { now, hash, ticketOf, logError }) {
  // Error messages can have addresses in them, and those stay out of our lists.
  const log = (what, e) => logError(env, 'server', 'email: ' + what, String((e && e.message) || e).replace(/\S+@\S+/g, '(address)'));
  // Going on to the inbox comes first and depends on nothing else. If it fails, the error makes Cloudflare tell the sender's
  // mail server to try again later, so the email isn't lost.
  try {
    if (!env.COMPLAINTS_INBOX) throw new Error('The secret COMPLAINTS_INBOX is missing');
    await message.forward(env.COMPLAINTS_INBOX.trim());
  } catch (e) { await log('not delivered to the inbox', e); throw e; }
  // From here on the email has arrived, so nothing may fail the whole thing: the sender's mail server would send it again.
  try {
    if (message.to.toLowerCase().replace(/\+[^@]*/, '') !== ADDRESS || fromMachine(message.from, message.headers)) return;
    await env.DB.prepare(TABLE).run();
    const t = now(), from = await hash('complaint:' + message.from.trim().toLowerCase());
    // An answer to our reply already has a ticket.
    const known = /\bCB-[2-9B-DF-HJKMNP-TV-XZ]{6}\b/.exec(message.headers.get('subject') || '');
    if (known && await env.DB.prepare('SELECT 1 FROM complaint_emails WHERE ticket = ? AND from_hash = ?').bind(known[0], from).first()) return;
    const mail = await hash('complaint-mail:' + from + (message.headers.get('message-id') || crypto.randomUUID()));
    const ticket = await ticketOf({ id: mail, t, ip_hash: from });
    // Counting and saving is one step, so many emails at once can't get past the limits. An email that is delivered twice is there already.
    const saved = await env.DB.prepare(`INSERT INTO complaint_emails (mail_hash, t, ticket, from_hash, replied)
      SELECT ?1, ?2, ?3, ?4, (SELECT COUNT(*) < ?6 AND COALESCE(SUM(from_hash = ?4), 0) < ?5 FROM complaint_emails WHERE replied = 1 AND t > ?7)
      WHERE true ON CONFLICT (mail_hash) DO NOTHING RETURNING replied`).bind(mail, t, ticket, from, A_DAY.sender, A_DAY.all, t - DAY).first();
    if (!saved || !saved.replied) return;
    try {
      await message.reply({ from: { name: 'CheckBlitz', email: ADDRESS }, ...complaintReply(ticket), headers: { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' } });
    } catch (e) {
      await env.DB.prepare('UPDATE complaint_emails SET replied = 0 WHERE mail_hash = ?').bind(mail).run();
      throw e;
    }
  } catch (e) { await log('no automatic reply', e); }
}

// For /admin: which ticket number belongs to the email that came at which time.
export async function complaintList(env) {
  await env.DB.prepare(TABLE).run();
  return (await env.DB.prepare('SELECT ticket, t, replied FROM complaint_emails ORDER BY t DESC LIMIT 50').all()).results;
}
export async function complaintCleanup(env, t) {
  await env.DB.prepare(TABLE).run();
  await env.DB.prepare('DELETE FROM complaint_emails WHERE t < ?').bind(t - KEEP_DAYS * DAY).run();
}
