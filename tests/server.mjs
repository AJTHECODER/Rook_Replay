// Starts a private copy of the site for the tests: the built files in public/ and an empty database in a
// temporary folder. Nothing here can reach the live site or its database.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { get as httpsGet } from 'node:https';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const port = process.argv[2] || '8799';
const data = mkdtempSync(join(tmpdir(), 'checkblitz-tests-'));
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1' };
const wrangler = join(here, 'node_modules/wrangler/bin/wrangler.js');
const common = ['--config', resolve(here, '../wrangler.jsonc'), '--persist-to', data];

for (const file of [resolve(here, '../schema.sql'), join(here, 'seed.sql')]) {
  const r = spawnSync(process.execPath, [wrangler, 'd1', 'execute', 'rook-replay-db', '--local', '--yes', '--file', file, ...common], { env, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stdout); process.exit(1); }
}
// TEST_PUSH: the tests stand in for the browser makers' notification servers (tests/alerts.spec.mjs).
// "Sign in with Google" is on, with the tests standing in for Google.
const { n, e } = JSON.parse(process.env.TEST_GOOGLE_KEY || '{}');
const google = n ? ['--var', 'GOOGLE_CLIENT_ID:test-client', '--var', 'TEST_GOOGLE_KEYS:' + JSON.stringify([{ kid: 'test', kty: 'RSA', n, e }])] : [];
// Paying for Pro is on, with a stand-in for Razorpay that hands out orders (tests/payments.spec.mjs). TEST_NO_PAYMENTS: off, as on the live site.
let orders = 0;
const razorpay = createServer(async (req, res) => {
  let body = ''; for await (const part of req) body += part;
  const ask = JSON.parse(body || '{}'), known = req.headers.authorization === 'Basic ' + btoa('rzp_test_key:test-secret');
  res.writeHead(known && req.url === '/v1/orders' ? 200 : 401, { 'content-type': 'application/json' });
  res.end(JSON.stringify(known ? { id: 'order_test' + ++orders, amount: ask.amount, currency: ask.currency, status: 'created' } : { error: {} }));
});
await new Promise(ok => razorpay.listen(0, '127.0.0.1', ok));
const pay = process.env.TEST_NO_PAYMENTS ? [] : [`TEST_RAZORPAY:http://127.0.0.1:${razorpay.address().port}`, 'PAYMENTS_ENABLED:on', 'RAZORPAY_KEY_ID:rzp_test_key', 'RAZORPAY_KEY_SECRET:test-secret', 'RAZORPAY_WEBHOOK_SECRET:test-webhook'].flatMap(v => ['--var', v]);
// A new password by email is on, with a stand-in for Resend. It keeps the emails: GET ?to=<address> gives them to
// tests/reset-email.spec.mjs. An address that starts with "refused" or "full" gets Resend's answer for a bad address or a used-up day, and
// "busy" works the second time. TEST_NO_MAIL: off, as on the live site.
const mails = [], tried = new Set(), mailPort = Number(port) + 1000;
if (!process.env.TEST_NO_MAIL) createServer(async (req, res) => {
  const to = new URL(req.url, 'http://x').searchParams.get('to');
  if (req.method === 'GET') { res.end(JSON.stringify(mails.filter(m => m.to[0] === to))); return; }
  let body = ''; for await (const part of req) body += part;
  const mail = JSON.parse(body), to1 = mail.to[0], key = req.headers['idempotency-key'], h = req.headers;
  const no = req.url !== '/emails' || !h['user-agent'] ? [403, 'validation_error'] : h.authorization !== 'Bearer re_test' ? [401, 'validation_error'] : to1.startsWith('refused') ? [422, 'validation_error']
    : to1.startsWith('full') ? [429, 'daily_quota_exceeded'] : to1.startsWith('busy') && !tried.has(key) ? [429, 'rate_limit_exceeded'] : null;
  tried.add(key);
  if (!no) mails.push(mail);
  res.writeHead(no ? no[0] : 200, { 'content-type': 'application/json' }); res.end(JSON.stringify(no ? { statusCode: no[0], name: no[1], message: 'No: ' + to1 } : { id: key }));
}).listen(mailPort, '127.0.0.1');
const mail = process.env.TEST_NO_MAIL ? [] : ['--var', 'RESET_EMAILS:' + (process.env.TEST_MAIL_MODE || 'on'), '--var', `TEST_RESEND:http://127.0.0.1:${mailPort}`, '--var', 'RESEND_API_KEY:re_test'];
// A stand-in for Instagram (tests/instagram.spec.mjs). It fetches the files as Instagram does, and GET /seen?caption=<words> tells what was
// published. Words in the caption cause trouble: "slow" (still busy at first), "refused" (a file it can't use), "lost" (published, but the answer
// never arrives), "badkey".
const data0 = data, boxes = new Map(), seen = [], igPort = Number(port) + 2000;
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), what = url.pathname.replace(/^\/v[\d.]+/, ''); let body = ''; for await (const part of req) body += part;
  const ask = Object.fromEntries(req.method === 'POST' ? new URLSearchParams(body) : url.searchParams);
  const answer = (data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
  const no = (code, message, status = 400) => answer({ error: { code, message } }, status);
  if (what === '/seen') return answer(seen.filter(b => b.caption === ask.caption).map(({ files, kind }) => ({ files, kind })));
  if (what === '/data') return answer(data0); // where the database is, for the test that writes to it
  if (ask.access_token !== 'ig-test') return no(190, 'Invalid token ' + ask.access_token);
  if (what === '/me') return answer({ user_id: '178', username: 'tester', account_type: 'MEDIA_CREATOR' });
  if (what === '/178/media' && req.method === 'POST') {
    if (/badkey/.test(ask.caption)) return no(190, 'Expired');
    const id = 'c' + (boxes.size + 1), from = ask.video_url || ask.image_url;
    const files = ask.children ? ask.children.split(',').flatMap(c => boxes.get(c).files) : [await new Promise((ok, bad) => httpsGet(from, { rejectUnauthorized: false }, r => {
      const hash = createHash('sha256'); let size = 0; r.on('data', d => { hash.update(d); size += d.length; }).on('end', () => ok({ status: r.statusCode, type: r.headers['content-type'], size, sha: hash.digest('hex'), url: from })).on('error', bad);
    }).on('error', bad))];
    if (files.some(f => f.status !== 200)) return no(9004, 'The media could not be fetched');
    boxes.set(id, { files, caption: ask.caption, kind: ask.media_type || 'IMAGE', busy: /slow/.test(ask.caption) ? 1 : 0, state: /refused/.test(ask.caption) ? 'ERROR' : 'FINISHED' });
    return answer({ id });
  }
  if (what === '/178/media_publish') {
    const b = boxes.get(ask.creation_id);
    if (b.state !== 'FINISHED') return no(100, 'Cannot publish this');
    b.state = 'PUBLISHED'; seen.push(b);
    return /lost/.test(b.caption) ? no(2, 'Unexpected', 500) : answer({ id: 'm1' });
  }
  if (what === '/178/media') return answer({ data: [{ permalink: 'https://www.instagram.com/p/last/', timestamp: new Date().toISOString() }] });
  if (what === '/m1') return answer({ permalink: 'https://www.instagram.com/p/test/' });
  const b = boxes.get(what.slice(1));
  if (!b) return no(100, 'Unknown');
  answer({ status_code: b.busy-- > 0 ? 'IN_PROGRESS' : b.state, status: b.state === 'ERROR' ? 'Error: the video format is not supported' : '' });
}).listen(igPort, '127.0.0.1');
const instagram = ['--var', `TEST_INSTAGRAM:http://127.0.0.1:${igPort}`, '--var', `TEST_SITE:https://localhost:${port}`, '--var', 'INSTAGRAM_TOKEN:ig-test'];
// https, because Safari only keeps the site's login cookie on a secure address.
const dev = spawn(process.execPath, [wrangler, 'dev', '--local-protocol', 'https', '--port', port, '--log-level', 'error', '--show-interactive-dev-session=false', '--var', 'TEST_PUSH:http://127.0.0.1:', '--var', 'COMPLAINTS_INBOX:inbox@example.com', ...google, ...pay, ...mail, ...instagram, ...common], { env, stdio: ['ignore', 'inherit', 'pipe'] });
// Browsers don't know the private copy's certificate, and wrangler reports each time one says so: leave those out.
createInterface({ input: dev.stderr }).on('line', l => { if (l.trim() && !/CertificateUnknown/.test(l)) console.error(l); });
const stop = () => dev.kill('SIGTERM');
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
dev.on('exit', code => { rmSync(data, { recursive: true, force: true }); process.exit(code ?? 0); });
