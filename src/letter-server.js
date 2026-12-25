// The server's side of the coach's Sunday letter (/report). A letter is written once, the first time a player opens it, and kept as
// facts: numbers from the seven days before that Sunday, and one goal. src/coach-letter.js turns the facts into words, so nothing in
// a letter can be said that isn't counted here. No engine and no AI. Weeks run from Sunday to Saturday, India time.
import { REASONS } from './lost-games.js';
import { lessonOpenFor } from './lesson-access.js';
import { REPORT_THEMES } from './tactic-names.js';
import LESSONS from './lesson-data.json';

const DAY = 86400000, IST = 19800000;
const ACTIVE_DAYS = 28;      // someone who hasn't played for longer than this isn't told about new letters
const FAIR_TIME = 3 * DAY;   // a goal read later than this before the next letter is given more time

const indiaDay = t => Math.floor((t + IST) / DAY);
const keyOf = day => new Date(day * DAY).toISOString().slice(0, 10);
export const sundayOf = t => { const d = indiaDay(t); return keyOf(d - (d + 4) % 7); }; // day 0 was a Thursday
const startOf = week => Date.parse(week + 'T00:00:00Z') - IST;

let ready = false;
export async function ensureLetters(env) {
  if (ready) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS coach_letters (user_id INTEGER NOT NULL, week TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, week))').run();
  ready = true;
}

// ------------------------------------------------------------ the goal
// { id, need, since, base?, theme?, kept?, ...why it was chosen }. Every goal can be counted, so the next letter knows how it went.
const WHY_THEME = { hanging: 'hangingPiece', tactic: 'fork', mate: 'mateIn2', opening: 'opening', endgame: 'endgame' };
const nameOfGoal = g => g.id + (g.theme || '');
export function pickGoal({ quiet, why, week, weak, overall, lesson, last }) {
  if (quiet) return { id: 'back', need: 1 };
  const options = [];
  for (const x of why ? why.found : []) {
    const because = { ...x, lost: why.lost };
    if (WHY_THEME[x.why]) options.push({ id: 'theme', theme: WHY_THEME[x.why], need: 10, because });
    if (x.why === 'time') options.push({ id: 'clock', need: 3, because });
  }
  if (week.games.n && !week.reviews) options.push({ id: 'review', need: 1, games: week.games.n });
  if (weak && overall !== null && weak.pct < overall) options.push({ id: 'theme', theme: weak.theme, need: 10, pct: weak.pct, overall });
  if (lesson) options.push({ id: 'lesson', need: 1 });
  options.push({ id: 'puzzles', need: 15 }, { id: 'games', need: 3 });
  return options.find(g => !last || nameOfGoal(g) !== nameOfGoal(last)); // never the same one twice in a row
}
// How far a player is with a goal since it was given.
async function progressOf(env, userId, g) {
  const n = async (sql, ...more) => Number(((await env.DB.prepare(sql).bind(userId, ...more).first().catch(noTable)) || {}).n) || 0;
  if (g.id === 'theme') return Math.max(0, await n('SELECT solved AS n FROM puzzle_theme_stats WHERE user_id = ? AND theme = ?', g.theme) - g.base);
  if (g.id === 'puzzles') return n('SELECT COUNT(*) AS n FROM puzzle_attempts WHERE user_id = ? AND ok = 1 AND created_at >= ?', g.since);
  if (g.id === 'review') return n('SELECT COUNT(*) AS n FROM reviewed_games WHERE user_id = ? AND reviewed_at >= ?', g.since);
  if (g.id === 'lesson') return n('SELECT COUNT(*) AS n FROM lesson_done WHERE user_id = ? AND created_at >= ?', g.since);
  if (g.id === 'clock') return n("SELECT COUNT(*) AS n FROM games WHERE user_id = ? AND created_at >= ? AND time_control LIKE '%+%' AND time_control NOT LIKE '%+0'", g.since);
  return n('SELECT COUNT(*) AS n FROM games WHERE user_id = ? AND created_at >= ?', g.since);
}
const noTable = e => { if (/no such table/i.test(e && e.message)) return null; throw e; }; // some tables are only made when their feature is first used

// ------------------------------------------------------------ the facts
// tools: what src/worker.js already has for the numbers on Stats: { RATED_SQL, ratingFrom, tacticScores }.
async function facts(env, user, week, t, why, pro, { RATED_SQL, ratingFrom, tacticScores }) {
  const to = startOf(week), from = to - 7 * DAY, before = from - 7 * DAY;
  const all = async (sql, ...more) => ((await env.DB.prepare(sql).bind(user.id, ...more).all().catch(noTable)) || { results: [] }).results;
  const count = async (sql, ...more) => { const [r] = await all(sql, ...more); return Number(r && r.n) || 0; };
  const [games, rated, tries, [old], [total], themes, lessons, done, reviews, mates, daily, [prev]] = await Promise.all([
    all('SELECT result, created_at FROM games WHERE user_id = ? AND created_at >= ? AND created_at < ?', before, to),
    all(RATED_SQL + ' AND user_id = ? AND created_at < ? ORDER BY created_at, id', to),
    all('SELECT ok, rating_after, created_at FROM puzzle_attempts WHERE user_id = ? AND created_at >= ? AND created_at < ? ORDER BY id', before, to),
    all('SELECT rating_after AS r FROM puzzle_attempts WHERE user_id = ? AND created_at < ? ORDER BY id DESC LIMIT 1', from),
    all('SELECT COUNT(*) AS n, SUM(ok) AS ok FROM puzzle_attempts WHERE user_id = ?'),
    all('SELECT theme, played, solved FROM puzzle_theme_stats WHERE user_id = ?'),
    all('SELECT lesson_id FROM lesson_done WHERE user_id = ? AND created_at >= ? AND created_at < ?', from, to),
    all('SELECT lesson_id FROM lesson_done WHERE user_id = ?'),
    count('SELECT COUNT(*) AS n FROM reviewed_games WHERE user_id = ? AND reviewed_at >= ? AND reviewed_at < ?', from, to),
    count('SELECT COUNT(*) AS n FROM mates_done WHERE user_id = ? AND t >= ? AND t < ?', from, to),
    count('SELECT COUNT(*) AS n FROM daily_puzzle WHERE user_id = ? AND t >= ? AND t < ?', from, to),
    all('SELECT week, data, created_at FROM coach_letters WHERE user_id = ? AND week < ? ORDER BY week DESC LIMIT 1', week),
  ]);
  const part = (a, b) => {
    const g = games.filter(x => x.created_at >= a && x.created_at < b), p = tries.filter(x => x.created_at >= a && x.created_at < b), of = r => g.filter(x => x.result === r).length;
    return { games: { n: g.length, w: of('win'), d: of('draw'), l: of('loss') }, puzzles: { n: p.length, ok: p.filter(x => x.ok).length }, days: new Set([...g, ...p].map(x => indiaDay(Number(x.created_at)))).size, last: p.length ? p[p.length - 1].rating_after : null };
  };
  const now = part(from, to), earlier = part(before, from), H = ratingFrom(rated).history, mine = H.filter(h => h.t >= from), past = H.filter(h => h.t < from);
  const wins = l => Math.max(0, ...l.filter(h => h.res === 'win').map(h => h.opp));
  const titles = new Map(LESSONS.map(l => [l.id, l.title])), known = lessons.filter(l => titles.has(l.lesson_id));
  const data = {
    v: 1, games: now.games, puzzles: now.puzzles, days: now.days, reviews, mates, daily, lessons: known.length, lesson: known.length === 1 ? titles.get(known[0].lesson_id) : null,
    rating: mine.length ? { from: past.length ? past[past.length - 1].r : null, to: mine[mine.length - 1].r, n: mine.length } : null,
    beat: wins(mine) > wins(past) ? { bot: wins(mine), first: !wins(past) } : null,
    puzzleRating: now.last === null ? null : { from: old ? old.r : null, to: now.last },
    before: user.joined <= before ? { puzzles: earlier.puzzles, days: earlier.days } : null, // a new player has no earlier week to compare with
    last: null,
  };
  const quiet = !data.games.n && !data.puzzles.n && !reviews && !mates && !daily && !data.lessons;
  // How the last goal went, counted from the day it was given until now.
  let keep = null;
  const before1 = prev && JSON.parse(prev.data).goal;
  if (before1) {
    const have = await progressOf(env, user.id, before1), late = t - prev.created_at < FAIR_TIME;
    if (have < before1.need && !before1.kept && (have || late)) keep = { ...before1, kept: true };
    data.last = { goal: before1, have, late, keep: !!keep };
  }
  const solved = new Map(themes.map(x => [x.theme, x.solved])), overall = total && total.n ? Math.round(100 * total.ok / total.n) : null;
  const { weakest } = tacticScores(Object.fromEntries(themes.map(x => [x.theme, x])), overall);
  const finished = new Set(done.map(l => l.lesson_id)), lesson = LESSONS.some(l => !finished.has(l.id) && lessonOpenFor(l, pro ? 'pro' : 'free'));
  const goal = keep || pickGoal({ quiet, why, week: data, weak: weakest[0], overall, lesson, last: before1 });
  if (!keep) { goal.since = t; if (goal.id === 'theme') { goal.base = solved.get(goal.theme) || 0; goal.name = (REPORT_THEMES[goal.theme] || ['Opening'])[0]; } }
  return { ...data, quiet, goal };
}
// What the player's browser found in their lost games (src/lost-games.js: too much work for the server). Only numbers get through.
function cleanWhy(b) {
  const lost = Math.floor(b && b.lost), n = (v, max) => Number.isInteger(v) && v > 0 && v <= max ? v : null;
  if (!(lost > 0 && lost <= 30) || !Array.isArray(b.found)) return null;
  const found = b.found.slice(0, 2).filter(x => x && REASONS.includes(x.why) && n(x.n, lost)).map(x => ({ why: x.why, n: x.n, move: n(x.move, 500), ahead: n(x.ahead, x.n) }));
  return { lost, found };
}

// ------------------------------------------------------------ reading and writing
const read = r => ({ week: r.week, ...JSON.parse(r.data) });
// The letter of a week, or this week's. { write: true }: not written yet. { soon }: a new player's first one comes then.
export async function getLetter(env, user, t, asked) {
  await ensureLetters(env);
  const newest = sundayOf(t), week = /^\d{4}-\d\d-\d\d$/.test(asked || '') ? asked : newest;
  const one = await env.DB.prepare('SELECT week, data FROM coach_letters WHERE user_id = ? AND week = ?').bind(user.id, week).first();
  if (!one && week !== newest) return null;
  if (!one) return user.joined >= startOf(week) ? { soon: keyOf(indiaDay(startOf(week)) + 7) } : { write: true };
  const letter = read(one), older = await env.DB.prepare('SELECT week FROM coach_letters WHERE user_id = ? AND week < ? ORDER BY week DESC LIMIT 1').bind(user.id, week).first();
  return { letter, older: older ? older.week : null, newest: week === newest, have: week === newest ? await progressOf(env, user.id, letter.goal) : null };
}
export async function writeLetter(env, user, t, why, pro, tools) {
  await ensureLetters(env);
  const week = sundayOf(t), there = await getLetter(env, user, t);
  if (!there.write) return there;
  const data = await facts(env, user, week, t, cleanWhy(why), pro, tools);
  await env.DB.prepare('INSERT OR IGNORE INTO coach_letters (user_id, week, data, created_at) VALUES (?, ?, ?, ?)').bind(user.id, week, JSON.stringify(data), t).run(); // two tabs: the first one stays
  return getLetter(env, user, t);
}
// Sunday morning in India: tells everyone who played in the last four weeks that their letter is there, once. The table of notices must exist.
export async function tellAboutLetters(env, t) {
  const at = new Date(t + IST);
  if (at.getUTCDay() !== 0 || at.getUTCHours() < 8) return;
  await ensureLetters(env);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS coaches (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)').run();
  const week = sundayOf(t), start = startOf(week);
  await env.DB.batch([
    env.DB.prepare("UPDATE notices SET seen_at = ?1 WHERE kind = 'letter' AND seen_at IS NULL AND created_at < ?2").bind(t, start), // nobody finds a pile of them
    env.DB.prepare(`INSERT INTO notices (user_id, kind, title, created_at)
      SELECT u.id, 'letter', 'Your Sunday letter from ' || COALESCE(CASE WHEN json_valid(c.data) THEN json_extract(c.data, '$.name') END, 'Coach Rook'), ?1
      FROM users u LEFT JOIN coaches c ON c.user_id = u.id
      WHERE u.disabled = 0 AND u.created_at < ?2 AND u.id IN (SELECT user_id FROM games WHERE created_at >= ?3 UNION SELECT user_id FROM puzzle_attempts WHERE created_at >= ?3)
        AND NOT EXISTS (SELECT 1 FROM notices n WHERE n.user_id = u.id AND n.kind = 'letter' AND n.created_at >= ?2)
        AND NOT EXISTS (SELECT 1 FROM coach_letters l WHERE l.user_id = u.id AND l.week = ?4)`).bind(t, start, t - ACTIVE_DAYS * DAY, week),
  ]);
}
