// Turn a backup downloaded from the admin page (checkblitz-backup-*.json) into an SQL file that can be loaded
// into a D1 database:
//   node tools/restore-backup.mjs checkblitz-backup-20261218-2117.json > restore.sql
//   npx wrangler d1 execute rook-replay-db --remote --file restore.sql
// The SQL creates any missing tables, then replaces each table's rows with the ones in the backup.
// Only do this on purpose: it overwrites what is in the database now. (For mistakes in the last 7 days,
// Cloudflare's Time Travel can also restore the whole database to an exact minute.)
import { readFileSync } from 'fs';

const file = process.argv[2];
if (!file) { console.error('Usage: node tools/restore-backup.mjs <backup.json> > restore.sql'); process.exit(1); }
const backup = JSON.parse(readFileSync(file, 'utf8'));
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const val = v => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? '1' : '0')
  : typeof v === 'object' && v.$b64 ? "X'" + Buffer.from(v.$b64, 'base64').toString('hex') + "'" : q(v);
const ident = n => '"' + n.replace(/"/g, '""') + '"';
const out = ['PRAGMA defer_foreign_keys = true;'];
for (const t of backup.tables) {
  out.push(t.sql.replace(/^CREATE TABLE\s+(IF NOT EXISTS\s+)?/i, 'CREATE TABLE IF NOT EXISTS ') + ';');
  out.push(`DELETE FROM ${ident(t.name)};`);
  for (const r of t.rows) {
    const cols = Object.keys(r);
    out.push(`INSERT INTO ${ident(t.name)} (${cols.map(ident).join(', ')}) VALUES (${cols.map(c => val(r[c])).join(', ')});`);
  }
}
process.stdout.write(out.join('\n') + '\n');
