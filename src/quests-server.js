// The server's side of the daily quests (/quests). Quests are checked from what is saved anyway, the player's games and
// daily puzzles, so no page has to report anything. A saved game is looked at once, the next time the quests are asked for.
import { Chess, castlingSide, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { ALL_DONE, STICKERS, dayOf, nextStickers, questsFor } from './quests-core.js';

const DAY = 86400000;
const LOOK_BACK = 6;  // days: a game finished on Monday still opens Monday's chest on Sunday
const GAMES_AT_ONCE = 12; // the free plan allows about 10 ms of work per request; more games than this are looked at next time
const MIDDLE = new Set([27, 28, 35, 36]); // d4, e4, d5, e5

let ready = false;
export async function ensureQuests(env) {
  if (ready) return;
  // done: one bit for each quest; seen: the last game looked at; sticker: what was in the chest, once it is open.
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS quest_days (user_id INTEGER NOT NULL, day INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, sticker INTEGER, t INTEGER NOT NULL, PRIMARY KEY (user_id, day))').run();
  ready = true;
}

// ------------------------------------------------------------ what happened in a game
// Everything the quests ask about one game, as a set of quest ids. Only games with normal rules are played through.
export function questsIn(g) {
  const did = new Set(), me = g.player_color, won = g.result === 'win';
  if (g.legend) did.add('legend');
  if (g.story != null) did.add('story');
  if (g.ladder != null) did.add('ladder');
  if (g.find) did.add('find-elo');
  if (g.variant === 'chess960') did.add('chess960'); else if (g.variant !== 'standard') did.add('variant');
  if (g.variant !== 'standard' && g.variant !== 'chess960') return did;
  if (!/^[nbrqk]{8}\/p{8}\/8\/8\/8\/8\/P{8}\/[NBRQK]{8} w /.test(g.start_fen)) return did; // from a position that was set up a win proves nothing
  const start = parseFen(g.start_fen).chain(s => Chess.fromSetup(s));
  if (start.isErr) return did;
  const pos = start.value, moves = String(g.moves || '').split(' ').filter(Boolean);
  let checks = 0, mine = 0, castled = false, checkers = [];
  for (const u of moves) {
    const raw = parseUci(u), m = raw && normalizeMove(pos, raw);
    if (!m || !pos.isLegal(m)) return did; // a broken game: keep what was found so far
    const turn = pos.turn, piece = pos.board.get(m.from), side = castlingSide(pos, m), taken = side ? null : pos.board.get(m.to);
    pos.play(m);
    checkers = [...pos.ctx().checkers];
    if (turn !== me) continue;
    mine++;
    if (side) castled = true;
    if (side === 'a') did.add('castle-long');
    if (m.promotion) did.add('promote');
    if (checkers.length && ++checks === 3) did.add('three-checks');
    if (piece.role === 'knight' && checkers.includes(m.to)) did.add('knight-check');
    if (piece.role === 'pawn' && !m.promotion && checkers.includes(m.to)) did.add('pawn-check');
    if (piece.role === 'king' && taken) did.add('king-takes');
    if (piece.role === 'king' && !side && MIDDLE.has(m.to)) did.add('king-middle');
    if (taken && taken.role === 'queen') did.add('take-queen');
    if (piece.role === 'rook' && m.to >> 3 === (me === 'white' ? 6 : 1)) did.add('rook-seventh');
  }
  if (!won) return did;
  const left = role => pos.board.pieces(me, role).size();
  if (pos.turn !== me && pos.isCheckmate()) for (const s of checkers) did.add('mate-' + pos.board.getRole(s)); // only queens and rooks are quests
  if (castled) did.add('win-castled');
  if (mine && mine <= 30) did.add('win-short');
  if (left('knight')) did.add('win-knight');
  if (me === 'black') did.add('win-black');
  if (left('rook') >= 2) did.add('win-rooks');
  if (left('queen')) did.add('win-queen');
  return did;
}

// ------------------------------------------------------------ the days of a player
const daysOf = async (env, userId) => (await env.DB.prepare('SELECT day, done, seen, sticker FROM quest_days WHERE user_id = ? ORDER BY day').bind(userId).all()).results;
async function lookAtNewGames(env, userId, tz) {
  const t = Date.now(), today = dayOf(t, tz), rows = await daysOf(env, userId);
  // The first time, only today counts: chests for days before you knew about quests would be confusing.
  const from = rows.length ? Math.min(today, Math.max(rows[0].day, today - LOOK_BACK)) : today;
  const seen = rows.reduce((n, r) => Math.max(n, r.seen), 0), before = new Map(rows.map(r => [r.day, r.done]));
  const field = k => `CASE WHEN json_valid(extra) THEN json_extract(extra, '$.${k}') END`;
  const key = d => new Date(d * DAY).toISOString().slice(0, 10);
  const [games, puzzles] = await Promise.all([
    env.DB.prepare(`SELECT id, variant, start_fen, moves, player_color, result, created_at, ${field('legend')} AS legend, ${field('story')} AS story, ${field('ladder')} AS ladder, ${field('find')} AS find, ${field('visitor')} AS visitor, ${field('fix')} AS fix, ${field('past')} AS past
      FROM games WHERE user_id = ? AND created_at >= ? AND id > ? ORDER BY id LIMIT ?`).bind(userId, from * DAY + tz * 60000, seen, GAMES_AT_ONCE).all(),
    env.DB.prepare('SELECT day FROM daily_puzzle WHERE user_id = ? AND day >= ? AND day <= ?').bind(userId, key(from), key(today)).all()
      .catch(e => { if (/no such table/i.test(e && e.message)) return { results: [] }; throw e; }),
  ]);
  const found = new Map(), last = new Map();
  const add = (day, did) => questsFor(day).forEach((q, i) => { if (did.has(q.id)) found.set(day, (found.get(day) || 0) | 1 << i); });
  for (const g of games.results) { const day = Math.min(today, dayOf(g.created_at, tz)); last.set(day, g.id); if (!g.visitor && !g.fix && !g.past) add(day, questsIn(g)); }
  for (const p of puzzles.results) add(Date.parse(p.day) / DAY, new Set(['daily']));

  const save = [], fresh = [];
  for (let day = from; day <= today; day++) {
    const had = before.get(day) || 0, now = had | (found.get(day) || 0);
    if (day === today) questsFor(day).forEach((q, i) => { if ((now & ~had) >> i & 1) fresh.push(q.id); });
    if (now === had && !last.has(day) && !(day === today && !before.has(day))) continue;
    save.push(env.DB.prepare(`INSERT INTO quest_days (user_id, day, done, seen, t) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id, day) DO UPDATE SET done = done | excluded.done, seen = MAX(seen, excluded.seen), t = excluded.t`).bind(userId, day, now, last.get(day) || 0, t));
  }
  if (save.length) await env.DB.batch(save);
  return { today, rows: save.length ? await daysOf(env, userId) : rows, fresh };
}
const copiesIn = rows => { const n = STICKERS.map(() => 0); for (const r of rows) if (r.sticker != null && n[r.sticker] != null) n[r.sticker]++; return n; };
function view({ today, rows, fresh }) {
  const now = rows.find(r => r.day === today);
  return { today, done: now ? now.done : 0, sticker: now ? now.sticker : null, chests: rows.filter(r => r.done === ALL_DONE && r.sticker == null).map(r => r.day), stickers: copiesIn(rows), fresh };
}
const zone = v => { const tz = parseInt(v, 10); return tz >= -840 && tz <= 840 ? tz : 0; };
// GET: { today, done, sticker, chests, stickers, fresh }. sticker: what was in today's chest, null while it is shut; chests: the days whose chest is waiting; fresh: today's quests that
// were done in the games looked at just now.
export async function questsData(env, userId, tz) {
  await ensureQuests(env);
  return view(await lookAtNewGames(env, userId, zone(tz)));
}
// Opens the chest of a day. Null when there is none to open.
export async function openChest(env, userId, day) {
  await ensureQuests(env);
  // Two windows can be open: a chest only opens if no other one was opened since the stickers were counted.
  for (let i = 0; i < 4; i++) {
    const rows = await daysOf(env, userId), row = rows.find(r => r.day === day);
    if (!row || row.done !== ALL_DONE || row.sticker != null) return null;
    const copies = copiesIn(rows), from = nextStickers(copies), sticker = from[crypto.getRandomValues(new Uint32Array(1))[0] % from.length];
    const r = await env.DB.prepare('UPDATE quest_days SET sticker = ?1, t = ?2 WHERE user_id = ?3 AND day = ?4 AND sticker IS NULL AND (SELECT COUNT(*) FROM quest_days WHERE user_id = ?3 AND sticker IS NOT NULL) = ?5')
      .bind(sticker, Date.now(), userId, day, rows.filter(x => x.sticker != null).length).run();
    if (r.meta.changes) return { sticker, copies: copies[sticker] + 1 };
  }
  return null;
}
