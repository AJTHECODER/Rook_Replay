// The numbers on the admin page's dashboard: new players, games, visitors and which features are used.
// Everything here is a total. Days run midnight to midnight, India time.
const DAY = 86400000, IST = 5.5 * 3600000;
export const indiaDay = t => new Date(t + IST).toISOString().slice(0, 10);

// ------------------------------------------------------------ things the other tables don't record
// How many times a day something was done, by everyone together: no name, account or visitor code is kept.
const COUNTS_TABLE = 'CREATE TABLE IF NOT EXISTS feature_counts (day TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what))';
const COUNTED = ['guest-game', 'guest-puzzle', 'guest-daily', 'guest-won-game', 'guest-saved-draw', 'guest-endgame-ladder', 'guest-friend', 'watch', 'sprint', 'survival', 'gif', 'two-players', 'two-minute-lesson', 'win-picture', 'year-picture', 'first-puzzle-open', 'first-puzzle', 'fix-game-open', 'fix-game', 'app-offer', 'app-install']; // sent by countUse() in src/count-use.js, except guest-friend and watch, which src/worker.js counts itself
export async function countUse(env, what) {
  if (!COUNTED.includes(what)) return false;
  await env.DB.prepare(COUNTS_TABLE).run();
  await env.DB.prepare('INSERT INTO feature_counts (day, what, n) VALUES (?, ?, 1) ON CONFLICT (day, what) DO UPDATE SET n = n + 1').bind(indiaDay(Date.now()), what).run();
  return true;
}

// ------------------------------------------------------------ the features
// A game between two friends is saved once for each of them, starting with the same {"online":"<game>"}: count it once.
const ONLINE = `extra LIKE '{"online":%'`;
const GAME = `COUNT(DISTINCT CASE WHEN ${ONLINE} THEN substr(extra, 1, instr(extra, ',')) ELSE id END)`;
const COACH = `extra LIKE '%"bot":"coach"%'`;
const BOT = `extra IS NOT NULL AND NOT (${ONLINE})`;
const games = (where, done = 'game') => ({ table: 'games', where, count: GAME, done });
// name, the pages it lives on (a * at the end takes in everything below), and what counts as using it:
// rows of a table that has a user_id (or `user`) and a time `t`, and `guests`, a name from COUNTED.
// `everyone` and `tried` are names from COUNTED too: how often it was done, and opened if it has no page of its own.
// "Play the bots" stays first: FEATURE_OF_VISIT below counts on that.
// To add a feature, add a line here (each `table` is one database query, and Cloudflare allows 50 per page load; this uses about 37). Pages that aren't listed still show under "All pages".
const FEATURES = [
  { name: 'Play the bots', pages: ['/board'], ...games(`(extra IS NULL OR NOT (${ONLINE})) AND variant != 'bughouse' AND NOT COALESCE(${COACH}, 0)`), guests: 'guest-game' },
  { name: 'Chess variants', pages: [], ...games("variant NOT IN ('standard', 'bughouse')") },
  { name: 'Your coach', pages: ['/coach'], ...games(`${BOT} AND ${COACH}`) },
  { name: 'Ask your coach', pages: ['/coach/ask'], table: 'coach_checks', t: 't', done: 'game checked', plural: 'games checked' },
  { name: 'Bot ladder', pages: ['/ladder'] },
  { name: 'Story mode', pages: ['/story'], table: 'story', t: 'updated_at', done: 'player winning islands', plural: 'players winning islands' },
  { name: 'Daily quests', pages: ['/quests'], table: 'quest_days', t: 't', where: 'sticker IS NOT NULL', done: 'chest opened', plural: 'chests opened' },
  { name: 'Chess passport', pages: ['/passport'] },
  { name: 'Play a legend', pages: ['/legends'] },
  { name: 'Play your past self', pages: ['/legends/you'], ...games(`extra LIKE '%"past":"%'`) },
  { name: 'Find my Elo', pages: ['/find-my-elo'], ...games(`extra LIKE '%"find":{%'`) },
  { name: 'Play a friend', pages: ['/play', '/play/*'], ...games(ONLINE) },
  { name: 'Clubs', pages: ['/clubs', '/clubs/*', '/club/*'] },
  { name: 'Friends who played without an account', pages: [], everyone: 'guest-friend', done: 'game' },
  { name: 'Watching friends’ games', pages: [], everyone: 'watch', done: 'game watched', plural: 'games watched' },
  { name: 'Rooms', pages: ['/rooms', '/rooms/*', '/room/*'] },
  { name: 'Tournaments and team battles', pages: ['/tournaments', '/tournaments/*', '/holiday'], table: 'tournaments', t: 'created_at', user: 'creator_id', done: 'tournament or battle started', plural: 'tournaments and battles started' },
  { name: 'Weekly challenge', pages: ['/challenge'] },
  { name: 'Leaderboards', pages: ['/leaderboard'] },
  { name: 'Season leagues', pages: ['/leagues'] },
  { name: 'Bughouse', pages: ['/bughouse'], ...games("variant = 'bughouse'") },
  { name: 'Blindfold training', pages: ['/blindfold'] },
  { name: 'Two players, one device', pages: ['/two-players'], everyone: 'two-players', done: 'game' },
  { name: 'Chess clock', pages: ['/clock'] },
  { name: 'First puzzle for new visitors', pages: [], tried: 'first-puzzle-open', everyone: 'first-puzzle', done: 'solved', plural: 'solved' },
  { name: 'Puzzles', pages: ['/puzzles'], table: 'puzzle_attempts', t: 'created_at', done: 'puzzle', guests: 'guest-puzzle' },
  { name: 'Daily puzzle', pages: [], table: 'daily_puzzle', t: 't', done: 'solved', plural: 'solved', guests: 'guest-daily' },
  { name: 'Win the won game', pages: ['/won-game'], table: 'won_games', t: 't', where: 'won > 0', done: 'game won', plural: 'games won', guests: 'guest-won-game' },
  { name: 'Save the draw', pages: [], table: 'saved_draws', t: 't', where: 'won > 0', done: 'draw saved', plural: 'draws saved', guests: 'guest-saved-draw' }, // on the page above
  { name: 'Fix my game', pages: [], tried: 'fix-game-open', everyone: 'fix-game', done: 'game won', plural: 'games won' },
  { name: 'Puzzle Sprint', pages: [], everyone: 'sprint', done: 'run' },
  { name: 'Puzzle Survival', pages: [], everyone: 'survival', done: 'run' },
  { name: 'Puzzle battles', pages: [], table: 'puzzle_battles', t: 'created_at', user: 'creator_id', done: 'battle' },
  { name: 'Puzzle duels', pages: ['/duel', '/duel/*'], table: 'puzzle_duels', done: 'duel made', plural: 'duels made' },
  { name: 'Puzzle maker', pages: ['/puzzle-maker', '/p/*'], table: 'player_puzzles', done: 'puzzle made', plural: 'puzzles made' },
  { name: 'What’s my level?', pages: ['/level'] },
  { name: 'Today’s practice', pages: ['/training'], table: 'training', t: 't', done: 'practice started', plural: 'practices started' },
  { name: 'Pawn to Queen', pages: ['/school'], table: 'school', t: 'updated_at', done: 'player learning', plural: 'players learning' },
  { name: 'Opening study', pages: ['/opening-study'], table: 'opening_study', t: 't', done: 'line learned', plural: 'lines learned' },
  { name: 'Opening traps', pages: ['/traps'], table: 'traps_done', t: 't', done: 'trap learned', plural: 'traps learned' },
  { name: 'Checkmate patterns', pages: ['/mates'], table: 'mates_done', t: 't', done: 'pattern learned', plural: 'patterns learned' },
  { name: 'Two-minute lesson', pages: ['/two-minute-lesson'], everyone: 'two-minute-lesson', done: 'lesson finished', plural: 'lessons finished' },
  { name: 'Lessons', pages: ['/lessons'], table: 'lesson_done', t: 'created_at', done: 'lesson finished', plural: 'lessons finished' },
  { name: 'Guess the move', pages: ['/games/guess'], table: 'guess_games', t: 't', done: 'game finished', plural: 'games finished' }, // before Famous games, which takes everything below /games/
  { name: 'Famous games', pages: ['/games', '/games/*'] },
  { name: 'Endgames', pages: ['/endgames'], table: 'endgame_stars', t: 't', done: 'challenge passed', plural: 'challenges passed' },
  { name: 'Endgame ladder', pages: ['/endgames/ladder'], table: 'endgame_ladder', t: 't', where: 'won > 0', done: 'step climbed', plural: 'steps climbed', guests: 'guest-endgame-ladder' },
  { name: 'Endgame tablebase', pages: ['/endgames/tablebase'] },
  { name: 'Opening repertoire', pages: ['/repertoire'] },
  { name: 'Coordinates trainer', pages: ['/coords'] },
  { name: 'Vision trainer', pages: ['/vision'] },
  { name: 'Opening quiz', pages: ['/opening-quiz'] },
  { name: 'Analysis board', pages: ['/analysis'] },
  { name: 'Game review', pages: [], table: 'reviewed_games', t: 'reviewed_at', done: 'review' },
  { name: 'Installed as an app', pages: [], tried: 'app-offer', everyone: 'app-install', done: 'install' }, // installs on an iPhone can't be seen
  { name: 'GIF maker', pages: ['/gif'], everyone: 'gif', done: 'GIF' },
  { name: 'Share a win', pages: [], everyone: 'win-picture', done: 'picture' },
  { name: 'Year in chess', pages: ['/year'], everyone: 'year-picture', done: 'picture' },
  { name: 'Database', pages: ['/database'] },
  { name: 'Stats & badges', pages: ['/stats', '/achievements'] },
  { name: 'Coach’s letter', pages: ['/report'], table: 'coach_letters', t: 'created_at', done: 'letter opened', plural: 'letters opened' },
  { name: 'Game of the week', pages: ['/game-of-the-week'] },
  { name: 'What’s new', pages: ['/whats-new'] },
  { name: 'Profiles', pages: ['/profile'] },
  { name: 'Friends list', pages: ['/friends'] },
  { name: 'Rivals', pages: ['/rivals'] },
  { name: 'Shared games', pages: ['/g/*'], table: 'game_shares', t: 'created_at', done: 'game shared', plural: 'games shared' },
];
// SQL that turns a visit's page into its place in FEATURES. The home page is the board for players, and was
// written down as "/" for them too before the board got its own name.
const FEATURE_OF_VISIT = `CASE WHEN path = '/' AND member > 0 THEN 0 ${FEATURES.flatMap((f, i) => f.pages.map(p =>
  p.endsWith('*') ? `WHEN path LIKE '${p.slice(0, -1)}%' THEN ${i}` : `WHEN path = '${p}' THEN ${i}`)).join(' ')} END`;

// ------------------------------------------------------------ the dashboard
// days: how far back. withAdmins: also count what admins do (left out otherwise: on a small site they'd be most of it).
export async function dashboardData(env, days, withAdmins) {
  const midnight = Math.floor((Date.now() + IST) / DAY) * DAY - IST;
  const from = midnight - (days - 1) * DAY, before = from - days * DAY;
  // Some tables are only made when their feature is first used.
  const rows = async (sql, ...args) => {
    try { return (await env.DB.prepare(sql).bind(...args).all()).results; }
    catch (e) { if (/no such table/i.test(e && e.message)) return []; throw e; }
  };
  const players = (col = 'user_id') => withAdmins ? '1' : `${col} NOT IN (SELECT id FROM users WHERE role = 'admin')`;
  const seen = withAdmins ? '1' : 'member < 2';
  const dayOf = t => `date((${t} + ${IST}) / 1000, 'unixepoch')`;
  const ACTIVE = [['games', 'created_at'], ['puzzle_attempts', 'created_at'], ['daily_puzzle', 't'], ['lesson_done', 'created_at'], ['reviewed_games', 'reviewed_at'], ['endgame_stars', 't'], ['vision_best', 't'],
    ['school', 'updated_at'], ['opening_study', 't'], ['traps_done', 't'], ['training', 't'], ['guess_games', 't'], ['story', 'updated_at'], ['player_puzzles', 'created_at'], ['won_games', 't'], ['saved_draws', 't'], ['endgame_ladder', 't']];

  const [signups, gameDays, visitDays, before1, before2, total, firsts, byFeature, pages, refs, counts, adminGames, active, activity] = await Promise.all([
    rows(`SELECT ${dayOf('created_at')} AS day, COUNT(*) AS n FROM users WHERE created_at >= ? AND ${players('id')} GROUP BY day`, from),
    rows(`SELECT ${dayOf('created_at')} AS day, ${GAME} AS n FROM games WHERE created_at >= ? AND ${players()} GROUP BY day`, from),
    // Visitors are only told apart within one day, so over several days this adds up the days.
    rows(`SELECT day, COUNT(*) AS n, SUM(views > 1) AS more FROM (SELECT ${dayOf('t')} AS day, vid, COUNT(DISTINCT path) AS views FROM visits WHERE t >= ? AND ${seen} GROUP BY 1, vid) GROUP BY day`, from),
    rows(`SELECT COUNT(*) AS n FROM users WHERE created_at >= ? AND created_at < ? AND ${players('id')}`, before, from),
    rows(`SELECT ${GAME} AS n FROM games WHERE created_at >= ? AND created_at < ? AND ${players()}`, before, from),
    rows(`SELECT COUNT(*) AS n FROM users WHERE ${players('id')}`),
    rows('SELECT (SELECT MIN(created_at) FROM users) AS users, (SELECT MIN(t) FROM visits) AS visits'),
    rows(`SELECT ${FEATURE_OF_VISIT} AS f, COUNT(DISTINCT vid || day) AS n FROM visits WHERE t >= ? AND ${seen} GROUP BY f`, from),
    rows(`SELECT CASE WHEN path LIKE '/games/%' THEN '/games/…' ELSE path END AS page, COUNT(*) AS views, COUNT(DISTINCT vid || day) AS visitors FROM visits WHERE t >= ? AND ${seen} GROUP BY page ORDER BY visitors DESC, views DESC LIMIT 60`, from),
    rows(`SELECT ref, COUNT(DISTINCT vid || day) AS visitors FROM visits WHERE t >= ? AND ${seen} AND ref IS NOT NULL GROUP BY ref ORDER BY visitors DESC LIMIT 15`, from),
    rows('SELECT day, what, n FROM feature_counts WHERE day >= ?', indiaDay(from)),
    withAdmins ? [] : rows(`SELECT ${GAME} AS n FROM games WHERE created_at >= ? AND NOT (${players()})`, from),
    Promise.all(ACTIVE.map(([table, t]) => rows(`SELECT DISTINCT user_id FROM ${table} WHERE ${t} >= ? AND ${players()}`, from))),
    Promise.all(FEATURES.map(f => f.table ? rows(`SELECT ${f.count || 'COUNT(*)'} AS n, COUNT(DISTINCT ${f.user || 'user_id'}) AS players FROM ${f.table} WHERE ${f.t || 'created_at'} >= ? AND ${players(f.user)}${f.where ? ` AND (${f.where})` : ''}`, from) : [])),
  ]);

  const counted = what => counts.reduce((sum, c) => sum + (c.what === what ? c.n : 0), 0);
  const on = (list, day) => list.find(r => r.day === day) || {};
  const series = Array.from({ length: days }, (_, i) => {
    const day = indiaDay(from + i * DAY), v = on(visitDays, day);
    const guest = counts.find(c => c.day === day && c.what === 'guest-game');
    return { day, players: on(signups, day).n || 0, games: on(gameDays, day).n || 0, guestGames: guest ? guest.n : 0, visitors: v.n || 0, more: v.more || 0 };
  });
  const first = firsts[0] || {};
  return {
    days, series,
    // How the days before compare, once the site is old enough for that.
    before: first.users && first.users <= before ? { players: before1[0].n, games: before2[0].n } : null,
    totalPlayers: total[0].n,
    activePlayers: new Set(active.flat().map(r => r.user_id)).size,
    adminGames: adminGames[0] ? adminGames[0].n : 0,
    visitsSince: first.visits ? indiaDay(first.visits) : null,
    features: FEATURES.map((f, i) => {
      const a = activity[i][0] || { n: 0, players: 0 }, opened = byFeature.find(r => r.f === i);
      return {
        name: f.name, opened: f.tried ? counted(f.tried) : f.pages.length ? (opened ? opened.n : 0) : null,
        done: f.everyone ? counted(f.everyone) : a.n, players: a.players, guests: f.guests ? counted(f.guests) : 0,
        one: f.done || null, many: f.plural || (f.done ? f.done + 's' : null),
      };
    }),
    pages, refs,
  };
}
