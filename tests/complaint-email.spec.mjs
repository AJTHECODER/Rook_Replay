import { test, expect, newAccount } from './helpers.mjs';
import { complaintEmail, complaintReply, fromMachine } from '../src/complaint-email.js';

// Emails to complaints@checkblitz.com (src/complaint-email.js). They need no browser window of their own, so most of this runs once.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'chrome', 'the same in every browser'));

const TICKET = /CB-[2-9B-DF-HJKMNP-TV-XZ]{6}/;
// Sends an email to the private copy of the site, the way Cloudflare would. Nothing leaves this computer.
let count = 0;
const send = (page, from, { subject = 'Complaint', id = `${Date.now()}-${count++}@example.com`, extra = '' } = {}) => page.request.post('/cdn-cgi/local/email?' + new URLSearchParams({ from, to: 'complaints@checkblitz.com' }), {
  headers: { 'content-type': 'text/plain' },
  data: `From: <${from}>\r\nTo: <complaints@checkblitz.com>\r\nSubject: ${subject}\r\nMessage-ID: <${id}>\r\n${extra}Content-Type: text/plain\r\n\r\nSomething went wrong.\r\n`,
});
const list = async page => (await (await page.request.get('/api/admin/messages')).json()).emails;

test('an email gets one automatic reply with a ticket number, and /admin shows the number', async ({ page }) => {
  await newAccount(page, { admin: true });
  const before = (await list(page)).length, fresh = async () => { const l = await list(page); return l.slice(0, l.length - before); };
  const from = `pat${Date.now()}@example.com`;
  expect((await send(page, from, { id: 'first' + from })).status()).toBe(200);
  const [mail, ...more] = await fresh();
  expect([mail.replied, more.length]).toEqual([1, 0]);
  expect(mail.ticket).toMatch(TICKET);
  await send(page, from, { id: 'first' + from }); // the same email, delivered twice
  await send(page, from, { subject: `Re: We got your email (${mail.ticket})` }); // an answer to our reply
  await send(page, from, { extra: 'Auto-Submitted: auto-replied\r\n' }); // a holiday reply
  expect(await fresh(), 'none of these gets another reply').toHaveLength(1);
  for (let i = 0; i < 5; i++) await send(page, from);
  expect((await fresh()).map(m => m.replied), 'five replies a day for one sender').toEqual([0, 1, 1, 1, 1, 1]);
  await page.goto('/admin');
  await expect(page.locator('#mail-list')).toContainText(mail.ticket);
  await expect(page.locator('#mail-list')).toContainText('no automatic reply, please answer it yourself');
});

const mail = (over = {}) => {
  const done = [];
  return { done, from: 'pat@example.com', to: 'complaints@checkblitz.com', headers: new Headers({ subject: 'Hi', 'message-id': '<1@example.com>' }), forward: async a => { done.push(['forward', a]); }, reply: async r => { done.push(['reply', r]); }, ...over };
};
// A stand-in for the database, which only says "new email, reply to it".
const db = { prepare: sql => { const s = { bind: () => s, run: async () => {}, first: async () => /INSERT/.test(sql) ? { replied: 1 } : null }; return s; } };
const run = (message, env, errors = []) => complaintEmail(message, { COMPLAINTS_INBOX: 'inbox@example.com', DB: db, ...env }, { now: Date.now, hash: async s => s, ticketOf: async () => 'CB-7K4Q2M', logError: async (e, kind, path, text) => { errors.push(`${path}: ${text}`); } });

test('the email reaches the inbox first, whatever happens to the reply', async () => {
  const ok = mail(); await run(ok);
  expect(ok.done.map(d => d[0])).toEqual(['forward', 'reply']);
  const { text, subject, from, headers } = ok.done[1][1];
  expect({ text, subject }).toEqual(complaintReply('CB-7K4Q2M'));
  expect([from.email, headers['Auto-Submitted']]).toEqual(['complaints@checkblitz.com', 'auto-replied']);
  expect(JSON.stringify(ok.done[1]), 'the private inbox stays private').not.toContain('inbox@');

  const errors = [], noReply = mail({ reply: async () => { throw new Error('no DMARC for pat@example.com'); } });
  await run(noReply, {}, errors);
  expect(noReply.done).toEqual([['forward', 'inbox@example.com']]);
  const noDb = mail(); await run(noDb, { DB: { prepare() { throw new Error('database down'); } } }, errors);
  expect(noDb.done).toEqual([['forward', 'inbox@example.com']]);
  expect(errors).toEqual(['email: no automatic reply: no DMARC for (address)', 'email: no automatic reply: database down']);
});

test('if it can’t reach the inbox, the sender’s mail server is told to try again and nobody is told it arrived', async () => {
  const full = mail({ forward: async () => { throw new Error('mailbox busy'); } });
  await expect(run(full)).rejects.toThrow('mailbox busy');
  const unset = mail();
  await expect(run(unset, { COMPLAINTS_INBOX: undefined })).rejects.toThrow('COMPLAINTS_INBOX');
  expect([full.done, unset.done]).toEqual([[], []]);
});

test('machines get no reply, people do', () => {
  const says = (from, h = {}) => fromMachine(from, new Headers(h));
  for (const from of ['', '<>', 'MAILER-DAEMON@example.com', 'no-reply@example.com', 'noreply+12@example.com', 'donotreply@example.com', 'news-bounces@example.com', 'bounce+a=b.com@example.com', 'complaints@checkblitz.com']) expect(says(from), from).toBe(true);
  for (const h of [{ 'auto-submitted': 'auto-generated' }, { precedence: 'bulk' }, { 'list-id': '<x>' }, { 'x-auto-response-suppress': 'All' }, { 'content-type': 'multipart/report; report-type=delivery-status' }]) expect(says('pat@example.com', h), JSON.stringify(h)).toBe(true);
  for (const from of ['pat@example.com', 'bouncer@example.com', 'noreen@example.com', 'k.reply@example.com']) expect(says(from), from).toBe(false);
  expect(says('pat@example.com', { 'auto-submitted': 'no', 'x-auto-response-suppress': 'DR, RN', 'content-type': 'multipart/mixed' })).toBe(false);
});
