// What the daily check of 28 December 2026 found, one test for each.
import { crowdTest as test, expect, post, newAccount, asGuest, tap, square } from './helpers.mjs';

const get = async (page, url) => (await page.request.get(url)).json();
const board = page => page.waitForFunction(() => window.__chessApp && window.__chessApp.engineReady, null, { timeout: 60000 });
const moved = (page, n) => page.waitForFunction(n => { const a = window.__chessApp; return a.state.moves.length >= n && !a.thinking; }, n, { timeout: 40000 });
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// White's queen can go to h5, where the knight takes it.
const QUEEN = '/board?side=white&fen=' + encodeURIComponent('rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1');
const coachMode = page => page.addInitScript(() => { if (!sessionStorage.getItem('once')) { sessionStorage.setItem('once', '1'); localStorage.setItem('rook-replay-settings', JSON.stringify({ theme: 'club', sound: false, coach: true })); } });

test.describe('no reviews left', () => {
  test('the bot goes on playing after the pop-up is closed', async ({ page }) => {
    await newAccount(page, { free: true });
    const { id } = await post(page, '/api/games', { variant: 'standard', start_fen: START, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], player_color: 'black', preset: 'e500', result: 'win', termination: 'Checkmate', extra: '{}' });
    for (let i = 0; i < 5; i++) await page.request.post('/api/quota', { data: { kind: 'review', ref: 'r' + i } });
    await page.goto('/board?review=' + id);
    await page.locator('#limit-pop .shut').click();
    await expect(page).toHaveURL(/\/board$/);
    await board(page);
    await tap(page, 'a2', 'a4');
    await moved(page, 2);
  });
});

test('the weekly challenge and the ladder switch a coach off that was left on', async ({ page }) => {
  await asGuest(page);
  await coachMode(page);
  await page.goto('/board?challenge=e900');
  await expect(page.locator('#flash')).toContainText('The coach is off now');
  expect(await page.evaluate(() => window.__chessApp.state.coached)).toBe(false);
  await page.evaluate(() => sessionStorage.removeItem('once'));
  await page.goto('/board?ladder=0');
  await expect(page.locator('#flash')).toContainText('The coach is off now');
});

test('another move instead of an answer to the coach’s warning: the coach goes on helping', async ({ page }) => {
  await asGuest(page);
  await coachMode(page);
  await page.goto(QUEEN);
  await board(page);
  await tap(page, 'd1', 'h5');
  await expect(page.locator('#hint')).toBeDisabled(); // while the coach looks: a hint would let the move through without a warning
  await expect(page.locator('#coach-back')).toBeVisible({ timeout: 30000 });
  await tap(page, 'b1', 'c3');
  await moved(page, 2);
  await expect(page.locator('#coach')).toContainText('You');
  await page.locator('#hint').click();
  await expect(page.locator('#coach')).toContainText('💡', { timeout: 30000 });
});

test('a coach that was changed plays a new game with the new strength and colour', async ({ page }) => {
  await asGuest(page);
  const play = async (elo, colour) => {
    await page.goto('/coach');
    await page.locator('#c-elo').fill(String(elo));
    await page.selectOption('#pv-color', colour);
    await page.locator('#pv-play').click();
    await page.waitForURL(/\/board/);
    await board(page);
  };
  const now = () => page.evaluate(() => { const s = window.__chessApp.state; return [s.preset, s.player, s.moves.slice(0, 1).join()]; });
  await play(400, 'white');
  await tap(page, 'e2', 'e4');
  await moved(page, 2);
  await play(400, 'random'); // nothing changed: the same game goes on
  expect(await now()).toEqual(['e400', 'white', 'e2e4']);
  await play(2400, 'black');
  expect((await now()).slice(0, 2)).toEqual(['e2400', 'black']);
  await expect(page.locator('#other-game')).toBeVisible(); // the old one is still there
});

test('a pasted position doesn’t come back in the next game', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await board(page);
  await page.evaluate(() => { document.getElementById('more-opts').open = true; });
  await page.locator('#start-fen').fill('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  await page.locator('#new-game').click();
  expect(await page.evaluate(() => window.__chessApp.state.startFen)).toContain('4k3/8');
  await page.selectOption('#variant', 'atomic');
  await page.locator('#new-game').click();
  expect(await page.evaluate(() => window.__chessApp.state.variant)).toBe('atomic');
});

test('two players: the board turns back with a move that is taken back, and stays right after a refresh', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await board(page);
  await page.selectOption('#mode', 'human');
  await page.locator('#new-game').click();
  await page.evaluate(() => { const b = document.getElementById('autoflip'); b.checked = true; b.onchange({ target: b }); });
  const flipped = () => page.evaluate(() => window.__chessApp.state.flipped);
  await tap(page, 'e2', 'e4');
  await expect.poll(flipped).toBe(true);
  await page.reload();
  await board(page);
  expect(await flipped()).toBe(true);
  await page.locator('#undo').click();
  expect(await flipped()).toBe(false);
});

test('blindfold training shows no dots while the bot thinks', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?bf=5&color=white');
  await board(page);
  await page.evaluate(() => { const a = window.__chessApp; a.applyMove('e2e4'); document.querySelector('#board .sq[data-sq="g1"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, isPrimary: true })); });
  await expect(page.locator('#board .pdot')).toHaveCount(0);
});

test('a third person with a puzzle battle’s link is told that it is taken, or over', async ({ page, crowd }) => {
  await newAccount(page);
  const [a, b] = await crowd(2);
  const { id } = await post(a, '/api/battles', { minutes: 3 });
  await post(b, `/api/battles/${id}/join`);
  await page.goto('/battle/' + id);
  await expect(page.locator('#bt-body')).toContainText('Two people are already playing this battle.');
  await expect(page.locator('#battle-top')).toBeHidden();
  await expect.poll(async () => (await get(a, '/api/battles/' + id)).status, { timeout: 20000 }).toBe('playing');
  for (const p of [a, b]) await post(p, `/api/battles/${id}/score`, { score: 1, misses: 3, done: true });
  await page.reload();
  await expect(page.locator('#bt-body')).toContainText('This battle is over.');
  await page.locator('#bt-new').click();
  await expect(page.locator('#bt-create')).toBeVisible();
});

test('the GIF is on the screen when it is ready, on a phone too', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 660 });
  await asGuest(page);
  await page.goto('/gif');
  await page.locator('#pgn').fill('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0');
  await page.selectOption('#size', '480');
  await page.locator('#make').click();
  await expect(page.locator('#result')).toBeVisible({ timeout: 40000 });
  await expect(page.locator('#dl')).toBeInViewport({ ratio: 0.9 });
  await expect(page.locator('#gif-img')).toBeInViewport({ ratio: 0.8 });
});

test('the GIF’s Download button is on the screen, also when its picture was there already', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 660 });
  await asGuest(page);
  await page.goto('/gif');
  await page.locator('#pgn').fill('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0');
  await page.selectOption('#size', '480');
  await page.evaluate(() => { const card = document.getElementById('film-card'); new MutationObserver(() => scrollBy({ top: card.getBoundingClientRect().top - innerHeight * 0.5, behavior: 'instant' })).observe(document.getElementById('result'), { attributes: true, attributeFilter: ['hidden'] }); });
  await page.locator('#make').click();
  await expect(page.locator('#result')).toBeVisible({ timeout: 40000 });
  await expect(page.locator('#dl')).toBeInViewport({ ratio: 0.9 });
});

test('a GIF made right after pasting stays on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 660 });
  await asGuest(page);
  // The preview of a pasted game comes a quarter of a second later. Here it takes 5 seconds, so the GIF is always ready first.
  await page.addInitScript(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...rest) => real(f, ms === 250 ? 5000 : ms, ...rest); });
  await page.goto('/gif');
  await page.selectOption('#size', '480');
  await page.locator('#pgn').fill('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0');
  const pasted = Date.now();
  await page.locator('#make').click();
  await expect(page.locator('#result')).toBeVisible({ timeout: 40000 });
  await page.waitForTimeout(Math.max(0, pasted + 5500 - Date.now()));
  await expect(page.locator('#result')).toBeVisible();
  await page.locator('#again').click();
  await expect(page.locator('#example')).toBeHidden();
});

test('the week’s puzzle change leaves out the jump of the level test', async ({ page }) => {
  await newAccount(page);
  const list = await get(page, '/data/puzzles/r0400.json');
  const solve = i => post(page, '/api/puzzles/result', { id: list[i][0], band: 400, ok: true });
  const week = async () => (await get(page, '/api/report?tz=0')).puzzles;
  const first = await solve(0);
  expect((await week()).change).toBe(first.rating - 1200);
  await post(page, '/api/puzzles/seed', { rating: 400 });
  await solve(1);
  const third = await solve(2);
  const p = await week();
  expect(p.ratingNow).toBe(third.rating);
  expect(p.change).toBeGreaterThan(0);
  expect(p.change).toBeLessThan(120);
});

test('the best scores of Vision and the Opening quiz come along to a new account', async ({ page }) => {
  await asGuest(page);
  await page.goto('/vision');
  await page.evaluate(() => { localStorage.setItem('cb-vision-best', '{"safe":16}'); localStorage.setItem('cb-quiz-best', '{"open-easy":12}'); });
  await page.goto('/login?signup=1');
  await page.locator('#s-user').fill('best' + Date.now().toString(36));
  await page.locator('#s-pass').fill('a-test-password');
  await page.evaluate(() => { document.getElementById('s-code').value = 'TESTPLAY'; });
  await page.locator('#f-signup button[type=submit]').click();
  await expect.poll(async () => (await get(page, '/api/vision/best')).best).toEqual({ safe: 16, 'open-easy': 12 });
});

test('joining or leaving while a tournament starts: everybody in the table has games', async ({ crowd }) => {
  const [a, b, c, d, e] = await crowd(5);
  for (let i = 0; i < 6; i++) {
    const { id } = await post(a, '/api/tournaments', { name: 'Race', minutes: 5, maxPlayers: 8 });
    for (const p of [b, c, d]) await post(p, `/api/tournaments/${id}/join`);
    await Promise.all([[a, 'start'], [e, 'join'], [d, 'leave']].map(([p, x]) => p.request.post(`/api/tournaments/${id}/${x}`, { data: {} })));
    if ((await get(a, `/api/tournaments/${id}`)).status === 'joining') await post(a, `/api/tournaments/${id}/start`);
    const t = await get(a, `/api/tournaments/${id}`), names = l => [...new Set(l)].sort();
    expect(t.status).toBe('playing');
    expect(names(t.games.flatMap(g => [g.white, g.black]))).toEqual(names(t.players));
    await post(a, `/api/tournaments/${id}/finish`);
  }
});

test.describe('wrong addresses', () => {
  test.use({ expectedProblems: [/404 for \/(openings|learn)\//] });
  test('an opening or lesson page that doesn’t exist says so', async ({ page }) => {
    for (const url of ['/openings/sicilian-defence/', '/learn/forks']) {
      expect((await page.goto(url)).status()).toBe(404);
      await expect(page.getByRole('link', { name: 'Go to CheckBlitz' })).toBeVisible();
    }
  });
});

test('the famous games are found with and without accents', async ({ page }) => {
  // The private copy has no famous games: put two on the page.
  await page.route('**/games', async r => { const got = await r.fetch(); await r.fulfill({ response: got, body: (await got.text()).replace(/<div class="list"[^>]*>|<main[^>]*>/, m => m + '<div class="list"><a href="#1">Zukértort vs Tester</a><a href="#2">Smith vs Quennevillé</a></div>') }); });
  await page.goto('/games');
  for (const q of ['Zukértort', 'zukertort tester', 'Quenneville', 'QUENNEVILLÉ']) {
    await page.locator('#filter').fill(q);
    await expect(page.locator('#shown'), q).toHaveText('1 found');
  }
});

test('analysis: a message about a bad position goes away with the next one', async ({ page }) => {
  await asGuest(page);
  await page.goto('/analysis');
  await page.locator('#fen').fill('nonsense');
  await page.locator('#fen-load').click();
  await expect(page.locator('#fen-err')).toContainText('not a legal position');
  await page.locator('#b-reset').click();
  await expect(page.locator('#fen-err')).toHaveText('');
});

test('opening quiz: no second true answer', async ({ page }) => {
  await asGuest(page);
  await page.goto('/opening-quiz');
  await page.evaluate(() => window.__quiz.setLevel('hard'));
  const bad = await page.evaluate(async () => {
    const all = await (await fetch('/data/openings.json')).json(), key = l => [0, 1].map(n => l.filter((s, i) => i % 2 === n).sort().join()).join('|');
    const names = new Map(); for (const [, name, line] of all) { const k = key(line.split(' ')); names.set(k, (names.get(k) || []).concat(name)); }
    const out = [];
    for (let i = 0; i < 400; i++) {
      const Q = await window.__quiz.make('hard');
      const also = Q.sans.flatMap((s, n) => names.get(key(Q.sans.slice(0, n + 1))) || []);
      for (const o of Q.options) if (o !== Q.answer && also.includes(o)) out.push([Q.answer, o]);
    }
    return out;
  });
  expect(bad).toEqual([]);
});

test('a lesson says that another checkmate is a checkmate', async ({ page }) => {
  await newAccount(page);
  await page.goto('/lessons?l=corner');
  await tap(page, 'g4', 'g1');
  await expect(page.locator('#status')).toContainText('That’s checkmate too!');
});
