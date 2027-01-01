// Problems found by the daily check of 1 January 2027.
import { test, crowdTest, expect, asGuest, newAccount, post, tap } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';
import { CHALLENGES } from '../src/endgame-lessons.js';
import { PHRASES } from '../src/i18n/phrases.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const get = async (page, url) => (await page.request.get(url)).json();
const app = (page, fn, arg) => page.waitForFunction(() => window.__chessApp).then(() => page.evaluate(fn, arg));
const day = page => page.evaluate(() => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); });
async function twice(page, button, gap = 120) {
  await button.scrollIntoViewIfNeeded(); await page.waitForTimeout(450);
  const b = await button.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(gap); await page.mouse.click(x, y);
}

test.describe('the server is in trouble for a moment', () => {
  test.use({ expectedProblems: [/^50\d for /] });
  test('a move in a friend game is kept and sent again', async ({ page, friend }) => {
    await newAccount(page); await newAccount(friend);
    const { id } = await post(page, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
    await post(friend, `/api/online/${id}/join`);
    await page.goto('/play/' + id);
    await expect(page.locator('#board .sq[data-sq="e2"] .pc')).toHaveCount(1);
    let broken = true;
    await page.route(u => u.pathname.startsWith('/api/online/' + id), r => (broken ? r.fulfill({ status: 500, json: { error: 'Something went wrong on the server.' } }) : r.continue()));
    await tap(page, 'e2', 'e4');
    await expect(page.locator('#status-text')).toContainText('isn’t answering');
    await expect(page.locator('#board .sq[data-sq="e4"] .pc')).toHaveCount(1);
    broken = false;
    await expect.poll(async () => JSON.stringify(await get(friend, '/api/online/' + id)), { timeout: 30_000 }).toContain('e2e4');
  });
  test('the bot ladder doesn’t show a player the first rung', async ({ page }) => {
    await newAccount(page); await page.goto('/learning'); await expect.poll(() => page.evaluate(() => localStorage.getItem('cb-owner'))).toBeTruthy();
    await page.route('**/api/ladder', r => r.fulfill({ status: 500, json: { error: 'x' } }));
    await page.goto('/ladder');
    await expect(page.locator('#prog-t')).toContainText('not loading');
    await page.unroute('**/api/ladder'); await page.reload();
    await expect(page.locator('#prog-t')).not.toContainText(/oading/);
  });
});

test('a shared computer: the next player doesn’t get the last one’s moves in Analysis', async ({ page }) => {
  await newAccount(page); await page.goto('/analysis'); await page.waitForFunction(() => window.__an);
  await page.evaluate(() => { window.__an.play('e2e4'); window.__an.play('e7e5'); });
  await page.reload(); await page.waitForFunction(() => window.__an);
  expect(await page.evaluate(() => window.__an.A.moves)).toEqual(['e2e4', 'e7e5']);
  await post(page, '/api/logout');
  await newAccount(page); await page.goto('/analysis'); await page.waitForFunction(() => window.__an);
  expect(await page.evaluate(() => window.__an.A.moves)).toEqual([]);
});

test('Today’s practice: a double tap on Next doesn’t press Hint', async ({ page }) => {
  await newAccount(page, { free: true });
  await page.goto('/training'); await page.locator('#b-start').click();
  for (;;) {
    const u = await page.waitForFunction(() => { const T = window.__training, S = T && T.ctl.state; return !S || (!S.done && S.busy) ? null : { u: S.done ? '' : T.step.pz.moves[S.idx] }; }).then(h => h.jsonValue()).then(x => x.u);
    if (!u) break;
    await tap(page, u.slice(0, 2), u.slice(2, 4));
  }
  await expect(page.locator('#b-next')).toBeVisible();
  await twice(page, page.locator('#b-next'));
  await expect(page.locator('#s-count')).toContainText('Step 2 of');
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => [window.__training.i, window.__training.results[1]])).toEqual([1, undefined]);
});

test('Find my Elo: pressing a level during a game goes on with that game', async ({ page }) => {
  await newAccount(page);
  const ready = () => expect.poll(() => app(page, () => window.__chessApp.engineReady && !!window.__chessApp.state.find), { timeout: 30_000 }).toBe(true);
  await page.goto('/board?findelo=800'); await ready();
  const white = await app(page, () => window.__chessApp.state.player) === 'white', moves = () => app(page, () => window.__chessApp.state.moves.length);
  if (!white) await expect.poll(moves, { timeout: 30_000 }).toBe(1);
  await tap(page, ...(white ? ['e2', 'e4'] : ['a7', 'a6']));
  await expect.poll(moves, { timeout: 30_000 }).toBeGreaterThan(white ? 0 : 1);
  const gid = await app(page, () => window.__chessApp.state.gid);
  await page.goto('/board?findelo=800'); await ready();
  expect(await app(page, () => window.__chessApp.state.gid)).toBe(gid);
});

test('the coach’s look at a move doesn’t cost time on the clock', async ({ page }) => {
  await newAccount(page); await page.goto('/board');
  await expect.poll(() => app(page, () => window.__chessApp.engineReady), { timeout: 30_000 }).toBe(true);
  if (!await app(page, () => window.__chessApp.settings.coach)) await page.locator('#coach-btn').click();
  await app(page, () => window.__chessApp.startGame('standard', 518, 'white', { mode: 'engine', tc: '5+0' }));
  let spent = 0, took = 0;
  for (const u of ['e2e4', 'd2d3', 'c2c3']) {
    await page.waitForFunction(() => { const a = window.__chessApp; return !a.thinking && a.derived.pos.turn === 'white'; }, null, { timeout: 30_000 });
    const r = await page.evaluate(async u => {
      const a = window.__chessApp, n = a.state.moves.length, sq = s => 'abcdefgh'.indexOf(s[0]) + 8 * (s[1] - 1), before = a.state.clock.white, since = a.state.clock.lastTs, t = Date.now();
      a.tryMove({ from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
      while (a.state.moves.length === n && Date.now() - t < 15000) { await new Promise(ok => setTimeout(ok, 20)); const go = document.getElementById('coach-go'); if (go && go.offsetParent) go.click(); }
      return { took: Date.now() - t, spent: before - a.state.clock.white - (since ? t - since : 0), on: n > 0 };
    }, u);
    if (r.on) { spent += r.spent; took += r.took; }
  }
  expect(took).toBeGreaterThan(200);
  expect(spent).toBeLessThan(took / 2);
});

test('the recovery code can’t be lost by choosing a language', async ({ page }) => {
  await page.goto('/login?signup=1');
  await expect(page.locator('.cb-langs').first()).toBeVisible();
  await page.evaluate(() => { const f = window.fetch; window.fetch = (u, o) => (String(u).includes('/api/signup') ? f(u, { ...o, body: JSON.stringify({ ...JSON.parse(o.body), code: 'TESTPLAY' }) }) : f(u, o)); });
  await page.locator('#s-user').fill('t' + Date.now().toString(36)); await page.locator('#s-pass').fill('a-test-password'); await page.locator('#f-signup .go').click();
  await expect(page.locator('#rc-code')).toBeVisible();
  await expect(page.locator('.cb-langs')).toHaveCount(0);
});

test('the league’s messages are translated, with the month', async () => {
  const de = (await import('../src/i18n/de.mjs')).default, it = (await import('../src/i18n/it.mjs')).default, all = new Map(Object.values(PHRASES).flat().map(p => [p[0], p]));
  for (const k of ['You won the silver knight and moved up to Silver!', 'You won the gold queen and moved up to Gold!', 'You earned a gold star in the Gold league!', 'You made {1=} points in the {2} league season.', 'December 2026', 'December 2027']) {
    expect(all.get(k), k).toHaveLength(3); expect(de[k], k).toBeTruthy(); expect(it[k], k).toBeTruthy();
  }
});

test('daily puzzles count for Your year in chess', async ({ page }) => {
  await newAccount(page); await page.goto('/learning');
  const today = await day(page), year = +today.slice(0, 4);
  await post(page, '/api/puzzles/daily', { today, solved: true });
  await page.clock.setFixedTime(new Date(year, 11, 20, 12));
  await page.goto('/year');
  await expect(page.locator('#year h1')).toContainText(`Your ${year} in chess`);
});

test('stars of the endgame challenges come along to another device', async ({ page, friend }) => {
  const name = await newAccount(page);
  const id = CHALLENGES[0].id;
  await post(page, '/api/endgames/stars', { id, stars: 2 });
  await post(friend, '/api/login', { username: name, password: 'a-test-password' });
  await friend.goto('/learning'); await expect.poll(() => friend.evaluate(() => localStorage.getItem('cb-owner'))).toBeTruthy();
  await friend.goto('/endgames');
  await expect.poll(() => friend.evaluate(id => Object.values(localStorage).some(v => v.includes(`"${id}":2`)), id)).toBe(true);
});

crowdTest('deleted accounts: points stay, somebody else may start, and no rematch against nobody', async ({ page, crowd }) => {
  await newAccount(page, { admin: true });
  const [a, b, c, d] = await crowd(4), me = async p => (await get(p, '/api/me')).user.id;
  const kill = async p => expect((await page.request.delete('/api/admin/users/' + await me(p))).ok()).toBe(true);
  // c's tournament: everybody else has joined, and c goes.
  const orphan = (await post(c, '/api/tournaments', { name: 'Cup', minutes: 5 })).id; for (const p of [a, b, d]) await post(p, `/api/tournaments/${orphan}/join`);
  const battle = (await post(a, '/api/battles', { minutes: 3 })).id; await post(c, `/api/battles/${battle}/join`);
  await a.waitForTimeout(5600);
  for (const [p, score] of [[a, 1], [c, 3]]) await post(p, `/api/battles/${battle}/score`, { score, misses: 3, done: true });
  await kill(c);
  expect((await a.request.post(`/api/battles/${battle}/rematch`, { data: {} })).status()).toBe(409);
  expect((await get(a, '/api/tournaments/' + orphan)).canRun).toBe(true);
  const t = await post(a, `/api/tournaments/${orphan}/start`), g = t.games.find(g => [g.white, g.black].includes(a.name) && [g.white, g.black].includes(b.name));
  await post(b, `/api/online/${g.id}/resign`);
  await kill(b);
  const row = (await get(a, '/api/tournaments/' + orphan)).standings.find(p => p.name === a.name);
  expect([row.played, row.pts]).toEqual([1, 1]);
});

test('Blitz Echo: whose move, move numbers, "constructor" and a piece that died', async () => {
  const { aboutPosition } = await loadSrc('coach-engine.js'), { spoken } = await loadSrc('echo-stage.js'), { know } = await loadSrc('coach-know.js');
  expect(aboutPosition('what should black play after d4 d5')).toMatchObject({ kind: 'best', line: ['d4', 'd5'], side: 'black' });
  expect(aboutPosition('best move after e4 e5').side).toBeNull();
  expect(spoken('That is checkmate in 6. Then 1. e4 e5 2. Nf3 and 3... O-O.')).toBe('That is checkmate in 6. Then e4 e5 knight f3 and castles kingside.');
  expect(() => know('what is a constructor')).not.toThrow();
  const { smallTalk } = await loadSrc('echo-talk.js'), serious = new Set(Array.from({ length: 20 }, () => JSON.stringify(smallTalk('my grandma died'))));
  for (const q of ['my queen died', 'my poor rook died']) expect(serious.has(JSON.stringify(smallTalk(q))), q).toBe(false);
});

test('Blitz Echo on the page: the other side’s move, a game that is too short, and no help without an answer', async ({ page }) => {
  await newAccount(page, { admin: true });
  const save = (moves, more) => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: moves.split(' '), player_color: 'white', preset: 'e800', result: 'loss', termination: 'Resignation', extra: '{}', ...more });
  await save('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 f3g5 e8g8 d1h5 f6h5 a2a3 d7d6'); await save('f2f3 e7e5 g2g4 d8h4', { preset: 'e1600', termination: 'Checkmate' });
  await page.addInitScript(() => localStorage.setItem('cb-coach-paused', '1'));
  await page.goto('/coach/ask'); await expect(page.locator('#q-form')).toBeVisible();
  const ask = async q => { await page.getByLabel('Ask me anything about chess').fill(q); await page.keyboard.press('Enter'); };
  await ask('what should black play after d4 d5'); await expect(page.locator('#l-answer')).toContainText('it’s White’s turn', { timeout: 40_000 });
  await ask('what was the best move at move 3 in my last game'); await expect(page.locator('#l-answer')).toContainText('Your newest game', { timeout: 40_000 });
  await ask('What happened in my last games?'); await expect(page.locator('#answer h2')).toHaveText('Lost against Stockfish 1600');
  await page.route('**/api/ask-coach/search?*', r => r.fulfill({ status: 400, json: { error: 'x' } }));
  await ask('best move after e4 c5'); await expect(page.locator('#l-answer')).toContainText(/didn’t load/); await expect(page.locator('#l-go')).toHaveCount(0);
});
