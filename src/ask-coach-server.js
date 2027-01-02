// The server's side of "Ask your coach" (/coach/ask): a player's saved games for the coach to count, and what Stockfish found in them.
// The answers are worked out in the browser (src/ask-coach-core.js, src/coach-check.js).
import { FIRST_PLIES, KINDS } from './ask-coach-core.js';
import { rivalOf } from './bot-name.js';
import { roomTextProblem } from './text-check.js';
import { usualStart } from './brilliant-count.js';

const MOST = 3000; // games that are sent, the latest ones
const NORMAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w ';
const OLD_BOTS = { beginner: 900, casual: 1320, intermediate: 1600, club: 1900, master: 2300, grandmaster: 2700, max: 3200 };
const TABLE = 'CREATE TABLE IF NOT EXISTS coach_checks (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, data TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))';
let ready = false;
async function ensure(env) { if (!ready) { await env.DB.prepare(TABLE).run(); ready = true; } }

const FIELDS = ['opponent', 'bot', 'coachName', 'ladder', 'story', 'legend', 'past', 'find', 'bf', 'fix', 'takebacks', 'hints', 'coach', 'evalShown', 'odds', 'resumedAt', 'ended'];
const field = f => f === 'find' ? `json_type(j, '$.find') = 'object' AS x_find` : `json_extract(j, '$.${f}') AS x_${f}`;
// Whether Stockfish should look at a game: normal chess from the normal position, played by the player alone with their eyes open.
const usable = g => g.variant === 'standard' && g.start_fen.startsWith(NORMAL) && g.ply_count >= 10 && !g.x_fix && !g.x_bf;

// The labels of a player's moves in a reviewed game, only those that are there. all: every label is known (older reviews kept two). Without Pro the numbers of
// brilliant and speculative moves stay out, as on Stats.
function labels(g, pro) {
  if (g.brilliant === null) return undefined;
  let c = null; try { c = JSON.parse(g.counts); } catch (e) {}
  const lab = { great: g.great, ...c, brilliant: g.brilliant };
  if (!pro) { delete lab.brilliant; delete lab.speculative; }
  return { ...Object.fromEntries(Object.entries(lab).filter(([, n]) => n > 0)), ...(c ? { all: 1 } : {}) };
}
// All the moves of the latest games of normal chess, to count castling, captures and so on (src/coach-moves.js).
const MOVES_OF = 1000;
export async function coachMoves(env, user) {
  const { results } = await env.DB.prepare(`SELECT id, moves, player_color AS color, CAST(json_extract(j, '$.resumedAt') AS INTEGER) AS start FROM (
      SELECT id, created_at, moves, player_color, start_fen, CASE WHEN json_valid(extra) THEN extra ELSE '{}' END AS j FROM games WHERE user_id = ?1 AND variant = 'standard' AND ply_count > 0 ORDER BY created_at DESC, id DESC LIMIT ${MOVES_OF})
    WHERE substr(start_fen, 1, ${NORMAL.length}) = '${NORMAL}' AND json_extract(j, '$.fix') IS NULL ORDER BY created_at DESC, id DESC`).bind(user.id).all();
  return results.map(({ start, ...g }) => ({ ...g, from: start > 0 ? start : 0 }));
}
export async function coachGames(env, user, pro) {
  await ensure(env);
  const { results } = await env.DB.prepare(`SELECT g.*, c.data AS checked, rc.brilliant, rc.great, rc.counts, ${FIELDS.map(field).join(', ')} FROM (
      SELECT id, created_at, variant, start_fen, substr(moves, 1, ${FIRST_PLIES * 6}) AS moves, player_color, preset, result, termination, time_control, ply_count, CASE WHEN json_valid(extra) THEN extra ELSE '{}' END AS j
      FROM games WHERE user_id = ?1 ORDER BY created_at DESC, id DESC LIMIT ${MOST + 1}) g
    LEFT JOIN coach_checks c ON c.user_id = ?1 AND c.game_id = g.id LEFT JOIN review_counts rc ON rc.user_id = ?1 AND rc.game_id = g.id ORDER BY g.created_at DESC, g.id DESC`).bind(user.id).all();
  return { more: results.length > MOST, ...(pro ? {} : { locked: true }), games: results.slice(0, MOST).map(g => {
    const ex = Object.fromEntries(FIELDS.map(f => [f, g['x_' + f] === null ? undefined : g['x_' + f]])), can = usable(g);
    const level = OLD_BOTS[g.preset] || (/^e\d+$/.test(g.preset || '') ? +g.preset.slice(1) : null);
    let check; try { check = can && g.checked ? JSON.parse(g.checked) : undefined; } catch (e) {}
    return { id: g.id, t: Number.isInteger(ex.ended) && ex.ended > 0 && ex.ended < g.created_at ? ex.ended : g.created_at, variant: g.variant, color: g.player_color, result: g.result, end: g.termination, tc: g.time_control,
      plies: g.ply_count, lab: labels(g, pro), friend: !!ex.opponent, against: ex.opponent || (g.preset ? rivalOf(g.preset, ex) : null), level, uneven: (ex.odds || 'none') !== 'none' || !usualStart(g.variant, g.start_fen, g.player_color) || undefined, helped: !!(ex.takebacks || ex.hints || ex.coach || ex.evalShown || ex.fix), can, check,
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
  const { results } = await env.DB.prepare("SELECT id, white, black, year, result, moves FROM db_games WHERE source = 'famous' AND white NOT IN ('', '?') AND black NOT IN ('', '?') AND moves >= ?1 AND moves < ?2").bind(begin + ' ', begin + '!').all(); // by the index, like openingGames
  let best = null, most = 0;
  for (const g of results) { const m = g.moves.split(' '); let n = 0; while (n < want.length && m[n] === want[n]) n++; if (n > most) { most = n; best = g; } }
  return best && { id: best.id, white: best.white, black: best.black, year: best.year, plies: most };
}

// ------------------------------------------------------------ looking something up in the games database (src/coach-search.js)
const SHOWN = 6, SOURCES = "source IN ('famous', 'broadcast') AND white NOT IN ('', '?') AND black NOT IN ('', '?')";
const LINE = /^[a-hKQRBNOx1-8=+#-]+( [a-hKQRBNOx1-8=+#-]+){0,29}$/;
const plain = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const said = n => String(n || '').replace(/^([^,]+),\s*(.+)$/, '$2 $1').trim(); // "Carlsen, Magnus" is "Magnus Carlsen"
const NICK = { bobby: 'robert' };
const parts = n => { const p = plain(said(n)).split(' '), last = p.pop(); return { last, first: p.length ? (NICK[p[0]] || p[0])[0] : '' }; };
const row = g => ({ id: g.id, white: said(g.white), black: said(g.black), year: g.year, result: g.result });
const best = list => [...list].sort((a, b) => (b.source === 'famous') - (a.source === 'famous') || ((b.white_elo || 0) + (b.black_elo || 0)) - ((a.white_elo || 0) + (a.black_elo || 0))).slice(0, SHOWN).map(row);
// Games that begin with these moves: { n, white, draw, black, games }.
export async function openingGames(env, line) {
  if (!LINE.test(line)) return null;
  // Written so that the index on `moves` finds them: only the games that begin like this are read, not the whole table. "!" comes right after a space.
  const { results } = await env.DB.prepare(`SELECT id, source, white, black, white_elo, black_elo, year, result FROM db_games WHERE (moves = ?1 OR (moves >= ?2 AND moves < ?3)) AND ${SOURCES}`).bind(line, line + ' ', line + '!').all();
  const n = r => results.filter(g => g.result === r).length;
  return { n: results.length, white: n('1-0'), draw: n('1/2-1/2'), black: n('0-1'), games: best(results) };
}
// One player's games, or the names to choose from: { names: [{ name, n }] } or { name, n, win, draw, loss, games }.
// list: every public game, which is kept in the cache (publicGameList in src/worker.js): nothing is read from the database for this.
export function playerGames(list, asked) {
  const words = plain(asked).split(' ').filter(Boolean).slice(0, 5);
  if (!words.length || words.join('').length < 2) return null;
  const named = n => n && n !== '?', results = list.filter(g => named(g.white) && named(g.black));
  // Everybody by last name and first letter. Many famous games have only the last name: they go to the one player of that name there.
  const players = new Map(), alone = [], full = new Map();
  const add = (k, g, side) => { const p = players.get(k) || { names: new Map(), list: [] }, name = said(g[side]); p.names.set(name, (p.names.get(name) || 0) + 1); p.list.push({ ...g, side }); players.set(k, p); };
  for (const g of results) for (const side of ['white', 'black']) {
    const { last, first } = parts(g[side]);
    if (!first) { alone.push([last, g, side]); continue; }
    const k = last + ' ' + first, at = g.source + ' ' + last;
    if (!full.has(at)) full.set(at, new Set()); full.get(at).add(k);
    add(k, g, side);
  }
  for (const [last, g, side] of alone) { const same = [...(full.get(g.source + ' ' + last) || [])]; add(same.length === 1 ? same[0] : last, g, side); }
  for (const [k, p] of players) {
    const names = [...p.names].map(([name]) => plain(name).split(' '));
    if (!names.some(have => words.every(w => have.some(h => h.startsWith(w))))) { players.delete(k); continue; }
    p.exact = names.some(have => have.join(' ') === words.join(' '));
    p.name = [...p.names].sort((a, b) => b[0].includes(' ') - a[0].includes(' ') || b[1] - a[1])[0][0];
  }
  const found = [...players.values()].sort((a, b) => b.list.length - a.list.length), one = found.length === 1 ? found[0] : words.length > 1 && found.find(p => p.exact);
  if (!one) return { names: found.slice(0, 8).map(p => ({ name: p.name, n: p.list.length })) };
  const won = g => g.result === (g.side === 'white' ? '1-0' : '0-1'), drawn = g => g.result === '1/2-1/2';
  const win = one.list.filter(won).length, draw = one.list.filter(drawn).length;
  return { name: one.name, n: one.list.length, win, draw, loss: one.list.length - win - draw, games: best(one.list) };
}
// A friend game of this player that is going on: nothing is looked up during it. Without a clock it counts for three days after the last move.
export async function gameGoing(env, user, t = Date.now()) {
  const g = await env.DB.prepare(`SELECT id FROM online_games WHERE status = 'active' AND (white_id = ?1 OR black_id = ?1) AND CASE WHEN base_ms > 0 AND turn_since IS NOT NULL
    THEN ?2 - turn_since < CASE WHEN length(moves) = 0 OR (length(moves) - length(replace(moves, ' ', ''))) % 2 = 1 THEN white_ms ELSE black_ms END ELSE ?2 - updated_at < 259200000 END LIMIT 1`).bind(user.id, t).first();
  return g ? '/play/' + g.id : null;
}

// ------------------------------------------------------------ when a game was played, and how often a move is (src/coach-facts.js)
const told = g => ({ ...row(g), date: /^\d{4}(\.\d\d){0,2}$/.test(g.date || '') ? g.date : g.year ? String(g.year) : null, event: g.event || '', site: g.site || '', moves: g.moves });
const spoken = name => plain(said(name)).split(' ');
const isIt = (name, words) => { const have = spoken(name); return words.every(w => have.some(h => h === w || (w.length > 3 && h.startsWith(w)) || (Object.hasOwn(NICK, w) && h === NICK[w]))); };
const words = q => plain(q).split(' ').filter(Boolean).slice(0, 5);
// Games between two players: { n, games } with their dates, the oldest first. year: only that year. people: whether the database has them at all.
// list: who played whom in every public game, which is kept in the cache (publicGameList in src/worker.js), so only the games that fit are read.
export async function pairGames(env, list, a, b, year) {
  const A = words(a), B = words(b);
  if (!A.length || !B.length || A.join('').length < 2 || B.join('').length < 2) return null;
  const ids = list.filter(g => g.white && g.black && (!year || g.year === year) && ((isIt(g.white, A) && isIt(g.black, B)) || (isIt(g.white, B) && isIt(g.black, A)))).map(g => g.id).slice(0, 90);
  if (!ids.length) return { n: 0, games: [], people: isPlayer(list, a) && isPlayer(list, b) };
  const { results: fit } = await env.DB.prepare(`SELECT id, source, white, black, year, result, date, event, site, moves FROM db_games WHERE id IN (${ids.map(() => '?').join(', ')})`).bind(...ids).all();
  // The same game can be there from two collections.
  const by = new Map(); for (const g of fit) { const k = g.moves.split(' ').slice(0, 30).join(' '), had = by.get(k); if (!had || (g.date || '').length > (had.date || '').length || ((g.date || '').length === (had.date || '').length && (g.event || '').length > (had.event || '').length)) by.set(k, g); }
  const out = [...by.values()].sort((x, y) => (x.date || String(x.year || 9999)).localeCompare(y.date || String(y.year || 9999)) || x.id - y.id);
  return { n: out.length, games: out.slice(0, 40).map(told) };
}
// Whether somebody in the database has exactly this name, or this last one: any word in a question could be a name.
export const isPlayer = (list, name) => { const w = words(name); return !!w.length && w.join('').length > 2 && list.some(g => [g.white, g.black].some(p => p && isIt(p, w) && spoken(p).some(h => h === w[w.length - 1] || (Object.hasOwn(NICK, w[w.length - 1]) && h === NICK[w[w.length - 1]])))); };
// The games that go exactly like these moves: a whole game that was pasted in, or its beginning.
export async function gamesWith(env, line) {
  if (!/^[a-hKQRBNOx1-8=+#-]+( [a-hKQRBNOx1-8=+#-]+){5,399}$/.test(line)) return null;
  const first = line.split(' ', 2).join(' '); // nobody can be in check after these, so they are written alike everywhere: the index finds them
  const { results } = await env.DB.prepare(`SELECT id, source, white, black, year, result, date, event, site, moves FROM db_games WHERE moves >= ?3 AND moves < ?4 AND ${SOURCES} AND substr(replace(replace(moves, '+', ''), '#', '') || ' ', 1, ?1) = ?2 ORDER BY year, id LIMIT 200`).bind(line.replace(/[+#]/g, '').length + 1, line.replace(/[+#]/g, '') + ' ', first + ' ', first + '!').all();
  return { n: results.length, games: results.slice(0, SHOWN).map(told) };
}
// In how many games of the database a move was played at any time, by either side: { all, n }.
export async function moveCount(env, san) {
  if (!/^([KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h](x[a-h])?[1-8](=[QRBN])?|O-O(-O)?)$/.test(san)) return null;
  const r = await env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(instr(replace(replace(' ' || moves || ' ', '+', ''), '#', ''), ?1) > 0), 0) AS n FROM db_games WHERE ${SOURCES}`).bind(` ${san} `).first();
  return { all: r.total, n: r.n };
}

// ------------------------------------------------------------ questions about chess that had no answer, for /admin
// Kept without the name of the player, each wording once, so that the library can grow by what people really ask.
const NO_ANSWER = 'CREATE TABLE IF NOT EXISTS coach_unanswered (q TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)', KEPT = 1000;
const tidy = q => String(q || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/ +/g, ' ').trim();
export async function keepQuestion(env, q) {
  const text = tidy(q).toLowerCase();
  // Nothing that could be an address, a phone number or a mail address, also not with spaces or in words.
  if (text.length < 4 || text.length > 120 || /@|https?:|www\.|\d{5}/.test(text) || roomTextProblem(text)) return false;
  await env.DB.prepare(NO_ANSWER).run();
  await env.DB.prepare('INSERT INTO coach_unanswered (q, n, t) VALUES (?1, 1, ?2) ON CONFLICT (q) DO UPDATE SET n = n + 1, t = ?2').bind(text, Date.now()).run();
  if (Math.random() < 0.05) await env.DB.prepare(`DELETE FROM coach_unanswered WHERE q NOT IN (SELECT q FROM coach_unanswered ORDER BY n DESC, t DESC LIMIT ${KEPT})`).run();
  return true;
}
export async function unanswered(env) { await env.DB.prepare(NO_ANSWER).run(); return (await env.DB.prepare('SELECT q, n, t FROM coach_unanswered ORDER BY n DESC, t DESC LIMIT 200').all()).results; }
export async function forgetQuestion(env, q) { await env.DB.prepare(NO_ANSWER).run(); await env.DB.prepare('DELETE FROM coach_unanswered WHERE q = ?').bind(String(q || '')).run(); }
