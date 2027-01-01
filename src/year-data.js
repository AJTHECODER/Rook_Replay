// One player's year in numbers, for their own page /year (src/year.js). Only good things are counted here: there is no
// losing score, percentage or place among other players. Nothing is stored; it is added up when the page opens.
export const FIRST_YEAR = 2026;
const DAY = 86400000;
const STANDARD = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const EXTRA = f => `CASE WHEN json_valid(extra) THEN json_extract(extra, '$.${f}') END`;
const GAME = `variant, preset, player_color, start_fen, moves, result, termination, ply_count, ${EXTRA('opponent')} AS friend, ${EXTRA('bot')} AS bot, ${EXTRA('story')} AS story`;
// A fair game against a bot comes first (extra has "rated":true or "vrated":true), then a game against a friend, then
// games with hints, take-backs or odds.
const FAIR = `CASE WHEN extra LIKE '%rated":true%' THEN 2 WHEN extra LIKE '{"online":%' THEN 1 ELSE 0 END`;
const BOT_ELO = `CASE WHEN preset = 'max' THEN 3200 WHEN preset LIKE 'e%' THEN CAST(substr(preset, 2) AS INTEGER) ELSE 0 END`;

// tz: minutes, as from Date.getTimezoneOffset(), so the year starts and ends at the player's own midnight.
export async function yearData(env, userId, year, tz) {
  const from = Date.UTC(year, 0, 1) + tz * 60000, to = Date.UTC(year + 1, 0, 1) + tz * 60000;
  const ask = (sql, table) => env.DB.prepare(sql.replace('$MINE', `FROM ${table} WHERE user_id = ?1 AND created_at >= ?2 AND created_at < ?3`)).bind(userId, from, to);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS daily_puzzle (user_id INTEGER NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))').run();
  const [games, puzzles, daily, days, best, longest, starts] = await env.DB.batch([
    ask(`SELECT COUNT(*) AS games, COALESCE(SUM(result = 'win'), 0) AS wins, COALESCE(SUM(result = 'win' AND termination LIKE '%checkmate%'), 0) AS mates,
      COALESCE(SUM((ply_count + (player_color = 'white')) / 2), 0) AS moves $MINE`, 'games'),
    ask('SELECT COUNT(*) AS solved $MINE AND ok = 1', 'puzzle_attempts'),
    // The daily puzzles are kept by their day. The days without a time came along from before the account was made.
    env.DB.prepare('SELECT COUNT(*) AS solved FROM daily_puzzle WHERE user_id = ? AND day >= ? AND day < ?').bind(userId, `${year}-01-01`, `${year + 1}-01-01`),
    env.DB.prepare(`SELECT COUNT(*) AS days FROM (SELECT CAST((created_at - ?2) / ${DAY} AS INTEGER) AS d FROM games WHERE user_id = ?1 AND created_at >= ?2 AND created_at < ?3
      UNION SELECT CAST((created_at - ?2) / ${DAY} AS INTEGER) FROM puzzle_attempts WHERE user_id = ?1 AND created_at >= ?2 AND created_at < ?3
      UNION SELECT CAST(julianday(day) - julianday(?4) AS INTEGER) FROM daily_puzzle WHERE user_id = ?1 AND day >= ?4 AND day < ?5)`).bind(userId, from, to, `${year}-01-01`, `${year + 1}-01-01`),
    // Not from a position that was set up: mate in one from there is no win to remember.
    ask(`SELECT ${GAME}, ${FAIR} AS fair $MINE AND result = 'win' AND variant != 'bughouse' AND (variant != 'standard' OR start_fen = '${STANDARD}')
      ORDER BY fair DESC, ${BOT_ELO} DESC, COALESCE(termination LIKE '%checkmate%', 0) DESC, ply_count LIMIT 1`, 'games'),
    ask(`SELECT ${GAME} $MINE AND variant != 'bughouse' ORDER BY ply_count DESC, id DESC LIMIT 1`, 'games'),
    // The first 12 moves of each side: the page finds the names of the openings (games don't have them).
    ask(`SELECT substr(moves, 1, 125) AS m, COUNT(*) AS n $MINE AND variant = 'standard' AND start_fen = '${STANDARD}' AND ply_count > 1 GROUP BY m ORDER BY MAX(id) DESC LIMIT 1000`, 'games'),
  ]).then(rs => rs.map(r => r.results));
  return { year, ...games[0], solved: puzzles[0].solved + daily[0].solved, days: days[0].days, best: best[0] || null, longest: longest[0] || null, starts: starts.map(s => [s.m, s.n]) };
}
