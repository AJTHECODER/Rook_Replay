// "Pro is free for everyone, for now": PRO_FREE = "on" in wrangler.jsonc. Every player with an account then has all of Pro. It ends by
// itself when payments are switched on (nobody should pay for what is free), or with PRO_FREE = "off". Visitors keep their own limits.
//
// Meanwhile nobody loses Pro days of their own (a code, invited friends, the free week): their clock stands still. The table pro_free holds
// the moment it stopped. When the free time is over, all days that were left then, or were given since, move on by as long as it lasted.
export const FREE_NOTICE = ['Pro is free for everyone for now',
  'No daily limits, and every lesson is open. Later on, Pro will cost money, but nothing is charged unless you choose to buy it. Your games and ratings always stay.'];

// Returns the moment the clock of Pro days stopped, or null when Pro isn't free for everyone. The tables must exist.
export async function proClock(env, free, t) {
  if (free) {
    await env.DB.prepare('INSERT OR IGNORE INTO pro_free (id, since) VALUES (1, ?1)').bind(t).run();
    return (await env.DB.prepare('SELECT since FROM pro_free WHERE id = 1').first()).since;
  }
  if (!(await env.DB.prepare('SELECT since FROM pro_free WHERE id = 1').first())) return null;
  // Together or not at all. Once the row is gone, the same steps from another request change nothing.
  const since = '(SELECT since FROM pro_free WHERE id = 1)', move = (table, cols) =>
    env.DB.prepare(`UPDATE ${table} SET ${cols.map(c => `${c} = ${c} + ?1 - ${since}`).join(', ')} WHERE ${cols[0]} > ${since}`).bind(t);
  await env.DB.batch([
    move('pro_plans', ['pro_until']), move('pro_trials', ['ends_at', 'started_at']), move('pro_payments', ['until_at']),
    env.DB.prepare("UPDATE notices SET seen_at = ?1 WHERE kind = 'pro-free' AND seen_at IS NULL AND EXISTS (SELECT 1 FROM pro_free)").bind(t), // not true any more
    env.DB.prepare('DELETE FROM pro_free'),
  ]);
  return null;
}

// Tells a player once, instead of the messages about the free week (src/trial-notices.js).
export async function freeNotice(env, userId, t) {
  const r = await env.DB.prepare("SELECT SUM(kind = 'pro-free') AS told, SUM(kind != 'pro-free' AND seen_at IS NULL) AS old FROM notices WHERE user_id = ?1 AND (kind = 'pro-free' OR kind LIKE 'trial-%')").bind(userId).first();
  if (r.old) await env.DB.prepare("UPDATE notices SET seen_at = ?1 WHERE user_id = ?2 AND kind LIKE 'trial-%' AND seen_at IS NULL").bind(t, userId).run();
  if (r.told) return;
  // Two pages opened at the same moment: only one of them adds it.
  await env.DB.prepare("INSERT INTO notices (user_id, kind, title, body, created_at) SELECT ?1, 'pro-free', ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM notices WHERE user_id = ?1 AND kind = 'pro-free')")
    .bind(userId, FREE_NOTICE[0], FREE_NOTICE[1], t).run();
}
