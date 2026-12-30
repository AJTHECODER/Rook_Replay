// The server's side of "Ask your coach" (/coach/ask): a player's saved games for the coach to count, and what Stockfish found in them.
// The answers are worked out in the browser (src/ask-coach-core.js, src/coach-check.js).
import { FIRST_PLIES, KINDS } from './ask-coach-core.js';
import { rivalOf } from './bot-name.js';

const MOST = 3000; // games that are sent, the latest ones
const NORMAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w ';
const OLD_BOTS = { beginner: 900, casual: 1320, intermediate: 1600, club: 1900, master: 2300, grandmaster: 2700, max: 3200 };
const TABLE = 'CREATE TABLE IF NOT EXISTS coach_checks (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, data TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))';
let ready = false;
async function ensure(env) { if (!ready) { await env.DB.prepare(TABLE).run(); ready = true; } }

const FIELDS = ['opponent', 'bot', 'coachName', 'ladder', 'story', 'legend', 'past', 'find', 'bf', 'fix', 'takebacks', 'hints', 'coach', 'evalShown', 'resumedAt', 'ended'];
const field = f => f === 'find' ? `json_type(j, '$.find') = 'object' AS x_find` : `json_extract(j, '$.${f}') AS x_${f}`;
// Whether Stockfish should look at a game: normal chess from the normal position, played by the player alone with their eyes open.
const usable = g => g.variant === 'standard' && g.start_fen.startsWith(NORMAL) && g.ply_count >= 10 && !g.x_fix && !g.x_bf;

export async function coachGames(env, user) {
  await ensure(env);
  const { results } = await env.DB.prepare(`SELECT g.*, c.data AS checked, ${FIELDS.map(field).join(', ')} FROM (
      SELECT id, created_at, variant, start_fen, substr(moves, 1, ${FIRST_PLIES * 6}) AS moves, player_color, preset, result, termination, time_control, ply_count, CASE WHEN json_valid(extra) THEN extra ELSE '{}' END AS j
      FROM games WHERE user_id = ?1 ORDER BY created_at DESC, id DESC LIMIT ${MOST + 1}) g
    LEFT JOIN coach_checks c ON c.user_id = ?1 AND c.game_id = g.id ORDER BY g.created_at DESC, g.id DESC`).bind(user.id).all();
  return { more: results.length > MOST, games: results.slice(0, MOST).map(g => {
    const ex = Object.fromEntries(FIELDS.map(f => [f, g['x_' + f] === null ? undefined : g['x_' + f]])), can = usable(g);
    const level = OLD_BOTS[g.preset] || (/^e\d+$/.test(g.preset || '') ? +g.preset.slice(1) : null);
    let check; try { check = can && g.checked ? JSON.parse(g.checked) : undefined; } catch (e) {}
    return { id: g.id, t: Number.isInteger(ex.ended) && ex.ended > 0 && ex.ended < g.created_at ? ex.ended : g.created_at, variant: g.variant, color: g.player_color, result: g.result, end: g.termination, tc: g.time_control,
      friend: !!ex.opponent, against: ex.opponent || (g.preset ? rivalOf(g.preset, ex) : null), level, helped: !!(ex.takebacks || ex.hints || ex.coach || ex.evalShown || ex.fix), can, check,
      // For the openings. A game that went on after a take-back from its end is there twice.
      opens: can && !ex.resumedAt || undefined, moves: can ? g.moves.split(' ').slice(0, FIRST_PLIES).join(' ') : undefined };
  }) };
}
const FEN = /^[1-8pnbrqkPNBRQK\/]{15,72} [wb] - (-|[a-h][36]) 0 1$/, WORTH = { win: 2, draw: 1, loss: 0 };
// What a browser found in a game, or null when it can't be right.
function clean(b, plies) {
  const ply = n => Number.isInteger(n) && n >= 0 && n < plies;
  if (!Array.isArray(b.m) || b.m.length > 40 || !b.m.every(x => Array.isArray(x) && x.length === 2 && ply(x[0]) && Object.hasOwn(KINDS, x[1]))) return null;
  const t = b.tb;
  if (t === null || t === 'later') return { m: b.m, tb: t };
  if (!t || typeof t !== 'object') return null;
  if (t.ok === 1) return { m: b.m, tb: { ok: 1 } };
  return ply(t.at) && WORTH[t.had] > WORTH[t.got] && FEN.test(t.fen) ? { m: b.m, tb: { at: t.at, had: t.had, got: t.got, fen: t.fen } } : null;
}
export async function saveCheck(env, user, b) {
  await ensure(env);
  const g = await env.DB.prepare(`SELECT id, variant, start_fen, ply_count, json_extract(j, '$.fix') AS x_fix, json_extract(j, '$.bf') AS x_bf
    FROM (SELECT *, CASE WHEN json_valid(extra) THEN extra ELSE '{}' END AS j FROM games WHERE id = ? AND user_id = ?)`).bind(Number.isInteger(b.id) ? b.id : 0, user.id).first();
  if (!g) return 'Not your game.';
  const data = usable(g) && clean(b, g.ply_count);
  if (!data) return 'Bad check.';
  await env.DB.prepare('INSERT INTO coach_checks (user_id, game_id, data, t) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, game_id) DO UPDATE SET data = excluded.data, t = excluded.t').bind(user.id, g.id, JSON.stringify(data), Date.now()).run();
  return null;
}
// A famous game that begins like this one: the longest shared beginning, at least two moves of each side.
export async function famousLike(env, line) {
  if (!/^[a-hKQRBNOx1-8=+#-]+( [a-hKQRBNOx1-8=+#-]+){3,29}$/.test(line)) return null;
  const want = line.split(' '), begin = want.slice(0, 4).join(' ');
  const { results } = await env.DB.prepare("SELECT id, white, black, year, result, moves FROM db_games WHERE source = 'famous' AND white NOT IN ('', '?') AND black NOT IN ('', '?') AND substr(moves, 1, ?1) = ?2").bind(begin.length + 1, begin + ' ').all();
  let best = null, most = 0;
  for (const g of results) { const m = g.moves.split(' '); let n = 0; while (n < want.length && m[n] === want[n]) n++; if (n > most) { most = n; best = g; } }
  return best && { id: best.id, white: best.white, black: best.black, year: best.year, plies: most };
}
