// Ask your coach (/coach/ask): answers counted from the player's own saved games. It is only for testers so far (src/beta-updates.js), so an
// admin asks here; tests/beta.spec.mjs has who gets in.
import { readFileSync } from 'node:fs';
import { test, expect, newAccount, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const core = await loadSrc('ask-coach-core.js'), { endgameMiss, checkGame, replay } = await loadSrc('coach-check.js');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ITALIAN = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6', LONDON = 'd2d4 d7d5 c1f4 g8f6 e2e3 e7e6 g1f3 c7c5 c2c3 b8c6';
const save = (page, moves, more = {}) => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: moves.split(' '), player_color: 'white', preset: 'e800', result: 'win', termination: 'Resignation', extra: '{}', ...more });
const tapAsk = (page, name) => page.getByRole('button', { name }).click();
const pauseChecks = page => page.addInitScript(() => localStorage.setItem('cb-coach-paused', '1'));

test('periods follow the calendar, and a game on the last day counts', () => {
  const now = new Date(2026, 11, 30, 15); // a Wednesday
  expect(new Date(core.period('week', now).from)).toEqual(new Date(2026, 11, 27));
  expect(new Date(core.period('month', now).from)).toEqual(new Date(2026, 11, 1));
  const own = core.period('own', now, { from: '2026-12-01', to: '2026-12-05' }), at = (...d) => ({ t: new Date(2026, 11, ...d).getTime() });
  expect(core.inPeriod([at(1), at(5, 23, 59), at(6)], own)).toHaveLength(2);
  expect(core.inPeriod([at(1), at(6)], core.period('own', now, {}))).toHaveLength(2);
});

test('a mistake is repeated in three different games, after twenty checked ones', () => {
  const game = (i, m) => ({ id: i, t: i, can: true, check: { m, tb: null } });
  const list = Array.from({ length: 19 }, (_, i) => game(i, i < 3 ? [[8, 'loose'], [12, 'loose']] : i < 5 ? [[4, 'let-mate']] : []));
  expect(core.repeated(list)).toMatchObject({ checked: 19, enough: false, found: [] });
  const r = core.repeated([...list, game(19, [])]);
  expect(r.found.map(x => [x.kind, x.n, x.latest.id])).toEqual([['loose', 3, 2]]);
  expect(core.repeated([...list, ...Array.from({ length: 21 }, (_, i) => game(30 + i, []))]).found, 'three in forty is no habit').toEqual([]);
});

test('every kind of mistake leads to practice that exists', () => {
  const themes = readFileSync(new URL('../src/puzzles.js', import.meta.url), 'utf8').match(/const THEMES = \[[^]*?\n\];/)[0], lessons = JSON.parse(readFileSync(new URL('../src/lesson-data.json', import.meta.url), 'utf8')).map(l => l.id);
  for (const [kind, k] of Object.entries(core.KINDS)) for (const [href] of k.go) {
    const u = new URL(href, 'https://x');
    if (u.searchParams.get('theme')) expect(themes, kind).toContain(`['${u.searchParams.get('theme')}'`);
    if (u.pathname === '/lessons') expect(lessons, kind).toContain(u.searchParams.get('l'));
  }
});

test('openings need three games, and White and Black are counted apart', () => {
  const g = (o, color, result) => ({ o, color, result, opens: true }), many = (n, ...a) => Array.from({ length: n }, () => g(...a));
  const r = core.openings([...many(3, 'Italian Game: Giuoco Piano', 'white', 'win'), ...many(2, 'Italian Game', 'black', 'loss'), ...many(4, 'French Defense, Main Line', 'black', 'loss')], x => x.o);
  expect(r.best.map(o => [o.name, o.color, o.pct])).toEqual([['Italian Game', 'white', 100]]);
  expect(r.worst.map(o => [o.name, o.n, o.pct])).toEqual([['French Defense', 4, 0]]);
});

test('where the player leaves the usual moves', () => {
  const book = { maxPly: 16, pos: { '': 'e4:900 d4:100', e4: 'e5:900 c5:100', 'e4 e5': 'Nf3:990 f3:10' } }, game = (id, color, line) => ({ id, color, opens: true, line });
  const r = core.leaves([game(1, 'white', ['e4', 'e5', 'f3']), game(2, 'white', ['e4', 'e5', 'f3']), game(3, 'white', ['e4', 'h5']), game(4, 'black', ['e4', 'e5', 'f3'])], g => g.line, book);
  expect(r.found).toHaveLength(1);
  expect(r.found[0]).toMatchObject({ line: ['e4', 'e5'], played: 'f3', games: [{ id: 1 }, { id: 2 }], usual: [{ san: 'Nf3', share: 0.99 }] });
});

test('the tablebase finds the move that gave a win away, with few questions', async () => {
  // White's king walks up and down for 30 moves; at move 17 the win is gone.
  const moves = Array.from({ length: 60 }, (_, i) => (i % 2 ? (i % 4 === 1 ? 'e8d8' : 'd8e8') : i % 4 === 0 ? 'e1d1' : 'd1e1'));
  const R = { ...replay('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', moves), player: 'white', results: moves.map(() => ({ w: 90 })) };
  const lostAt = 32; let asked = 0;
  const ask = async fen => {
    asked++; const i = R.positions.findIndex((p, k) => k === asking); const win = i <= lostAt;
    return { category: win ? 'win' : 'draw', moves: [{ uci: R.history[i].uci, category: i < lostAt ? 'loss' : 'draw' }] };
  };
  let asking = 0; // the same few squares come back, so the test says which move is meant
  const positions = R.positions.map((p, i) => new Proxy(p, { get: (t, k) => { if (k === 'toSetup') asking = i; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } }));
  expect(await endgameMiss({ ...R, positions }, ask)).toMatchObject({ at: lostAt, had: 'win', got: 'draw' });
  expect(asked).toBeLessThanOrEqual(8);
  expect(await endgameMiss({ ...R, positions }, async () => { throw new Error('busy'); })).toBe('later');
  expect(await endgameMiss({ ...replay(START, ['e2e4', 'e7e5']), player: 'white', results: [] }, ask), 'too many pieces').toBeNull();
});

test('a famous game that begins the same way', async ({ page }) => {
  const { famousLike } = await loadSrc('ask-coach-server.js'), rows = [{ id: 1, moves: 'e4 e5 Nf3 Nc6 Bb5 a6' }, { id: 2, moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4' }], DB = { prepare: () => ({ bind: () => ({ all: async () => ({ results: rows }) }) }) };
  expect(await famousLike({ DB }, 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3')).toMatchObject({ id: 2, plies: 6 });
  expect(await famousLike({ DB }, "e4 e5' OR 1=1")).toBeNull();
  await pauseChecks(page);
  await newAccount(page, { admin: true });
  for (let i = 0; i < 3; i++) await save(page, ITALIAN);
  expect(await (await page.request.get('/api/ask-coach/famous?line=e4+e5+Nf3+Nc6+Bc4')).json()).toHaveProperty('game');
  await page.route('**/api/ask-coach/famous?*', r => r.fulfill({ json: { game: { id: 7, white: 'Evans, William', black: 'McDonnell, Alexander', year: 1829, plies: 6 } } }));
  await page.goto('/coach/ask');
  await tapAsk(page, 'What are my best openings?');
  await expect(page.getByRole('link', { name: 'William Evans against Alexander McDonnell, 1829' })).toHaveAttribute('href', '/board?dbgame=7');
});

test('questions about games, results and openings', async ({ page }) => {
  await pauseChecks(page);
  await newAccount(page, { admin: true });
  await page.goto('/coach/ask');
  await tapAsk(page, 'How did I do?');
  await expect(page.locator('#answer')).toContainText('Not enough games yet');
  for (let i = 0; i < 3; i++) await save(page, ITALIAN);
  for (let i = 0; i < 3; i++) await save(page, LONDON, { result: 'loss', preset: 'e1200' });
  await save(page, 'e2e4 e7e5', { variant: 'atomic', result: 'draw' });
  await save(page, ITALIAN, { result: 'win', extra: '{"fix":true}' }); // counted, but not for the openings
  await page.reload();
  await tapAsk(page, 'How many games did I play?');
  await expect(page.locator('#answer')).toContainText('8 games');
  await expect(page.locator('#answer')).toContainText('7 games of normal chess, 1 of other kinds');
  await tapAsk(page, 'How did I do?');
  await expect(page.locator('#answer h2')).toHaveText('4 won, 1 drawn, 3 lost');
  await expect(page.locator('#answer')).toContainText('Your strongest win without help: Stockfish 800');
  await tapAsk(page, 'What are my best openings?');
  await expect(page.locator('#answer')).toContainText('Italian Game with White');
  await expect(page.locator('#answer')).toContainText('3 games: 3 won');
  await tapAsk(page, 'What are my worst openings?');
  await expect(page.locator('#answer .item')).toHaveCount(1);
  await expect(page.locator('#answer .item')).toContainText('0 won, 0 drawn, 3 lost');
  await tapAsk(page, 'Where do I leave the usual moves?');
  await expect(page.locator('#answer h2')).toHaveText(/Nowhere twice|Where you play something else/);
  await tapAsk(page, 'What mistakes do I repeat?');
  await expect(page.locator('#answer')).toContainText('needs 20 games of normal chess. You have 6.');
  await tapAsk(page, 'My dates');
  await page.locator('#own-to').fill('2020-01-01');
  await expect(page.locator('#answer')).toContainText('You have no saved games on these dates');
});

test('checks are kept, wrong ones and those of other players are refused', async ({ page, friend }) => {
  await pauseChecks(page);
  await newAccount(page, { admin: true });
  const ids = []; for (let i = 0; i < 20; i++) ids.push((await save(page, ITALIAN)).id);
  const fen = '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1', check = data => page.request.post('/api/ask-coach/check', { data });
  for (const bad of [{ m: [[8, 'nonsense']], tb: null }, { m: [[99, 'loose']], tb: null }, { m: [], tb: { at: 2, had: 'draw', got: 'win', fen } }, { m: [], tb: { at: 2, had: 'win', got: 'draw', fen: '<b>' } }]) expect((await check({ id: ids[0], ...bad })).status()).toBe(400);
  await newAccount(friend, { admin: true });
  expect((await friend.request.post('/api/ask-coach/check', { data: { id: ids[0], m: [], tb: null } })).status()).toBe(400);
  for (const [i, id] of ids.entries()) expect((await check({ id, m: i < 4 ? [[8, 'into-fork']] : [], tb: i ? null : { at: 8, had: 'win', got: 'draw', fen } })).ok()).toBe(true);
  await page.goto('/coach/ask');
  await tapAsk(page, 'What should I practise?');
  await expect(page.locator('#answer')).toContainText('Walking into forks');
  await expect(page.locator('#answer')).toContainText('In 4 of 20 games');
  await expect(page.getByRole('link', { name: 'Solve puzzles with forks' })).toHaveAttribute('href', '/puzzles?mode=themes&theme=fork');
  await tapAsk(page, 'Did I miss a won endgame?');
  await expect(page.getByRole('link', { name: 'Find the right move' })).toHaveAttribute('href', '/endgames/tablebase?fen=8/8/8/4k3/8/8/4P3/4K3_w_-_-_0_1');
  await expect(page.locator('#work')).toBeHidden();
});

test('Stockfish checks a game on the page, and a review on the board counts too', async ({ page }) => {
  test.setTimeout(150_000);
  await newAccount(page, { admin: true });
  // White leaves the queen to be taken on move 5.
  await save(page, 'e2e4 e7e5 d1h5 b8c6 f1c4 g7g6 h5f3 g8f6 f3f6 d8f6 a2a3 a7a6', { result: 'loss' });
  await page.goto('/coach/ask');
  await expect(page.locator('#work')).toContainText('0 games checked, 1 to go');
  await expect(page.locator('#work')).toBeHidden({ timeout: 60_000 });
  const games = async () => (await (await page.request.get('/api/ask-coach')).json()).games;
  expect((await games())[0].check).toEqual({ m: [[8, 'loose']], tb: null });
  // The next game is reviewed on the board.
  const { id } = await save(page, 'e2e4 e7e5 d1h5 b8c6 f1c4 g7g6 h5f3 g8f6 f3f6 d8f6 b2b3 a7a6', { result: 'loss' });
  const kept = page.waitForResponse(r => r.url().endsWith('/api/ask-coach/check'), { timeout: 90_000 });
  await page.goto('/board?review=' + id);
  expect((await kept).ok()).toBe(true);
  expect((await games())[0].check.m).toContainEqual([8, 'loose']);
});

test('a game that arrives late keeps its own day for the coach only', async ({ page }) => {
  await pauseChecks(page);
  await newAccount(page, { admin: true });
  const { id } = await save(page, ITALIAN, { late: 3 * 86400000 });
  const [g] = (await (await page.request.get('/api/ask-coach')).json()).games;
  expect(Math.abs(Date.now() - 3 * 86400000 - g.t)).toBeLessThan(60000);
  expect(Date.now() - (await (await page.request.get('/api/games/' + id)).json()).game.created_at).toBeLessThan(60000);
});

for (const [w, h] of [[1280, 800], [360, 640]]) test(`the page fits a ${w} x ${h} screen`, async ({ page }) => {
  await pauseChecks(page);
  await page.setViewportSize({ width: w, height: h });
  await newAccount(page, { admin: true });
  for (let i = 0; i < 3; i++) await save(page, ITALIAN);
  await page.goto('/coach/ask');
  for (const b of await page.locator('#asks button').all()) {
    await b.click(); await expect(page.locator('#answer h2')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
