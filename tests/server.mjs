// Starts a private copy of the site for the tests: the built files in public/ and an empty database in a
// temporary folder. Nothing here can reach the live site or its database.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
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
// https, because Safari only keeps the site's login cookie on a secure address.
const dev = spawn(process.execPath, [wrangler, 'dev', '--local-protocol', 'https', '--port', port, '--log-level', 'error', '--show-interactive-dev-session=false', '--var', 'TEST_PUSH:http://127.0.0.1:', ...google, ...common], { env, stdio: ['ignore', 'inherit', 'pipe'] });
// Browsers don't know the private copy's certificate, and wrangler reports each time one says so: leave those out.
createInterface({ input: dev.stderr }).on('line', l => { if (l.trim() && !/CertificateUnknown/.test(l)) console.error(l); });
const stop = () => dev.kill('SIGTERM');
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
dev.on('exit', code => { rmSync(data, { recursive: true, force: true }); process.exit(code ?? 0); });
