// "Help train Spark!": players can let CheckBlitz use their games to train Spark, its own chess engine. SPARK_ASK = "on" in wrangler.jsonc.
// The rules:
// - Only after a yes, and only games that began after it. "No thanks" is kept, so nobody is asked twice, and nothing else is.
// - Only normal chess against a bot. In a game with a friend, one player's yes can't speak for the other.
// - What leaves the site (sparkFile) is the moves, the result and which side the player had: no name, account, date or bot.
// - A no later on, in Settings, takes all of that player's games off the list at once.
// The question is for players of 18 or older: the site doesn't know ages, so the button says so. It is asked in the bar for short messages
// (showNotice in src/nav.html). With the switch off nobody is asked and no game is added, but a yes can still be taken back.
const AFTER_GAMES = 3; // a new player gets to know the site first
const FILE_GAMES = 20000; // in one file
export const sparkAsks = env => env.SPARK_ASK === 'on';

let ready = false;
async function ensureSpark(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS spark_choice (user_id INTEGER PRIMARY KEY, yes INTEGER NOT NULL, t INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS spark_games (game_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_spark_games_user ON spark_games(user_id)'),
  ]);
  ready = true;
}

// What Settings shows. on: null before an answer.
export async function sparkChoice(env, userId) {
  await ensureSpark(env);
  const r = await env.DB.prepare('SELECT yes FROM spark_choice WHERE user_id = ?').bind(userId).first();
  return { on: r ? !!r.yes : null, asks: sparkAsks(env) };
}
export async function setSparkChoice(env, userId, on, t) {
  await ensureSpark(env);
  const keep = env.DB.prepare('INSERT INTO spark_choice (user_id, yes, t) VALUES (?1, ?2, ?3) ON CONFLICT(user_id) DO UPDATE SET yes = excluded.yes, t = excluded.t WHERE yes != excluded.yes').bind(userId, on ? 1 : 0, t);
  await env.DB.batch(on ? [keep] : [keep, env.DB.prepare('DELETE FROM spark_games WHERE user_id = ?').bind(userId)]);
}

// The question, when it is this player's turn for it: a message without a number, because only an answer ends it.
export async function sparkQuestion(env, userId) {
  if (!sparkAsks(env)) return null;
  await ensureSpark(env);
  const r = await env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM spark_choice WHERE user_id = ?1) AS answered, (SELECT COUNT(*) FROM (SELECT 1 FROM games WHERE user_id = ?1 LIMIT ${AFTER_GAMES})) AS games`).bind(userId).first();
  return r.answered || r.games < AFTER_GAMES ? null : { kind: 'spark' };
}

// A game has just been saved. began: when it began, or null if the page doesn't know (then it stays out).
export async function sparkGame(env, userId, gameId, began) {
  if (!sparkAsks(env) || began === null) return;
  await ensureSpark(env);
  await env.DB.prepare('INSERT OR IGNORE INTO spark_games (game_id, user_id) SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM spark_choice WHERE user_id = ?2 AND yes = 1 AND t <= ?3)').bind(gameId, userId, began).run();
}

// For /admin: how many, and the file for training. One game a line, in no order, so a line says nothing about who played it or when.
const FROM = "FROM spark_games s JOIN spark_choice c ON c.user_id = s.user_id AND c.yes = 1 JOIN games g ON g.id = s.game_id AND g.user_id = s.user_id";
export async function sparkCount(env) {
  await ensureSpark(env);
  return env.DB.prepare(`SELECT (SELECT COUNT(*) ${FROM}) AS games, (SELECT COUNT(*) FROM spark_choice WHERE yes = 1) AS players`).first();
}
export async function sparkFile(env) {
  await ensureSpark(env);
  const { results } = await env.DB.prepare(`SELECT g.moves, g.result, g.player_color ${FROM} ORDER BY random() LIMIT ${FILE_GAMES}`).all();
  return results.map(g => JSON.stringify({ moves: g.moves, result: g.result === 'draw' ? '1/2-1/2' : (g.result === 'win') === (g.player_color === 'white') ? '1-0' : '0-1', player: g.player_color }) + '\n').join('');
}
