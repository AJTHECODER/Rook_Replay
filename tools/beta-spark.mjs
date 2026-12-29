// Puts Spark's file on the Beta page without /admin. The file itself never goes into this repository.
//   node beta-spark.mjs note engine.js     prints one INSERT to run on rook-replay-db: only this very file may come, once, within an hour
//   node beta-spark.mjs upload engine.js   sends it (behind a proxy: NODE_USE_ENV_PROXY=1)
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const [what, name] = process.argv.slice(2);
if (!name || !['note', 'upload'].includes(what)) { console.error('node beta-spark.mjs note|upload engine.js'); process.exit(1); }
const file = readFileSync(name), site = process.env.SITE || 'https://checkblitz.com';
if (what === 'note') console.log(`INSERT OR REPLACE INTO beta_expected (hash, until) VALUES ('${createHash('sha256').update(file).digest('hex')}', ${Date.now() + 3600000});`);
else {
  const r = await fetch(site + '/api/beta/expected', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file });
  console.log(r.status, await r.text()); if (!r.ok) process.exit(1);
}
