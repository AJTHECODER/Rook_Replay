// Three short messages about the free week of Pro that every new account gets: on the first day, the day before it ends, and once it is over.
// They are ordinary notices (the table and nextNotice are in src/worker.js, the bar is showNotice in src/nav.html): each comes once and has a
// button to close it. A message is made when the player opens a page, not by a timer, so it is always true at that moment, and one
// that was made but not seen in time is dropped.
const DAY = 86400000, WEEK = 7 * DAY;
// Free weeks that ended before these messages existed are left alone.
export const SINCE = Date.parse('2026-12-27T00:00:00+05:30');
export const FEW = { reviews: 3, puzzles: 5 }; // fewer than this isn't worth a mention

const dayIn = (t, zone) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
// Which message fits now, or null. w: { started_at, ends_at, pro_until }. zone: the player's own time zone, because "tomorrow" is theirs.
export function fitting(w, t, zone) {
  if (!w || w.pro_until !== w.ends_at) return null; // more Pro from a code or from inviting friends: the free week isn't what ends
  if (t >= w.ends_at) return w.ends_at >= SINCE && t < w.ends_at + WEEK ? 'trial-over' : null;
  const last = dayIn(w.ends_at, zone);
  if (dayIn(t, zone) === last) return 'trial-today';
  if (dayIn(t + DAY, zone) === last) return 'trial-tomorrow';
  return t < w.started_at + DAY ? 'trial-start' : null;
}

// All the words. Each one is also in src/i18n (the English must be the same there).
const ENDS = 'Nothing is charged. After that you’re on Free: your games and ratings stay, and playing bots and friends stays unlimited.';
export function wordsOf(kind, did = {}, limits = {}) {
  if (kind === 'trial-start') return ['Your first 7 days of Pro are free', 'Two good things to try: play a game and review it to see your best moves and your mistakes, and solve as many puzzles as you like.'];
  if (kind === 'trial-tomorrow') return ['Your free Pro week ends tomorrow', ENDS];
  if (kind === 'trial-today') return ['Your free Pro week ends today', ENDS];
  const r = did.reviews >= FEW.reviews, p = did.puzzles >= FEW.puzzles;
  return [
    r && p ? `You reviewed ${did.reviews} games and solved ${did.puzzles} puzzles in your free Pro week` : r ? `You reviewed ${did.reviews} games in your free Pro week`
      : p ? `You solved ${did.puzzles} puzzles in your free Pro week` : 'Your free Pro week is over',
    `You’re on Free now, and nothing was charged. Playing bots and friends stays unlimited, and you have ${limits.review} game reviews and ${limits.puzzle} rated puzzles a day.`,
  ];
}

// Puts the message that fits now among the player's notices, if they haven't had it. The tables must exist.
export async function trialNotice(env, userId, t, zone, limits) {
  const w = await env.DB.prepare(`SELECT t.started_at, t.ends_at, p.pro_until,
      (SELECT group_concat(kind || CASE WHEN seen_at IS NULL THEN '' ELSE ' seen' END) FROM notices WHERE user_id = ?1 AND (kind LIKE 'trial-%' OR kind = 'pro-free')) AS had
    FROM pro_trials t JOIN pro_plans p ON p.user_id = t.user_id WHERE t.user_id = ?1`).bind(userId).first();
  if (!w) return;
  const kind = fitting(w, t, zone), all = w.had ? w.had.split(',') : [], had = all.filter(k => k.startsWith('trial-'));
  if (had.some(k => !k.endsWith(' seen') && k !== kind)) await env.DB.prepare("UPDATE notices SET seen_at = ?1 WHERE user_id = ?2 AND kind LIKE 'trial-%' AND kind != ?3 AND seen_at IS NULL").bind(t, userId, kind || '').run();
  if (!kind || had.some(k => k.startsWith(kind))) return;
  if (kind === 'trial-start' && all.length > had.length) return; // not new: they joined while Pro was free for everyone (src/free-pro.js)
  if (kind === 'trial-today' && had.includes('trial-tomorrow seen')) return; // they know
  const did = kind === 'trial-over' ? await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM reviewed_games WHERE user_id = ?1 AND reviewed_at >= ?2 AND reviewed_at < ?3) AS reviews,
      (SELECT COUNT(DISTINCT puzzle_id) FROM puzzle_attempts WHERE user_id = ?1 AND ok = 1 AND created_at >= ?2 AND created_at < ?3) AS puzzles`).bind(userId, w.started_at, w.ends_at).first() : {};
  const [title, body] = wordsOf(kind, did, limits);
  // Two pages opened at the same moment: only one of them adds it.
  await env.DB.prepare('INSERT INTO notices (user_id, kind, title, body, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM notices WHERE user_id = ?1 AND kind = ?2)')
    .bind(userId, kind, title, body, t).run();
}
