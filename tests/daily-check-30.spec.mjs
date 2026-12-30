// Problems found by the daily check of 30 December 2026.
import { test, expect, newAccount, post, PASSWORD } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const get = async (page, url) => (await page.request.get(url)).json();
const app = (page, fn, arg) => page.waitForFunction(() => window.__chessApp).then(() => page.evaluate(fn, arg));
const knownPlayer = page => expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
// The two taps of a double tap, on whatever is there.
async function twice(page, at) {
  await at.scrollIntoViewIfNeeded();
  const b = await at.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y);
}

test('a game begun before logging in is not copied for Spark, one begun after it is', async ({ page, friend }) => {
  const name = await newAccount(page, { spark: true });
  await newAccount(friend, { admin: true });
  await post(page, '/api/spark', { on: true });
  await page.goto('/playing');
  await knownPlayer(page);
  await page.request.post('/api/logout');
  await page.evaluate(() => localStorage.setItem('cb-logged-out', '1'));
  await page.goto('/board?strength=e800');
  // Moves nobody else has, so its copy can be found.
  const line = Array.from({ length: 9 }, () => [['g1f3', 'g8f6', 'f3g1', 'f6g8'], ['b1c3', 'g8f6', 'c3b1', 'f6g8'], ['g1h3', 'b8c6', 'h3g1', 'c6b8'], ['b1a3', 'g8h6', 'a3b1', 'h6g8']][Math.floor(Math.random() * 4)]).flatMap((m, i) => [...m, ...([['a2a4', 'a7a5'], ['h2h4', 'h7h5'], ['e2e4', 'e7e5'], ['c2c4', 'c7c5']][i] || [])]).slice(0, 24);
  const begin = () => app(page, line => { const A = window.__chessApp; A.startGame('standard', 518, 'white', { mode: 'engine' }); A.state.moves = line.slice(0, -1); A.applyMove(line.at(-1)); }, line);
  const copies = async () => (await (await friend.request.get('/api/admin/spark/games')).text()).split(line.join(' ')).length - 1;
  const resign = async () => { const saved = page.waitForResponse(r => r.url().endsWith('/api/games') && r.request().method() === 'POST'); page.once('dialog', d => d.accept()); await page.locator('#resign').click(); expect((await saved).ok()).toBe(true); };
  await begin();
  await page.goto('/login?login=1&next=/board');
  await page.locator('#l-user').fill(name); await page.locator('#l-pass').fill(PASSWORD);
  await page.locator('#f-login button[type=submit]').click();
  await page.waitForURL('**/board');
  await knownPlayer(page);
  expect((await app(page, () => window.__chessApp.state.moves)).slice(0, line.length)).toEqual(line);
  await resign();
  expect(await copies()).toBe(0);
  await begin();
  await resign();
  await expect.poll(copies).toBe(1);
});

test('two long games with the same moves are two games', async () => {
  const { newSaveKey, saveKeyFor } = await loadSrc('save-key.js'), moves = 'g1f3 g8f6 f3g1 f6g8 '.repeat(20);
  expect(new Set(Array.from({ length: 2000 }, () => saveKeyFor(newSaveKey(), 0, moves))).size).toBe(2000);
  expect(saveKeyFor('a', 0, moves)).toBe(saveKeyFor('a', 0, moves));
});

test('a puzzle battle goes on when its tab is opened again, waiting or playing', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  await page.goto('/puzzles?mode=battle');
  await page.locator('#bt-create').click();
  await expect(page.locator('#bt-body')).toContainText('Waiting for your friend');
  const id = new URL(page.url()).searchParams.get('battle');
  await page.locator('#t-daily').click(); await page.locator('#t-battle').click();
  await post(friend, `/api/battles/${id}/join`);
  await expect.poll(() => page.evaluate(() => window.__pz.P && window.__pz.P.kind), { timeout: 25_000 }).toBe('battle');
  const solve = () => page.evaluate(() => { const z = window.__pz; if (z.P && z.P.kind === 'battle' && !z.P.done) z.tryMove(z.solutionMove()); });
  await expect(async () => { await solve(); expect((await get(page, '/api/battles/' + id)).c.score).toBeGreaterThan(0); }).toPass({ timeout: 30_000 });
  await page.locator('#t-themes').click(); await page.locator('#t-battle').click();
  await expect.poll(() => page.evaluate(() => window.__pz.P && window.__pz.P.kind)).toBe('battle');
  await expect(page.locator('#battle-top')).toBeVisible();
  await expect(page.locator('#status')).not.toContainText('Make a battle link');
});

test('a double click on "Remove this one" removes one card', async ({ page }) => {
  await newAccount(page);
  const day = d => { const t = new Date(Date.now() + d * 864e5); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  const fens = ['PPPP1PPP', '1PPP1PPP', 'P1PP1PPP'].map(x => `r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/${x}/RNB1K1NR w KQkq - 4 4`);
  await post(page, '/api/mistakes', { items: fens.map(fen => ({ fen, posKey: fen.split(' ').slice(0, 4).join(' '), moves: ['h5f7'], alts: ['c4f7'], played: 'd2d3', playedSan: 'd3', bestSan: 'Qxf7#', cls: 'blunder', moveNo: 4, color: 'white', label: 'Test game', date: Date.now() })), today: day(-1) });
  const total = async () => (await get(page, '/api/mistakes?today=' + day(0))).counts.total;
  expect(await total()).toBe(3);
  await page.goto('/puzzles?mode=mistakes');
  await expect(page.locator('#mk-delete')).toBeVisible();
  await twice(page, page.locator('#mk-delete'));
  await expect.poll(total).toBe(2);
  await page.waitForTimeout(700);
  expect(await total()).toBe(2);
});

test('the daily puzzle doesn’t call a hint a miss', async ({ page }) => {
  await page.goto('/puzzles?mode=daily');
  await expect.poll(() => page.evaluate(() => window.__pz && window.__pz.P && window.__pz.P.idx), { timeout: 20_000 }).toBe(1);
  await page.locator('#b-hint').click();
  await expect(page.locator('#status')).toContainText('Hint: move the highlighted piece.');
  await expect(page.locator('#status')).not.toContainText('miss');
  await expect(async () => { await page.evaluate(() => { const z = window.__pz; if (!z.P.done) z.tryMove(z.solutionMove()); }); expect(await page.evaluate(() => window.__pz.P.done)).toBe(true); }).toPass();
  await expect(page.locator('#status')).toContainText('Puzzle solved!');
});

test('bot board: no evaluation with a clock, and the tablebase makes a rated game unrated', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?strength=e800');
  await knownPlayer(page);
  await app(page, () => window.__chessApp.startGame('standard', 518, 'white', { mode: 'engine', tc: '5+0' }));
  await page.evaluate(() => { const b = document.getElementById('show-eval'); b.checked = true; b.dispatchEvent(new Event('change')); });
  await expect(page.locator('#flash')).toContainText('No evaluation in a game with a clock');
  await expect(page.locator('#show-eval')).not.toBeChecked();
  await expect(page.locator('#pos-label')).toContainText('· Rated');
  // 7 pieces or fewer, from the normal start.
  const line = 'h2h3 d7d5 h3h4 b8a6 d2d3 g7g5 h4g5 e7e6 e2e3 d8g5 h1h7 g5g2 h7h8 g8f6 f1g2 f6e4 g2e4 a6c5 c1d2 e8d8 e4d5 c5d3 c2d3 e6d5 h8f8 d8e7 f8f7 e7e8 f7c7 e8f8 c7c8 a8c8 d1c1 c8c1 d2c1 f8g7 d3d4 g7f7 b2b4 f7e8 f2f3 e8f8 e1d2 f8f7 e3e4 d5e4 f3e4 b7b5 d2e3 f7g6 g1e2 a7a6 e3d3 g6f7 e2g3 f7g7 d3e3 g7f6 g3h1 f6g7 b1c3 g7g6 c3b5 a6b5 a2a4 b5a4 a1a4 g6h5 h1g3 h5h4 e3f4 h4h3 a4a3 h3g2 a3a2 g2h3 a2a4 h3g2 g3h1 g2h1 c1d2 h1h2 f4f3 h2g1 d2c3 g1h1 f3e2 h1h2 a4a8 h2h3 a8d8 h3h4 d8a8 h4g5 e2f2 g5f6 f2g1 f6e7 c3a1 e7d6 a8a7 d6c6 g1h2 c6d6 h2g2 d6e6 a7d7 e6d7 g2g3'.split(' ');
  await app(page, line => { const A = window.__chessApp; A.startGame('standard', 518, 'white', { mode: 'engine' }); A.state.moves = line.slice(0, -1); A.applyMove(line.at(-1)); }, line);
  expect(await app(page, () => window.__chessApp.state.moves.length)).toBeGreaterThanOrEqual(line.length);
  await expect(page.locator('#tb-btn')).toBeVisible();
  page.once('dialog', d => d.dismiss());
  await page.locator('#tb-btn').click();
  await expect(page).toHaveURL(/\/board/);
  await expect(page.locator('#pos-label')).toContainText('· Rated');
  page.once('dialog', d => { expect(d.message()).toContain('unrated'); d.accept(); });
  await page.locator('#tb-btn').click();
  await page.waitForURL('**/endgames/tablebase?**');
  await page.goto('/board');
  await expect(page.locator('#pos-label')).toContainText('Unrated');
});

test('checkmate patterns: a double tap on Next is not a hint too', async ({ page }) => {
  await page.goto('/mates');
  const id = await page.evaluate(() => window.__mates.MATES[0].id);
  await page.goto('/mates#' + id);
  await page.locator('[data-a=mate]').click(); await page.locator('[data-a=find]').click();
  const find = async i => {
    await expect(async () => {
      const w = await page.evaluate(() => window.__mates.now);
      if (w.i === i && w.want) { await page.locator(`#board [data-sq="${w.want.slice(0, 2)}"]`).click(); await page.locator(`#board [data-sq="${w.want.slice(2, 4)}"]`).click(); }
      await expect(page.locator('[data-a=go]')).toBeVisible({ timeout: 1500 });
    }).toPass();
  };
  await find(0);
  await page.waitForTimeout(450);
  await twice(page, page.locator('[data-a=go]'));
  await expect.poll(() => page.evaluate(() => window.__mates.now.i)).toBe(1);
  await expect(page.locator('#st')).not.toContainText('marked square');
});

test('a win against your past self counts for no streak, goal, quest, league or board', async ({ page, friend }) => {
  const name = await newAccount(page);
  const game = (key, extra) => ({ key: key + Date.now(), variant: 'standard', start_fen: START, moves: 'e2e4 e7e5 f1c4 a7a6 d1h5 a6a5 g1f3 a5a4 h5f7'.split(' '), player_color: 'white', preset: 'e800', result: 'win', termination: 'Checkmate', extra: JSON.stringify(extra), took: 0, late: 0 });
  const row = async () => (await get(page, '/api/leaderboard')).players.find(p => p.username === name) || { games: 0, wins: 0 };
  await post(page, '/api/games', game('past-game-', { past: 'now', rated: false }));
  const p = await get(page, '/api/progress');
  expect(p.streak).toBe(0);
  expect(p.goals.every(g => !g.done)).toBe(true);
  expect(await row()).toMatchObject({ games: 0, wins: 0 });
  expect((await get(page, '/api/leagues')).table.some(r => r.me)).toBe(false);
  expect((await get(page, '/api/games')).games[0].bot.past).toBe('now'); // for its name in the GIF maker
  await post(page, '/api/games', game('real-game-', { rated: true }));
  expect((await get(page, '/api/progress')).streak).toBe(1);
  expect(await row()).toMatchObject({ games: 1, wins: 1 });
});

test('lessons: "Show the answer" pressed at once shows it', async ({ page }) => {
  await page.goto('/lessons?l=fork');
  await page.waitForFunction(() => window.__lessons && window.__lessons.S);
  const wrong = () => page.evaluate(() => { const L = window.__lessons, a = L.firstAnswer(); for (const [from, to] of [...L.S.pos.allDests()].flatMap(([f, d]) => [...d].map(t => [f, t]))) if (from !== a.from && L.S.pos.board.get(from).role !== 'pawn') { L.tryMove('abcdefgh'[from & 7] + (1 + (from >> 3)) + 'abcdefgh'[to & 7] + (1 + (to >> 3))); return; } });
  await wrong();
  await expect.poll(() => page.evaluate(() => window.__lessons.S.busy)).toBe(false);
  await wrong();
  await page.locator('#b-answer').click();
  await expect(page.locator('#hintbox')).toContainText('The answer is');
});

test('repertoire: a line deleted during practice leaves no card, and a hint waits for the next question', async ({ page }) => {
  await newAccount(page);
  await page.goto('/repertoire');
  await page.waitForFunction(() => window.__rep); await page.waitForLoadState('networkidle');
  await page.evaluate(() => { window.__rep.addLine(['e2e4', 'e7e5', 'g1f3'], 'Test line'); window.__rep.setSide('white'); });
  await page.locator('#b-train').click();
  await page.evaluate(() => window.__rep.play('e2e4'));
  await page.locator('#b-hint').click();
  await expect(page.locator('#status-text')).not.toContainText('--');
  await expect(page.locator('#status-text')).toContainText('2 of 2');
  page.once('dialog', d => d.accept());
  await page.locator('[data-del="0"]').click();
  await page.evaluate(() => window.__rep.play('g1f3'));
  await expect(page.locator('#status-text')).toContainText('Practice finished');
  expect(await page.evaluate(() => Object.keys(window.__rep.R.cards))).toEqual([]);
});

test('a cancelled challenge says so', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  const { id } = await post(page, '/api/online', { variant: 'standard', color: 'white', minutes: 10, increment: 0 });
  await post(page, `/api/online/${id}/cancel`);
  const r = await friend.request.post(`/api/online/${id}/join`, { data: {} });
  expect(r.status()).toBe(409);
  expect((await r.json()).error).toBe('This game was cancelled.');
});
test.describe('taken out of a room', () => {
  test.use({ expectedProblems: [/^404 for \/api\/rooms/] });
  test('with a pop-up open: it closes, so the reason behind it can be read', async ({ page, friend }) => {
    const name = await newAccount(page); await newAccount(friend);
    const room = await post(friend, '/api/rooms', { name: 'Friday chess', expires: Date.now() + 3 * 864e5 }), about = await get(friend, '/api/rooms/' + room.id);
    await post(page, '/api/rooms/join', { code: about.code || about.room.code });
    await page.goto('/rooms/' + room.id);
    await page.locator('#b-any').click();
    await post(friend, `/api/rooms/${room.id}/remove`, { name });
    await page.locator('#d-ch [type=submit]').click();
    await expect(page.locator('#over')).toBeHidden();
    await expect(page.locator('#r-sub')).toContainText('isn’t there any more');
  });
});

test('small words: the openings’ own moves, "1 move", the variants’ names in German, Settings at the Spark card', async ({ page }) => {
  await page.goto('/openings/');
  const lines = await page.locator('.cols a small').allTextContents();
  expect(new Set(lines.map(l => l.replace(/^\d+ · /, ''))).size).toBe(lines.length);
  await page.goto('/gif');
  await page.locator('#pgn').fill('1. e4');
  await expect(page.locator('#info')).toContainText(/1 move$/);
  await newAccount(page, { spark: true });
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/settings#spark');
  await expect(page.locator('#spark')).toBeInViewport();
  await page.goto('/board?lang=de');
  await knownPlayer(page);
  await app(page, () => window.__chessApp.startGame('pawnsonly', 518, 'white', { mode: 'engine' }));
  await expect(page.locator('#pos-label')).toContainText('Nur Bauern-Wertung');
});
