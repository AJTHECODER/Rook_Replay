// The server side of the puzzle maker: puzzles that players make on /puzzle-maker and send to a friend as /p/<id>.
// There is no public list of them: a puzzle is only seen by people who have its link. The helpers come from src/worker.js.
import { checkLine, taskText } from './puzzle-check.js';
import { reportReply } from './report-replies.js';

const TITLE_MAX = 50, A_DAY = 20, IN_ALL = 100, DAY = 86400000;
export const PUZZLE_ID = '[A-Za-z0-9_-]{12}';

let ready = false;
export async function ensurePlayerPuzzles(env) {
  if (ready) return;
  await env.DB.batch([
    // moves: the answer, the solver's move first. goal: mate, material, stalemate or win. hidden: taken off by an admin.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS player_puzzles (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL, fen TEXT NOT NULL, moves TEXT NOT NULL, goal TEXT NOT NULL,
      created_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, solves INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_player_puzzles_user ON player_puzzles(user_id, created_at)'),
  ]);
  ready = true;
}
const task = p => taskText(p.fen.split(' ')[1] === 'b' ? 'black' : 'white', p.goal, Math.ceil(p.moves.split(' ').length / 2));

export function playerPuzzles({ json, err, readJson, cleanLine, roomTextProblem, newToken, htmlEsc, fillTemplate, page, blockPlayer, blockedApart, ensureSocialTables, REPORT_REASONS, REPORTS_A_DAY }) {
  // A puzzle that can be opened: not taken off, and its maker's account is still in use.
  const open = async (env, id) => { await ensurePlayerPuzzles(env); return env.DB.prepare('SELECT p.*, u.username AS maker FROM player_puzzles p JOIN users u ON u.id = p.user_id AND u.disabled = 0 WHERE p.id = ? AND p.hidden = 0').bind(id).first(); };

  async function mine(env, user) {
    await ensurePlayerPuzzles(env);
    const { results } = await env.DB.prepare('SELECT id, title, fen, moves, goal, tries, solves, hidden FROM player_puzzles WHERE user_id = ? ORDER BY created_at DESC, rowid DESC').bind(user.id).all();
    return json({ puzzles: results.map(p => ({ id: p.id, title: p.title, task: task(p), tries: p.tries, solves: p.solves, hidden: !!p.hidden })) });
  }
  async function make(request, env, user) {
    await ensurePlayerPuzzles(env);
    const b = await readJson(request), title = cleanLine(b.title, TITLE_MAX) || 'Can you solve this?';
    const bad = roomTextProblem(title);
    if (bad) return err(bad);
    const line = checkLine(b.fen, b.moves, b.goal);
    if (line.problem) return err(line.problem);
    const moves = line.moves.join(' '), t = Date.now();
    const n = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(created_at > ?2), 0) AS today FROM player_puzzles WHERE user_id = ?1').bind(user.id, t - DAY).first();
    if (n.today >= A_DAY) return err(`You can make ${A_DAY} puzzles a day. Please come back tomorrow.`, 429);
    if (n.n >= IN_ALL) return err(`You can keep ${IN_ALL} puzzles. Delete one to make room.`, 409);
    const id = newToken();
    // Counted again while saving: several requests at once would all have seen the old number.
    const made = await env.DB.prepare(`INSERT INTO player_puzzles (id, user_id, title, fen, moves, goal, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
      WHERE (SELECT COUNT(*) FROM player_puzzles WHERE user_id = ?2 AND created_at > ?8) < ${A_DAY} AND (SELECT COUNT(*) FROM player_puzzles WHERE user_id = ?2) < ${IN_ALL}`).bind(id, user.id, title, line.fen, moves, b.goal, t, t - DAY).run();
    if (!made.meta.changes) return err(`You can make ${A_DAY} puzzles a day. Please come back tomorrow.`, 429);
    return json({ ok: true, id, title });
  }
  // A puzzle an admin took off stays in the table, so deleting it can't hide it from the admin page.
  async function remove(env, user, id) {
    await ensurePlayerPuzzles(env);
    const r = await env.DB.prepare('DELETE FROM player_puzzles WHERE id = ? AND user_id = ? AND hidden = 0').bind(id, user.id).run();
    return r.meta.changes ? json({ ok: true }) : err('That puzzle is no longer there.', 404);
  }
  // Someone finished it. Only the totals are kept, and the maker's own tries don't count.
  async function tried(request, env, user, id) {
    const p = await open(env, id), b = await readJson(request);
    if (!p) return err('That puzzle is no longer there.', 404);
    if (!user || user.id !== p.user_id) await env.DB.prepare('UPDATE player_puzzles SET tries = tries + 1, solves = solves + ? WHERE id = ?').bind(b.solved === true ? 1 : 0, id).run();
    return json({ ok: true });
  }
  async function report(request, env, user, id) {
    const p = await open(env, id), b = await readJson(request);
    if (!p) return err('That puzzle is no longer there.', 404);
    if (p.user_id === user.id) return err('You can’t report your own puzzle.');
    if (!REPORT_REASONS.includes(b.reason)) return err('Please choose a reason.');
    await ensureSocialTables(env);
    const t = Date.now();
    const n = await env.DB.prepare("SELECT COALESCE(SUM(t > ?2), 0) AS today, COALESCE(SUM(done = 0 AND json_extract(context, '$.puzzle') = ?3), 0) AS same FROM player_reports WHERE reporter_id = ?1").bind(user.id, t - DAY, id).first();
    if (n.same) return err('You already reported this puzzle. It’s waiting to be looked at.', 409);
    if (n.today >= REPORTS_A_DAY) return err('You’ve sent a lot of reports today. Please try again tomorrow.', 429);
    await env.DB.prepare('INSERT INTO player_reports (t, reporter_id, target_id, target_name, reason, note, context) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(t, user.id, p.user_id, p.maker, b.reason, String(b.note || '').trim().slice(0, 500) || null, JSON.stringify({ puzzle: id, title: p.title })).run();
    const no = b.block ? await blockPlayer(env, user, { id: p.user_id }) : null, blocked = !!b.block && !no;
    return json({ ok: true, blocked, reply: reportReply(b.reason, 'page', blocked) });
  }
  // The admin page: the newest puzzles, and taking one off (or putting it back).
  async function admin(request, env) {
    await ensurePlayerPuzzles(env);
    if (request.method === 'POST') { const b = await readJson(request); await env.DB.prepare('UPDATE player_puzzles SET hidden = ? WHERE id = ?').bind(b.hidden ? 1 : 0, String(b.id || '')).run(); }
    const { results } = await env.DB.prepare('SELECT p.id, p.title, p.tries, p.solves, p.hidden, u.username AS maker FROM player_puzzles p JOIN users u ON u.id = p.user_id ORDER BY p.created_at DESC, p.rowid DESC LIMIT 200').all();
    return json({ puzzles: results });
  }

  // The page a friend opens. It works without an account.
  async function show(request, env, user, id, origin) {
    let p = await open(env, id);
    if (p && user && await blockedApart(env, user, [p.user_id], '')) p = null; // one of them blocked the other
    const tpl = await (await page(env, request, '/player-puzzle')).text();
    const send = (head, content, title, status) => new Response(fillTemplate(tpl, '<meta name="robots" content="noindex">\n' + head, content, title), { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-public-page': '1' } });
    if (!p) return send('', '<div class="gone"><h1>This puzzle isn’t here any more</h1><p>The person who made it may have deleted it.</p><a class="btn primary" href="/puzzles">Try another puzzle</a></div>', 'Puzzle not found · CheckBlitz', 404);
    const what = task(p), own = !!user && user.id === p.user_id;
    const head = `<meta name="description" content="${htmlEsc(what)}. A chess puzzle made by ${htmlEsc(p.maker)} on CheckBlitz.">
<meta property="og:type" content="website"><meta property="og:site_name" content="CheckBlitz"><meta property="og:title" content="${htmlEsc(p.title)}">
<meta property="og:description" content="${htmlEsc(what)}. A chess puzzle made by ${htmlEsc(p.maker)}."><meta property="og:url" content="${htmlEsc(origin)}/p/${id}">
<meta property="og:image" content="${htmlEsc(origin)}/landing/og.jpg"><meta name="twitter:card" content="summary_large_image">`;
    const data = { id, fen: p.fen, moves: p.moves.split(' '), goal: p.goal, task: what, maker: p.maker, own, member: !!user, admin: !!user && user.role === 'admin' };
    return send(head, `<div class="play"><div id="board"></div>
<section class="panel"><p class="by">${own ? 'Your puzzle' : `A puzzle by <b>${htmlEsc(p.maker)}</b>`}</p><h1>${htmlEsc(p.title)}</h1><p class="task">${htmlEsc(what)}</p>
<p id="status" class="status" role="status"></p><div id="after" class="row" hidden></div>
<div id="help" class="row"><button type="button" id="b-hint">Hint</button><button type="button" id="b-answer">Show the answer</button></div></section></div>
<p class="foot" id="foot"></p>
<script type="application/json" id="pp-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`, `${p.title} · Chess puzzle · CheckBlitz`, 200);
  }
  return { mine, make, remove, tried, report, admin, show };
}
