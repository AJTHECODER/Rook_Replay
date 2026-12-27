// The owner looks up what happened to a payment (the Payments card on /admin): a player says they paid and got no Pro, or asks
// for a refund. Nothing extra is saved about players for this: whether Pro was used is worked out from what the site keeps anyway.
import LESSONS from './lesson-data.json';
const DAY = 86400000;

// Things a free player can't have done, since the payment. Some use of Pro leaves nothing behind (Puzzle Sprint, for one),
// so "nothing found" doesn't prove that Pro wasn't used.
async function proUse(env, d, userId, from, to) {
  const rows = (sql, ...more) => env.DB.prepare(sql).bind(userId, from, to, ...more).all().then(r => r.results);
  // Days (in India, as the limits count them) with more than the free limit.
  const over = (table, t, limit) => rows(`SELECT COUNT(*) AS n, MAX(${t}) AS last FROM ${table} WHERE user_id = ?1 AND ${t} >= ?2 AND ${t} < ?3 GROUP BY (${t} + 19800000) / ${DAY} HAVING n > ?4`, limit);
  const only = (table, id, t, isPro) => rows(`SELECT ${id} AS id, ${t} AS last FROM ${table} WHERE user_id = ?1 AND ${t} >= ?2 AND ${t} < ?3`).then(l => l.filter(r => isPro(r.id)));
  const found = await Promise.all([
    ['puzzle-days', over('puzzle_attempts', 'created_at', d.limits.puzzle)],
    ['review-days', over('reviewed_games', 'reviewed_at', d.limits.review)],
    ['lessons', only('lesson_done', 'lesson_id', 'created_at', id => { const l = LESSONS.find(x => x.id === id); return l && !d.lessonOpenFor(l, 'free'); })],
    ['traps', only('traps_done', 'trap', 't', id => { const x = d.trapById(id); return x && !d.trapOpen(x, false); })],
    ['mates', only('mates_done', 'mate', 't', id => { const x = d.mateById(id); return x && !d.mateOpen(x, false); })],
    ['openings', only('opening_study', 'part', 't', id => { const x = d.studyOfPart(id); return x && !d.studyOpen(x, false); })],
  ].map(async ([what, list]) => { const l = await list; return { what, n: l.length, last: Math.max(0, ...l.map(r => r.last)) }; }));
  return found.filter(x => x.n);
}

// q: a username (also one the player had before), or a payment or order ID from Razorpay.
export async function findPayments(env, d, q) {
  await d.ensure(env);
  let byId = /^(pay|order)_/i.test(q);
  let userId = null;
  if (byId) {
    const o = await env.DB.prepare('SELECT user_id FROM pro_orders WHERE order_id = ?1 OR payment_id = ?1 OR order_id = (SELECT order_id FROM pro_payments WHERE payment_id = ?1)').bind(q.replace(/^[a-z]+/i, w => w.toLowerCase())).first(); // a phone may have made it Pay_…
    if (o) userId = o.user_id;
  }
  if (!userId) { // a username can begin with pay_ too
    const u = await env.DB.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').bind(q).first() || await d.playerByName(env, q);
    if (!u) return { found: false, byId };
    userId = u.id; byId = false;
  }
  const [user, plan, { results }, { results: extra }] = await Promise.all([
    env.DB.prepare('SELECT username, role, created_at, last_login_at FROM users WHERE id = ?').bind(userId).first(),
    env.DB.prepare('SELECT pro_until FROM pro_plans WHERE user_id = ?').bind(userId).first(),
    env.DB.prepare(`SELECT o.order_id, o.plan, o.amount, o.days, o.status, o.payment_id, o.created_at, o.paid_at, p.until_at, p.refunded_at
      FROM pro_orders o LEFT JOIN pro_payments p ON p.payment_id = o.payment_id WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT 50`).bind(userId).all(),
    // Paid twice for one order: the second payment gave no days, and was sent back.
    env.DB.prepare(`SELECT p.payment_id, p.order_id, p.refunded_at FROM pro_payments p JOIN pro_orders o ON o.order_id = p.order_id
      WHERE o.user_id = ? AND (o.payment_id IS NULL OR o.payment_id != p.payment_id)`).bind(userId).all(),
  ]);
  const t = Date.now(), payments = [];
  for (const o of results) {
    const p = { ...o, from_at: o.until_at ? o.until_at - o.days * DAY : null };
    if (o.paid_at && user) p.used = await proUse(env, d, userId, o.paid_at, Math.min(o.refunded_at || t, o.until_at || t, t) + 1);
    payments.push(p);
  }
  return { found: true, byId, user: user && { ...user, pro_until: plan ? plan.pro_until : null }, payments, extra };
}
