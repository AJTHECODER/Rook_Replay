// Season leagues: Bronze, Silver and Gold. A season is one calendar month (India time, like the weekly challenge).
// Players earn points from what they already do on the site, so nothing is counted twice or stored as they play:
// points are added up from the saved games, puzzles and daily puzzles of that month.
// Moving up means reaching the goal, not beating other players, so it works with any number of players.
// Nobody moves down. When a month is over, closeSeasons writes everyone's result to league_results.
// The trophies are pictures of 3D models made for this page: src/landing/trophy-<id>.webp, and -small for lists.
export const LEAGUES = [
  { name: 'Bronze', id: 'bronze', trophy: 'bronze pawn', goal: 100 },
  { name: 'Silver', id: 'silver', trophy: 'silver knight', goal: 200 },
  { name: 'Gold', id: 'gold', trophy: 'gold queen', goal: 300 }, // reaching this one earns a gold star
];
const TOP = LEAGUES.length - 1;
// The daily limits keep it fair for people with less time, and make playing hundreds of quick games pointless.
export const POINTS = { win: 5, draw: 3, loss: 2, gamesADay: 5, minMoves: 5, puzzle: 1, puzzlesADay: 10, daily: 3 };
const FIRST_SEASON = '2026-12';
const TABLE_ROWS = 50;

const IST = 19800000, DAY = 86400000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function season(key) {
  const y = +key.slice(0, 4), m = +key.slice(5, 7) - 1;
  const next = new Date(Date.UTC(y, m + 1, 1));
  return { key, name: `${MONTHS[m]} ${y}`, start: Date.UTC(y, m, 1) - IST, end: next.getTime() - IST,
    lastDay: `${new Date(next.getTime() - DAY).getUTCDate()} ${MONTHS[m]}`, nextStart: `1 ${MONTHS[next.getUTCMonth()]}`, next: next.toISOString().slice(0, 7) };
}
export const seasonAt = t => season(new Date(t + IST).toISOString().slice(0, 7));

let ready = false;
export async function ensureLeagueTables(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS league_seasons (season TEXT PRIMARY KEY, players INTEGER NOT NULL, closed_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS league_results (season TEXT NOT NULL, user_id INTEGER NOT NULL, league INTEGER NOT NULL, points INTEGER NOT NULL, place INTEGER, reached INTEGER NOT NULL, PRIMARY KEY (season, user_id))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_league_results_user ON league_results(user_id, season)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS daily_puzzle (user_id INTEGER NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))'),
    // So adding up a month reads that month only, not every game ever played.
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_games_created ON games(created_at)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_created ON puzzle_attempts(created_at)'),
  ]);
  ready = true;
}

const dayOf = col => `(${col} + ${IST}) / ${DAY}`;
const P = POINTS;
// ?1 and ?2 are the start and end of the month. The best games of each day count, up to the daily limit.
const POINTS_SQL = `
  SELECT user_id, SUM(p) AS games, 0 AS puzzles, 0 AS daily FROM (
    SELECT user_id, p, ROW_NUMBER() OVER (PARTITION BY user_id, day ORDER BY p DESC) AS n FROM (
      SELECT user_id, ${dayOf('created_at')} AS day, CASE result WHEN 'win' THEN ${P.win} WHEN 'draw' THEN ${P.draw} ELSE ${P.loss} END AS p
      FROM games WHERE created_at >= ?1 AND created_at < ?2 AND ply_count >= ${P.minMoves * 2} AND COALESCE(extra, '') NOT LIKE '%"visitor":true%' AND COALESCE(extra, '') NOT LIKE '%"fix":true%' AND COALESCE(extra, '') NOT LIKE '%"past":"%'))
  WHERE n <= ${P.gamesADay} GROUP BY user_id
  UNION ALL
  SELECT user_id, 0, SUM(p), 0 FROM (
    SELECT user_id, MIN(COUNT(*), ${P.puzzlesADay}) * ${P.puzzle} AS p FROM puzzle_attempts WHERE ok = 1 AND created_at >= ?1 AND created_at < ?2
    GROUP BY user_id, ${dayOf('created_at')})
  GROUP BY user_id
  UNION ALL
  SELECT user_id, 0, 0, COUNT(*) * ${P.daily} FROM daily_puzzle WHERE t >= ?1 AND t < ?2 GROUP BY user_id`;

// Everyone with points in a season, best first, with the league they are in. Admin accounts have points and a league
// but no place, because they are left off the site's other leaderboards too. Equal points share a place.
export async function standings(env, s) {
  const { results } = await env.DB.prepare(`
    SELECT u.id, u.username, u.role = 'admin' AS admin, SUM(x.games) AS games, SUM(x.puzzles) AS puzzles, SUM(x.daily) AS daily, SUM(x.games + x.puzzles + x.daily) AS points,
      COALESCE((SELECT MIN(r.league + r.reached, ${TOP}) FROM league_results r WHERE r.user_id = u.id AND r.season < ?3 ORDER BY r.season DESC LIMIT 1), 0) AS league
    FROM (${POINTS_SQL}) x JOIN users u ON u.id = x.user_id WHERE u.disabled = 0
    GROUP BY u.id HAVING points > 0 ORDER BY points DESC, u.username COLLATE NOCASE`).bind(s.start, s.end, s.key).all();
  let n = 0, place = 0, last = null;
  for (const r of results) {
    r.reached = r.points >= LEAGUES[r.league].goal;
    if (r.admin) { r.place = null; continue; }
    n++;
    if (r.points !== last) { place = n; last = r.points; }
    r.place = place;
  }
  return results;
}

// Writes down the result of every month that is over and not written yet. Safe to call often and at the same time:
// each month is written in one go, and only by the first caller. The notices table must exist.
let closedUpTo = null;
export async function closeSeasons(env, t) {
  await ensureLeagueTables(env);
  const current = seasonAt(t).key;
  if (closedUpTo === current) return;
  const last = await env.DB.prepare('SELECT MAX(season) AS s FROM league_seasons').first();
  let s = season(last.s ? season(last.s).next : FIRST_SEASON);
  for (; s.key < current; s = season(s.next)) {
    const rows = await standings(env, s);
    const open = 'NOT EXISTS (SELECT 1 FROM league_seasons WHERE season = ?1)';
    const q = [];
    for (const r of rows) {
      q.push(env.DB.prepare(`INSERT INTO league_results (season, user_id, league, points, place, reached) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE ${open}`)
        .bind(s.key, r.id, r.league, r.points, r.place, r.reached ? 1 : 0));
      // Only good news is told: nobody hears that they missed the goal.
      if (r.reached) {
        const to = LEAGUES[r.league + 1];
        q.push(env.DB.prepare(`INSERT INTO notices (user_id, kind, title, body, created_at) SELECT ?2, 'league', ?3, ?4, ?5 WHERE ${open}`)
          .bind(s.key, r.id, to ? `You won the ${to.trophy} and moved up to ${to.name}!` : 'You earned a gold star in the Gold league!',
            `You made ${r.points} points in the ${s.name} league season.`, t));
      }
    }
    q.push(env.DB.prepare('INSERT OR IGNORE INTO league_seasons (season, players, closed_at) VALUES (?1, ?2, ?3)').bind(s.key, rows.filter(r => r.place).length, t));
    await env.DB.batch(q);
  }
  closedUpTo = current;
}

// A player's league now, and what they did in past seasons.
export async function leagueOf(env, userId) {
  await ensureLeagueTables(env);
  const { results } = await env.DB.prepare('SELECT season, league, points, place, reached FROM league_results WHERE user_id = ? ORDER BY season DESC').bind(userId).all();
  const league = results.length ? Math.min(TOP, results[0].league + results[0].reached) : 0;
  return {
    league, name: LEAGUES[league].name, id: LEAGUES[league].id, stars: results.filter(r => r.league === TOP && r.reached).length,
    past: results.slice(0, 12).map(r => ({ season: season(r.season).name, league: r.league, points: r.points, place: r.place, reached: !!r.reached })),
  };
}

// Everything the leagues page shows. user is null for visitors.
export async function leaguePage(env, user, t) {
  await closeSeasons(env, t);
  const s = seasonAt(t), rows = await standings(env, s);
  const row = r => ({ username: r.username, place: r.place, points: r.points, league: r.league, me: !!user && r.id === user.id });
  const ranked = rows.filter(r => r.place);
  const mine = user && rows.find(r => r.id === user.id);
  const table = ranked.slice(0, TABLE_ROWS).map(row);
  if (mine && mine.place && !table.some(r => r.me)) table.push(row(mine));
  const before = await env.DB.prepare('SELECT season, players FROM league_seasons ORDER BY season DESC LIMIT 1').first();
  const top = before ? (await env.DB.prepare(`SELECT u.username, r.place, r.points, r.league FROM league_results r JOIN users u ON u.id = r.user_id
    WHERE r.season = ? AND r.place <= 3 AND u.disabled = 0 ORDER BY r.place, u.username COLLATE NOCASE LIMIT 10`).bind(before.season).all()).results : [];
  return {
    season: { name: s.name, lastDay: s.lastDay, nextStart: s.nextStart }, leagues: LEAGUES, points: POINTS,
    me: user ? { ...(await leagueOf(env, user.id)), points: mine ? mine.points : 0, games: mine ? mine.games : 0, puzzles: mine ? mine.puzzles : 0, daily: mine ? mine.daily : 0,
      place: mine ? mine.place : null, unranked: user.role === 'admin' } : null,
    players: ranked.length, table, last: top.length ? { name: season(before.season).name, top } : null,
  };
}

// A club's points this month: what its members earned for their leagues, added up. Nothing is saved for it.
export async function clubPoints(env, clubId, user, t) {
  const s = seasonAt(t);
  const [rows, { results }] = await Promise.all([standings(env, s), env.DB.prepare('SELECT user_id FROM room_members WHERE room_id = ? AND removed = 0').bind(clubId).all()]);
  const inClub = new Set(results.map(m => m.user_id)), list = rows.filter(r => r.place && inClub.has(r.id));
  return { month: s.name.split(' ')[0], total: list.reduce((n, r) => n + r.points, 0), top: list.slice(0, 5).map(r => ({ name: r.username, points: r.points, me: r.id === user.id })) };
}
