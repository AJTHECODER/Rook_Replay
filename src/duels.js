// The server side of puzzle duels: a player makes a link, and everyone who opens it solves the same five puzzles, each at a
// time that suits them. The helpers come from src/worker.js.
// The clock is kept here, never on the page: a puzzle is only sent once its clock is running, every move is checked here, the
// answer isn't sent before the puzzle is over, and there is one go per player. Between puzzles the clock stands still.
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { makeUci, parseUci } from 'chessops/util';
import { DAYS, LEVELS, LIMIT, PENALTY, PUZZLES, places } from './duel-core.js';

const DAY = 86400000, A_DAY = 30, PLAYERS_MAX = 30;
export const DUEL_ID = '[A-Za-z0-9_-]{12}';
// The puzzle files (by rating) a level takes its puzzles from: three from the first, two from the second.
const BANDS = { easy: [600, 900], medium: [1200, 1500], hard: [1800, 2200] };

let ready = false;
export async function ensureDuels(env) {
  if (ready) return;
  await env.DB.batch([
    // puzzles: [[fen, moves], ...] in the Lichess format, the other side's move first.
    env.DB.prepare('CREATE TABLE IF NOT EXISTS puzzle_duels (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, level TEXT NOT NULL, puzzles TEXT NOT NULL, created_at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_duels_user ON puzzle_duels(user_id, created_at)'),
    // user_id: negative for someone without an account (-online_guests.id), who is "Guest <guest_no>". results: [[solved, seconds, wrong moves], ...].
    // opened_at: when the puzzle being solved was sent, or null between puzzles. step: how many right moves were made in it.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS puzzle_duel_players (duel_id TEXT NOT NULL, user_id INTEGER NOT NULL, guest_no INTEGER, results TEXT NOT NULL DEFAULT '[]', step INTEGER NOT NULL DEFAULT 0,
      misses INTEGER NOT NULL DEFAULT 0, opened_at INTEGER, joined_at INTEGER NOT NULL, done_at INTEGER, ver INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (duel_id, user_id))`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_puzzle_duel_players_user ON puzzle_duel_players(user_id)'),
  ]);
  ready = true;
}
export async function duelCleanup(env) {
  await ensureDuels(env);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM puzzle_duels WHERE created_at < ?').bind(Date.now() - DAYS * DAY),
    env.DB.prepare('DELETE FROM puzzle_duel_players WHERE duel_id NOT IN (SELECT id FROM puzzle_duels)'),
  ]);
}
// Someone who played without an account and then signs up or logs in keeps their duels. If the account played the same duel, that go counts.
export async function adoptDuels(env, guestId, userId) {
  await ensureDuels(env);
  await env.DB.batch([
    env.DB.prepare('UPDATE OR IGNORE puzzle_duel_players SET user_id = ?2, guest_no = NULL, ver = ver + 1 WHERE user_id = ?1').bind(guestId, userId),
    env.DB.prepare('DELETE FROM puzzle_duel_players WHERE user_id = ?').bind(guestId),
  ]);
}

// ---------------------------------------------------------------- the puzzles
const queenOnly = moves => moves.every((m, i) => i % 2 === 0 || m.length === 4 || m[4] === 'q'); // the board always makes a queen
async function choose(env, request, level) {
  const picked = [];
  for (const [i, band] of BANDS[level].entries()) {
    const r = await env.ASSETS.fetch(new Request(new URL(`/data/puzzles/r${String(band).padStart(4, '0')}.json`, request.url)));
    if (!r.ok) throw new Error('puzzle file ' + band);
    const list = await r.json(), want = i ? PUZZLES : 3, used = new Set();
    for (let tries = 0; picked.length < want && tries < 500; tries++) {
      const n = Math.floor(Math.random() * list.length), [, fen, line, rating] = list[n], moves = line.split(' ');
      if (used.has(n) || moves.length < 2 || moves.length > 6 || moves.length % 2 || !queenOnly(moves)) continue;
      used.add(n); picked.push([fen, line, rating]);
    }
  }
  if (picked.length !== PUZZLES) throw new Error('not enough puzzles');
  return picked.sort((a, b) => a[2] - b[2]).map(p => p.slice(0, 2));
}
function positionAt([fen, line], n) { // after the first n moves
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  for (const u of line.split(' ').slice(0, n)) pos.play(parseUci(u));
  return pos;
}
// Is this the right move? null: it can't be played. As everywhere on the site, any checkmate is right.
function judge(puzzle, step, uci) {
  const m = parseUci(String(uci || '')), pos = positionAt(puzzle, 2 * step + 1);
  if (!m || !pos.isLegal(m)) return null;
  const same = u => makeUci(normalizeMove(pos, u)), after = pos.clone();
  after.play(m);
  return { right: after.isCheckmate() || same(m) === same(parseUci(puzzle[1].split(' ')[2 * step + 1])), mate: after.isCheckmate() };
}

export function duels({ json, err, readJson, newToken, htmlEsc, fillTemplate, page, blockedApart, ensureSocialTables, friendGuest, newFriendGuest }) {
  const find = async (env, id) => {
    await ensureDuels(env);
    const d = await env.DB.prepare('SELECT d.*, u.username AS maker FROM puzzle_duels d JOIN users u ON u.id = d.user_id AND u.disabled = 0 WHERE d.id = ? AND d.created_at > ?').bind(id, Date.now() - DAYS * DAY).first();
    return d && { ...d, puzzles: JSON.parse(d.puzzles) };
  };
  const used = (row, t = Date.now()) => (t - row.opened_at) / 1000 + row.misses * PENALTY;
  const over = (row, solved, secs) => ({ ...row, results: [...row.results, [solved ? 1 : 0, solved ? Math.max(1, Math.round(secs)) : LIMIT, row.misses]], step: 0, misses: 0, opened_at: null, done_at: row.results.length + 1 >= PUZZLES ? Date.now() : null });
  // Saves the player's row if nothing else changed it since it was read. Nothing about a move is told before this has worked, so
  // sending many moves at the same moment doesn't get round the time that wrong ones cost.
  async function save(env, row) {
    const r = await env.DB.prepare('UPDATE puzzle_duel_players SET results = ?, step = ?, misses = ?, opened_at = ?, done_at = ?, ver = ver + 1 WHERE duel_id = ? AND user_id = ? AND ver = ?')
      .bind(JSON.stringify(row.results), row.step, row.misses, row.opened_at, row.done_at, row.duel_id, row.user_id, row.ver).run();
    return r.meta.changes === 1 ? { ...row, ver: row.ver + 1 } : null;
  }
  // The player's own row. A puzzle whose time ran out, also while the page was closed, is over.
  async function mineIn(env, d, who) {
    if (!who) return null;
    for (let i = 0; i < 3; i++) {
      const r = await env.DB.prepare('SELECT * FROM puzzle_duel_players WHERE duel_id = ? AND user_id = ?').bind(d.id, who.id).first();
      if (!r) return null;
      const row = { ...r, results: JSON.parse(r.results) };
      if (!row.opened_at || used(row) < LIMIT) return row;
      const saved = await save(env, over(row, false));
      if (saved) return { ...saved, answer: answer(d, row) };
    }
    return null;
  }
  // The rest of the right moves of the puzzle being solved.
  const answer = (d, row) => d.puzzles[row.results.length][1].split(' ').slice(2 * row.step + 1);

  async function view(env, d, who, row) {
    const v = { id: d.id, level: d.level, maker: d.maker, own: !!who && who.id === d.user_id, member: !!who && who.id > 0, you: null };
    if (row) {
      v.you = { ver: row.ver, results: row.results, done: !!row.done_at };
      if (row.answer) v.answer = row.answer;
      if (row.opened_at) {
        const p = d.puzzles[row.results.length], pos = positionAt(p, 2 * row.step);
        v.puzzle = { fen: makeFen(pos.toSetup()), last: p[1].split(' ')[2 * row.step], used: used(row) };
        return v;
      }
    }
    // Others' times are only shown to someone who has finished.
    await ensureSocialTables(env);
    const { results } = await env.DB.prepare(`SELECT p.user_id, p.guest_no, p.results, p.done_at, u.username FROM puzzle_duel_players p LEFT JOIN users u ON u.id = p.user_id WHERE p.duel_id = ?1 AND (p.user_id < 0 OR u.disabled = 0)
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ?2 AND b.blocked_id = p.user_id) OR (b.user_id = p.user_id AND b.blocked_id = ?2)) ORDER BY p.joined_at`).bind(d.id, who ? who.id : 0).all();
    const seen = !!row && !!row.done_at, all = results.map(p => {
      const list = JSON.parse(p.results);
      return { name: p.username || 'Guest ' + p.guest_no, you: !!who && p.user_id === who.id, done: !!p.done_at, ...(seen && p.done_at ? { results: list, total: list.reduce((n, r) => n + r[1], 0) } : {}) };
    });
    v.players = seen ? [...places(all.filter(p => p.done)), ...all.filter(p => !p.done)] : all;
    return v;
  }

  async function mine(env, user) {
    await ensureDuels(env); await ensureSocialTables(env);
    const { results } = await env.DB.prepare(`SELECT d.id, d.level, d.created_at AS t, d.user_id = ?1 AS own, u.username AS maker, (SELECT COUNT(*) FROM puzzle_duel_players p WHERE p.duel_id = d.id AND p.done_at IS NOT NULL AND p.user_id != ?1) AS others,
      EXISTS (SELECT 1 FROM puzzle_duel_players p WHERE p.duel_id = d.id AND p.user_id = ?1 AND p.done_at IS NOT NULL) AS played
      FROM puzzle_duels d JOIN users u ON u.id = d.user_id AND u.disabled = 0 WHERE d.created_at > ?2 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ?1 AND b.blocked_id = d.user_id) OR (b.user_id = d.user_id AND b.blocked_id = ?1)) AND (d.user_id = ?1 OR d.id IN (SELECT duel_id FROM puzzle_duel_players WHERE user_id = ?1)) ORDER BY d.created_at DESC LIMIT 20`).bind(user.id, Date.now() - DAYS * DAY).all();
    return json({ duels: results.map(d => ({ ...d, own: !!d.own, played: !!d.played })) });
  }
  async function make(request, env, user) {
    await ensureDuels(env);
    const { level } = await readJson(request), t = Date.now();
    if (!Object.hasOwn(LEVELS, level)) return err('Please choose a level.');
    const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM puzzle_duels WHERE user_id = ? AND created_at > ?').bind(user.id, t - DAY).first();
    if (n >= A_DAY) return err(`You can make ${A_DAY} duels a day. Please come back tomorrow.`, 429);
    const id = newToken();
    const made = await env.DB.prepare(`INSERT INTO puzzle_duels (id, user_id, level, puzzles, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM puzzle_duels WHERE user_id = ?2 AND created_at > ?6) < ${A_DAY}`)
      .bind(id, user.id, level, JSON.stringify(await choose(env, request, level)), t, t - DAY).run();
    if (!made.meta.changes) return err(`You can make ${A_DAY} duels a day. Please come back tomorrow.`, 429);
    return json({ id });
  }

  // Joins if needed, and starts the clock of the next puzzle. After a reload it gives the puzzle that is already open.
  async function start(env, d, who, going) { // going: the page has puzzles of this duel already, so somebody unknown has been logged out

    let cookie = null, row = await mineIn(env, d, who);
    if (!row) {
      if (going) return loggedOut();
      if (who && who.id > 0) { const apart = await blockedApart(env, who, [d.user_id], 'You can’t join this duel.'); if (apart) return apart; }
      const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM puzzle_duel_players WHERE duel_id = ?').bind(d.id).first();
      if (n >= PLAYERS_MAX) return err('This duel is full.', 409);
      if (!who) ({ guest: who, cookie } = await newFriendGuest(env));
      await env.DB.prepare(`INSERT OR IGNORE INTO puzzle_duel_players (duel_id, user_id, guest_no, joined_at) SELECT ?1, ?2, CASE WHEN ?2 < 0 THEN (SELECT COALESCE(MAX(guest_no), 0) + 1 FROM puzzle_duel_players WHERE duel_id = ?1) END, ?3 WHERE (SELECT COUNT(*) FROM puzzle_duel_players WHERE duel_id = ?1) < ${PLAYERS_MAX}`).bind(d.id, who.id, Date.now()).run();
      row = await mineIn(env, d, who);
      if (!row) return err('This duel is full.', 409);
    }
    if (!row.done_at && !row.opened_at && !row.answer) row = await save(env, { ...row, opened_at: Date.now() }) || await mineIn(env, d, who);
    const res = json(await view(env, d, who, row));
    if (cookie) res.headers.append('set-cookie', cookie);
    return res;
  }
  // A move, or giving up (no move). The page says which state of the puzzle it is about, so a move that arrives twice counts once.
  const loggedOut = () => json({ error: 'You are logged out. Your puzzles so far are kept.', out: true }, 409);
  async function answerWith(request, env, d, who, giveUp) {
    const b = await readJson(request), row = await mineIn(env, d, who);
    if (!row) return loggedOut();
    const again = async r => json({ stale: true, view: await view(env, d, who, r) });
    if (!row.opened_at || b.ver !== row.ver) return again(row);
    const puzzle = d.puzzles[row.results.length];
    let next, told;
    if (giveUp) { next = over(row, false); told = { answer: answer(d, row) }; } else {
      const j = judge(puzzle, row.step, b.uci), secs = used(row);
      if (!j) return err('That move can’t be played.');
      if (!j.right) {
        const missed = { ...row, misses: row.misses + 1 };
        next = used(missed) >= LIMIT ? over(missed, false) : missed;
        told = { right: false, ...(next === missed ? {} : { answer: answer(d, row) }) };
      } else {
        const moves = puzzle[1].split(' '), end = j.mate || 2 * row.step + 2 >= moves.length;
        next = end ? over(row, true, secs) : { ...row, step: row.step + 1 };
        told = { right: true, end, ...(end ? {} : { reply: moves[2 * row.step + 2] }) };
      }
    }
    const saved = await save(env, next);
    return saved ? json({ ...told, view: await view(env, d, who, saved) }) : again(await mineIn(env, d, who));
  }
  async function action(request, env, user, id, what) {
    const d = await find(env, id);
    if (!d) return err('This duel isn’t here any more.', 404);
    if (user && await blockedApart(env, user, [d.user_id], '') && !(what === 'start' && !await mineIn(env, d, user))) return err('This duel isn’t here any more.', 404); // one of them blocked the other
    const who = user || await friendGuest(request, env);
    if (what === 'start') return start(env, d, who, (await readJson(request)).going === true);
    if (what) return answerWith(request, env, d, who, what === 'giveup');
    return json(await view(env, d, who, await mineIn(env, d, who)));
  }

  // The page: /duel to make one, /duel/<id> to play one. It works without an account.
  async function show(request, env, user, id, origin) {
    const tpl = await (await page(env, request, '/duel')).text();
    const send = (head, data, title, status = 200) => new Response(fillTemplate(tpl, '<meta name="robots" content="noindex">\n' + head, `<script type="application/json" id="du-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`, title), { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-public-page': '1' } });
    if (!id) return send('', { home: true, member: !!user }, 'Puzzle duel · CheckBlitz');
    let d = await find(env, id);
    if (d && user && await blockedApart(env, user, [d.user_id], '')) d = null; // one of them blocked the other
    if (!d) return send('', { gone: true }, 'Duel not found · CheckBlitz', 404);
    const who = user || await friendGuest(request, env), title = `${d.maker} wants a puzzle duel with you`, desc = `${PUZZLES} chess puzzles, the same for both of you. Who is faster? You don’t need an account.`;
    const head = `<meta name="description" content="${htmlEsc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${htmlEsc(title)}">
<meta property="og:description" content="${htmlEsc(desc)}"><meta property="og:url" content="${htmlEsc(origin)}/duel/${id}">
<meta property="og:image" content="${htmlEsc(origin)}/landing/og.jpg"><meta name="twitter:card" content="summary_large_image">`;
    return send(head, await view(env, d, who, await mineIn(env, d, who)), 'Puzzle duel · CheckBlitz');
  }
  return { mine, make, action, show };
}
