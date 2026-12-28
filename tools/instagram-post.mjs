// Adds a post to the owner's Instagram poster (src/instagram.js) without the page. For Claude, and only after the owner said yes
// to this very post: the files, the text and the time. No key or password is needed or used.
//
//   node instagram-post.mjs plan <plan.json> <time or now> <caption.txt> <files…>
//       checks everything, writes plan.json and prints the one database command that announces the post (run it on rook-replay-db)
//   node instagram-post.mjs upload <plan.json>
//       sends the files; with the last piece the post is on its way
//
// The time needs its zone: 2027-01-03T18:00:00+05:30. "now" goes out within about five minutes. To cancel a post that isn't out:
//   DELETE FROM ig_posts WHERE id = '<id>' AND status IN ('draft', 'waiting', 'failed')
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { LIMITS, PART, captionProblem, filesProblem } from '../src/instagram.js';

const TYPES = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const pieces = data => Array.from({ length: Math.ceil(data.length / PART) }, (_, i) => data.subarray(i * PART, (i + 1) * PART));
const quote = s => "'" + s.replace(/'/g, "''") + "'";

export function plan(time, caption, names, now = Date.now()) {
  caption = caption.trim();
  const files = names.map(name => { const data = readFileSync(name); return { type: TYPES[extname(name).toLowerCase()], size: data.length, parts: pieces(data).map(p => createHash('sha256').update(p).digest('hex')) }; });
  if (time !== 'now' && !/T\d\d:\d\d.*(Z|[+-]\d\d:\d\d)$/.test(time)) throw new Error('The time needs its zone, such as 2027-01-03T18:00:00+05:30.');
  const at = time === 'now' ? now : Math.ceil(Date.parse(time) / 300000) * 300000;
  const problem = filesProblem(files) || captionProblem(caption) || (at >= now && at <= now + LIMITS.ahead ? '' : 'The time must be in the next 60 days.');
  if (problem) throw new Error(problem);
  const id = randomBytes(16).toString('base64url'), kind = files[0].type.startsWith('video/') ? 'reel' : files.length > 1 ? 'swipe' : 'picture';
  return { id, at, names, sql: `INSERT INTO ig_posts (id, kind, caption, files, post_at, created_at, by_claude) VALUES ('${id}', '${kind}', ${quote(caption)}, '${JSON.stringify(files)}', ${at}, ${now}, 1)` };
}
export async function upload({ id, names }, site = 'https://checkblitz.com') {
  let last = '';
  for (const [n, name] of names.entries()) for (const [i, piece] of pieces(readFileSync(name)).entries()) {
    const r = await fetch(`${site}/ig/${id}/${n}/${i}`, { method: 'PUT', body: piece });
    last = await r.text();
    if (!r.ok) throw new Error(`${name}, piece ${i}: ${r.status} ${last}`);
  }
  return last; // "Complete"
}

const [, script, what, file, time, words, ...names] = process.argv;
if (script && script.endsWith('instagram-post.mjs')) {
  if (what === 'plan') { const p = plan(time, readFileSync(words, 'utf8'), names); writeFileSync(file, JSON.stringify(p)); console.log(p.sql); }
  else if (what === 'upload') console.log(await upload(JSON.parse(readFileSync(file, 'utf8'))));
  else console.log('See the top of this file.');
}
