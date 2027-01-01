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

// ------------------------------------------------------------ looking something up
test('a player’s games are found under every way their name is written', async () => {
  const { playerGames } = await loadSrc('ask-coach-server.js'), g = (id, white, black, result, source = 'famous') => ({ id, source, white, black, result, year: 1990 });
  const rows = [g(1, 'Kasparov', 'Karpov', '1-0'), g(2, 'Garry Kasparov', 'Anand', '1/2-1/2'), g(3, 'Short', 'Kasparov, Garry', '1-0'), g(4, 'Viswanathan Anand', 'Topalov', '1-0'), g(5, 'Pranav Anand', 'Navara, David', '0-1', 'broadcast'),
    g(6, 'Bobby Fischer', 'Tal', '1-0'), g(7, 'Robert James Fischer', 'Byrne', '1-0')];
  const ask = name => playerGames(rows, name);
  expect(await ask('kasparov')).toMatchObject({ name: 'Garry Kasparov', n: 3, win: 1, draw: 1, loss: 1 });
  expect(await ask('Garry Kasparov')).toMatchObject({ n: 3 });
  expect((await ask('anand')).names, 'two players: choose').toEqual([{ name: 'Viswanathan Anand', n: 2 }, { name: 'Pranav Anand', n: 1 }]);
  expect(await ask('Bobby Fischer')).toMatchObject({ n: 2, win: 2 });
  expect(await ask('Nobody')).toEqual({ names: [] });
  expect(await ask('?')).toBeNull();
});

const look = async page => { await pauseChecks(page); await newAccount(page, { admin: true }); await page.goto('/coach/ask'); };
const tab = (page, name) => page.getByRole('button', { name, exact: true }).click();
const type = async (page, text) => { await page.getByLabel('Ask me anything about chess').fill(text); await page.getByRole('button', { name: 'Ask', exact: true }).click(); };
const TB = { category: 'win', dtz: 1, dtm: 21, moves: [{ uci: 'e6d6', category: 'loss', dtm: -20 }, { uci: 'e6f6', category: 'loss', dtm: -20 }, { uci: 'e6d5', category: 'draw', dtm: 0 }] };

test('looking up an opening, a player and an endgame', async ({ page }) => {
  await page.route('**/api/tablebase?*', r => r.fulfill({ json: TB }));
  await look(page);
  const box = page.locator('#l-answer');
  await tab(page, 'Openings');
  await page.getByLabel('Ask me anything about chess').fill('caro kann def'); // names come up while it is typed
  await page.getByRole('button', { name: 'Caro-Kann Defense', exact: true }).click();
  await expect(box.locator('h2')).toHaveText('Caro-Kann Defense');
  await expect(box.locator('[data-next]').first()).toContainText('d4');
  await box.locator('[data-next]').first().click();
  await expect(box).toContainText('1. e4 c6 2. d4');
  await box.getByRole('button', { name: 'One move back' }).click(); await expect(box.locator('.board')).toBeVisible();
  await box.getByRole('button', { name: 'One move back' }).click();
  await expect(box.locator('h2')).toHaveText('King’s Pawn Game'.replace('’', "'"));
  await expect(box.getByRole('link', { name: /Smith against/ })).toHaveAttribute('href', '/board?dbgame=160'); // tests/seed.sql
  await tab(page, 'Players'); await type(page, 'Show me games by Philidor');
  await expect(box).toContainText('1 game in the database: 1 won, 0 drawn, 0 lost.');
  await type(page, 'Nobody Atall');
  await expect(box).toContainText('Nobody found');

  await tab(page, 'Endgames');
  await tapAsk(page, 'Who wins?');
  await expect(box.locator('h2')).toHaveText('White wins');
  await expect(box).toContainText('checkmate in 11 moves'); await expect(box).toContainText('The best move is Kd6. Also good: Kf6.');
  await expect(box.getByRole('link')).toHaveAttribute('href', '/endgames/tablebase?fen=4k3/8/4K3/4P3/8/8/8/8_w_-_-_0_1');
  await page.locator('#l-end').selectOption('x'); await expect(box).toBeHidden();
  await tapAsk(page, 'Who wins?'); await expect(box).toContainText('Put the pieces on the board first.');
  const put = async (piece, n) => { await page.getByRole('button', { name: piece, exact: true }).click(); await page.locator(`#l-set .sq[data-n="${n}"]`).click(); };
  await put('White king', 4); await tapAsk(page, 'Who wins?'); await expect(box).toContainText('Each side needs one king.');
  await put('White king', 45); await put('Black king', 63); await put('White queen', 54);
  await tapAsk(page, 'Who wins?'); await expect(box).toContainText('That can’t happen.'); // White to move while Black is in check
  await page.locator('#l-turn').selectOption('black'); await tapAsk(page, 'Who wins?');
  await expect(box).toContainText('It is checkmate already.');
});

test('nothing is looked up during a game that counts', async ({ page, friend }) => {
  await newAccount(friend); await look(page);
  const { id } = await post(friend, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  await post(page, `/api/online/${id}/join`);
  for (const name of ['Openings', 'Players', 'Endgames']) {
    await tab(page, name); await page.locator('#l-picks button, #l-ask').first().click();
    await expect(page.locator('#l-answer')).toContainText('Finish your game first');
    await expect(page.locator('#l-answer').getByRole('link')).toHaveAttribute('href', '/play/' + id);
  }
  expect(await (await page.request.get('/api/ask-coach/search?line=e4')).json()).toEqual({ playing: '/play/' + id });
  // What the library says about an opening is help too; what a fork is stays.
  for (const [q, help] of [['What is the plan in the London System?', true], ['What is a fork?', false]]) {
    await page.fill('#q', q); await page.locator('#q-form .send').click();
    await expect(page.locator('#l-answer h2')).toHaveText(help ? 'Finish your game first' : 'The fork');
  }
  await page.locator('#views [data-view=learn]').click(); await page.locator('#l-picks button', { hasText: 'London System' }).click();
  await expect(page.locator('#l-answer')).toContainText('Finish your game first');
  await post(friend, `/api/online/${id}/resign`);
  await tab(page, 'Openings'); await tapAsk(page, 'French Defense'); await expect(page.locator('#l-answer h2')).toHaveText('French Defense');
  // A rated game against a bot in this browser.
  await page.evaluate(() => localStorage.setItem('chess960-vs-stockfish-v1', JSON.stringify({ gid: 'x', mode: 'engine', preset: 'e800', variant: 'standard', moves: ['e2e4'], odds: 'none' })));
  await tapAsk(page, 'French Defense'); await expect(page.locator('#l-answer').getByRole('link')).toHaveAttribute('href', '/board');
});

test('looking things up fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await look(page);
  for (const name of ['Openings', 'Players', 'Endgames']) {
    await tab(page, name); await page.locator('#l-picks button, #l-ask').first().click(); await expect(page.locator('#l-answer h2')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
  }
});

// ------------------------------------------------------------ typed questions
const Q = await loadSrc('coach-questions.js'), OPENINGS = JSON.parse(readFileSync(new URL('../public/data/openings.json', import.meta.url), 'utf8')), WED = new Date(2026, 11, 30);
test('typed questions about my games: what they mean, and which are refused', () => {
  const mine = q => { const x = Q.aboutMine(q, WED); return x && [x.ask, x.when, x.from, x.to].filter(Boolean).join(' '); };
  for (const [q, want] of [['How many games did I play this week?', 'many week'], ['how many games have I played', 'many'], ['How many games did I play against bots?', 'many'], ['How did I do last week?', 'results own 2026-12-20 2026-12-26'],
    ['How many games did I win in December?', 'results own 2026-12-01 2026-12-31'], ['my results in March 2025', 'results own 2025-03-01 2025-03-31'], ['how many games did I lose yesterday', 'results own 2026-12-29 2026-12-29'], ['Did I win more with White or Black?', 'results'],
    ['Can you show me my best openings?', 'best'], ['what are my worst openings this year', 'worst own 2026-01-01 2026-12-30'], ['Where do I leave the usual moves?', 'book'], ['do I blunder a lot', 'mistakes'], ['what do i keep doing wrong', 'mistakes'], ['Did I miss a won endgame?', 'endgames'], ['how do I get better at chess', 'practise']]) expect(mine(q), q).toBe(want);
  for (const q of ['Can you tell me all the possibilities in chess?', 'how many games did I win with the Caro-Kann', 'what is the best move', 'how many games did my friend play', 'hello', 'how do I play chess', 'how many games are there in chess', 'what mistakes did my opponents make', 'how many games did I not win', '', '?!']) expect(mine(q), q).toBeNull();
});
test('typed questions about openings, players and endgames', () => {
  const opening = q => { const x = Q.aboutOpening(q, OPENINGS); return x && x.line.join(' '); }, ending = q => { const x = Q.aboutEndgame(q); return x && (x.board || Q.ENDINGS[x.ending][0]); }, player = q => { const x = Q.aboutPlayer(q); return x && x.player; };
  for (const [q, want] of [['What is played in the Caro-Kann?', 'e4 c6'], ['What do people play after 1. e4 e5 2. Nf3?', 'e4 e5 Nf3'], ['sicilian defence', 'e4 c5'], ["Which master games have the King's Gambit?", 'e4 e5 f4'], ['1.d4 d5 2.c4', 'd4 d5 c4'], ['can you show me the London System', 'd4 d5 Bf4']]) expect(opening(q), q).toBe(want);
  for (const q of ['what is the best opening', 'how do I beat the French', 'who invented the Sicilian', 'after e4 e4', 'e4 pizza', 'openings', 'defense', '']) expect(opening(q), q).toBeNull();
  for (const [q, want] of [['Who wins with rook against bishop?', 'Rook against bishop'], ['king vs king and pawn', 'King and pawn against king'], ['two bishops vs king', 'Two bishops against king'], ['Who wins this position?', true]]) expect(ending(q), q).toBe(want);
  for (const q of ['who wins the world championship', 'rook', 'pizza vs king', 'queen vs pawn', 'how do I win', '']) expect(ending(q), q).toBeNull();
  for (const [q, want] of [['Show me games by Magnus Carlsen', 'magnus carlsen'], ['Bobby Fischer’s games', 'bobby fischer']]) expect(player(q), q).toBe(want);
  for (const q of ['Who is the best player?', 'Carlsen vs Nakamura', 'who won the speed chess championship', 'Can you tell me all the possibilities in chess?', '']) expect(player(q), q).toBeNull();
});
test('the examples under a refusal are understood', () => {
  const of = { mine: q => Q.aboutMine(q, WED), opening: q => Q.aboutOpening(q, OPENINGS), player: Q.aboutPlayer, endgame: Q.aboutEndgame };
  for (const [id, list] of Object.entries(Q.EXAMPLES)) for (const q of list) expect(of[id](q), q).not.toBeNull();
  for (const [name, fen] of Q.ENDINGS) expect(fen.split(' ')[0].replace(/[^a-z]/gi, '').length, name).toBeLessThanOrEqual(7);
});
test('one box finds the category of a question, and jokes when it isn’t chess', async ({ page }) => {
  await look(page);
  for (let i = 0; i < 3; i++) await save(page, ITALIAN);
  await page.reload();
  const no = page.locator('#q-no');
  await type(page, 'How many games did I win this month?');
  await expect(page.locator('#answer h2')).toHaveText('3 won, 0 drawn, 0 lost');
  await expect(page.getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true');
  await type(page, 'Who will win the football tonight? <b>'); // not chess: a joke, and something to ask
  await expect(no.locator('.said')).toBeVisible();
  await no.getByRole('button').first().click();
  await expect(no).toBeHidden();
  await type(page, 'What are my best openings?'); await expect(page.locator('#answer h2')).toHaveText('Your best openings');
  // The coach finds the right category by itself.
  await type(page, 'What is played in the Caro-Kann?');
  await expect(page.locator('#l-answer h2')).toHaveText('Caro-Kann Defense');
  await tab(page, 'Endgames'); await type(page, 'Who wins with rook against bishop?');
  await expect(page.locator('#l-answer')).toContainText('For the position on the board below.');
  await expect(page.locator('#l-end')).toHaveValue('7');
});

// ------------------------------------------------------------ champions
const NEWS = await loadSrc('chess-news.js'), C = await loadSrc('coach-champions.js'), HOUR = 3600000, NOW = Date.UTC(2027, 0, 20);
const rounds = (n, ago, more = {}) => Array.from({ length: n }, (_, i) => ({ id: 'r' + i, name: 'Round ' + (i + 1), finished: true, finishedAt: NOW - ago - (n - 1 - i) * 24 * HOUR, ...more }));
const part = (format, list, players) => ({ tour: { id: 't', name: 'Cup 2027', url: 'https://lichess.org/broadcast/cup/t', info: { format } }, rounds: list, players: players.map(([name, score, played]) => ({ name, score, played })) });
test('a winner is only told when the scores say so', () => {
  const swiss = (players, ago = 12 * HOUR, n = 9, format = '9-round Swiss') => NEWS.winnerOf([part(format, rounds(n, ago), players)], null, NOW), P = [['Lei, Tingjie', 7, 9], ['Lagno, Kateryna', 6.5, 9], ['C', 6, 9]];
  expect(swiss(P)).toMatchObject({ win: 'Tingjie Lei', score: '7/9', how: 'points' });
  expect(swiss([['A', 7, 9], ['B', 7, 9], ['C', 6, 9]])).toMatchObject({ tied: ['A', 'B'] });
  expect(swiss(P, HOUR), 'just over: it could still be corrected').toBeNull();
  expect(swiss(P, 12 * HOUR, 7), 'two rounds to go').toBeNull();
  expect(swiss([['A', 16, 9], ['B', 12, 9], ['C', 9, 9]]), 'other points than 1 and ½').toBeNull();
  expect(swiss([['A', 20, 27], ['B', 12, 27], ['C', 9, 27]]), 'a table over more than this part').toBeNull();
  expect(NEWS.winnerOf([part('9-round Swiss', [...rounds(9, 12 * HOUR), { id: 'x', name: 'Playoff', finished: true, finishedAt: NOW - 11 * HOUR }], P)], null, NOW)).toBeNull();
  expect(NEWS.winnerOf([part('9-round Swiss', [...rounds(8, 12 * HOUR), { id: 'x', name: 'Round 9' }], P)], null, NOW), 'a round is going on').toBeNull();
  expect(NEWS.winnerOf([part('16-player Knockout', rounds(4, 99 * HOUR), P)], null, NOW)).toBeNull();
  // Two pages of boards, with a part of the games on each, or all of them on both.
  const both = (a, b) => NEWS.winnerOf([part('4-round Swiss', rounds(4, 12 * HOUR), a), part('4-round Swiss', rounds(4, 12 * HOUR), b)], null, NOW);
  expect(both([['A', 1, 2], ['B', 2, 4]], [['A', 2, 2], ['C', 1, 4]])).toMatchObject({ win: 'A', score: '3/4' });
  expect(both([['A', 3, 4], ['B', 2, 4]], [['A', 3, 4], ['C', 1, 4]])).toMatchObject({ win: 'A', score: '3/4' });
  const game = (w, b, status) => ({ players: [{ name: w }, { name: b }], status }), final = games => NEWS.winnerOf([part('4-player Knockout', [{ id: 'f', name: 'Finals', finished: true, finishedAt: NOW - 12 * HOUR }], [])], { games }, NOW);
  expect(final([game('Carlsen, Magnus', 'Firouzja, Alireza', '1-0'), game('Firouzja, Alireza', 'Carlsen, Magnus', '½-½')])).toMatchObject({ win: 'Magnus Carlsen', second: 'Alireza Firouzja', score: '1.5–0.5', how: 'final' });
  expect(final([game('A', 'B', '1-0'), game('C', 'D', '1-0')]), 'the match for third place too').toBeNull();
  expect(final([game('A', 'B', '1-0'), game('B', 'A', '*')])).toBeNull();
});
test('only parts of an event with their own winner count', () => {
  const names = (group, ...tours) => NEWS.partsOf({ tour: { id: 'x', name: 'x' }, group: { name: group, tours: tours.map((name, i) => ({ id: String(i), name })) } }).map(p => `${p.name} ${p.ids}`);
  expect(names('FIDE World Rapid & Blitz Championships 2026', 'Blitz | Stage 1 | Open | Boards 1-30', 'Blitz | Stage 1 | Women', 'Blitz | Stage 2 | Open', 'Rapid | Open | Boards 1-30', 'Rapid | Open | Boards 31+', 'Rapid | Women'))
    .toEqual(['FIDE World Rapid & Blitz Championships 2026 | Blitz | Open 2', 'FIDE World Rapid & Blitz Championships 2026 | Rapid | Open 3,4', 'FIDE World Rapid & Blitz Championships 2026 | Rapid | Women 5']);
  expect(names('Speed Chess Championship 2026', 'Finals', 'Semifinals', 'Round of 16')).toEqual(['Speed Chess Championship 2026 0']);
  expect(names('46th FIDE Chess Olympiad 2026', 'Open')).toEqual([]);
});
test('new results are read by themselves, and stay when Lichess can’t be reached', async () => {
  const rows = new Map(), run = (sql, a) => { if (/^INSERT/.test(sql)) rows.set(a[0], { id: a[0], data: a[1], ended: a[2], fetched: a[3] }); return { results: [...rows.values()].filter(r => (/seen:/.test(sql) ? r.id.startsWith('seen:') : r.data)) }; };
  const env = { DB: { prepare: sql => ({ bind: (...a) => ({ run: async () => run(sql, a) }), run: async () => {}, all: async () => run(sql, []) }) } };
  const t = part('9-round Swiss', rounds(9, 12 * HOUR), [['Zhu, Chen', 7, 9], ['B', 6, 9], ['C', 5, 9]]), tour = { ...t.tour, tier: 5, dates: [NOW - 12 * HOUR] }, real = globalThis.fetch; let calls = 0, down = false;
  globalThis.fetch = async url => { calls++; const p = new URL(url).pathname; return down ? { ok: false, status: 503 } : { ok: true, json: async () => (p.endsWith('/top') ? { active: [], past: { currentPageResults: [{ tour }, { tour: { ...tour, id: 'small', name: 'Village Open', tier: 3 } }] } } : p.endsWith('/players') ? t.players : { tour, rounds: t.rounds }) }; };
  try {
    expect(await NEWS.updateNews(env, {}, NOW)).toBe(1);
    expect(calls).toBe(3);
    expect(await NEWS.newsList(env)).toMatchObject([{ name: 'Cup 2027', win: 'Chen Zhu', fetched: NOW }]);
    down = true; await expect(NEWS.updateNews(env, {}, NOW + HOUR)).rejects.toThrow('503');
    expect(await NEWS.newsList(env)).toHaveLength(1);
  } finally { globalThis.fetch = real; }
});
test('typed questions about champions', () => {
  const event = (name, win) => ({ id: name, name, win, second: 'B', score: '8–5', how: 'final', ended: NOW, fetched: NOW, url: 'https://lichess.org/broadcast/x/y' });
  const known = C.champions([event('Chess.com Speed Chess Championship 2026', 'New Winner'), event('Junior Speed Chess Championship 2026', 'A Junior')]);
  const ask = q => { const r = C.aboutChampion(q, known, WED); return r && (r.latest ? 'latest' : r.series ? `${r.series.id} ${r.year || r.series.wins[0].who}` : r.events.map(e => e.win).join()); };
  for (const [q, want] of [['Who won the speed blitz chess championships', 'speed New Winner'], ['who won the speed chess championship last year', 'speed 2025'], ["Who won the women's world championship in 2016?", 'women-world 2016'], ['Who is the world champion?', 'world Javokhir Sindarov'], ['who won the world cup', 'cup Javokhir Sindarov'], ['who won the esports world cup', 'Magnus Carlsen'], ['who won the junior speed chess championship', 'A Junior'], ['What are the latest results?', 'latest']]) expect(ask(q), q).toBe(want);
  for (const q of ['who is the best player', 'who won the football world cup', 'who won my last game', 'who will win the world championship', 'who won', 'who lost the world championship', 'how did the world champion win', 'youngest world champion', 'Can you tell me all the possibilities in chess?', '']) expect(ask(q), q).toBeNull();
  for (const q of C.CHAMPION_EXAMPLES) expect(ask(q), q).not.toBeNull();
  for (const s of known.series) { expect(new Set(s.wins.map(w => w.year)).size, s.id).toBe(s.wins.length); expect(s.wins.every(w => w.who.length > 3), s.id).toBe(true); }
});
test('champions on the page, with where each answer is from', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await look(page); await tab(page, 'Champions');
  const box = page.locator('#l-answer');
  await type(page, 'Who won the Speed Chess Championship?');
  await expect(box.locator('h2')).toHaveText('Magnus Carlsen'); await expect(box).toContainText('beat Alireza Firouzja 15–12 in the final');
  await expect(box.getByRole('link', { name: 'Lichess’s broadcast' })).toHaveAttribute('href', /^https:\/\/lichess\.org\/broadcast\//);
  await type(page, 'Who was the world champion in 1972?'); await expect(box.locator('h2')).toHaveText('Bobby Fischer'); await expect(box).toContainText('checked on 30 December 2026');
  await type(page, 'Who won the world championship in 1999?'); await expect(box.locator('h2')).toHaveText('Blitz Echo doesn’t know');
  await type(page, 'Who will win next?'); await expect(page.locator('#q-no .said, #q-no h2')).toBeVisible();
  await page.getByRole('button', { name: 'Latest results', exact: true }).click(); await expect(box.locator('.item')).toHaveCount(6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

// ------------------------------------------------------------ the player's own moves
const M = await loadSrc('coach-moves.js');
test('typed questions about my own moves, in many wordings', () => {
  const names = { openings: OPENINGS, opponents: ['Rishi', 'Stockfish 800'] };
  const ask = q => { const x = Q.aboutMine(q, WED, names); return x && [x.ask, (x.kinds || []).join('+'), x.act, x.man, x.when, x.from, x.only && Object.entries(x.only).filter(([k]) => k !== 'called').map(([k, v]) => k + '=' + v).join(' ')].filter(Boolean).join(' '); };
  for (const k of Object.keys(M.LABELS)) expect(ask(`How many ${M.labelWords(k, 2)} did I make?`), k).toBe('label ' + k); // every label the site has
  for (const [q, want] of [['how many speculative moves did I make', 'label speculative'], ['how many speculitive moves did I do this month', 'label speculative month'], ['show me my brilliant moves', 'label brilliant'], ['how many mistakes and blunders did I make as white', 'label mistake+blunder color=white'],
    ['how many blunders did I make in my last 10 games', 'label blunder last=10'], ['how often do I blunder', 'label blunder'], ['did I ever miss a win', 'label miss'], ['how many blunders did I make in the Italian game', 'label blunder open=italian'], ['how good are my moves', 'moves'], ['what moves did I do in my games', 'moves'], ['how accurate am I', 'moves'],
    ['how many times did I castle', 'did castle'], ['how many queens did I lose', 'did lost q'], ['how many pieces did I capture', 'did take'], ['how many checks did I give this week', 'did check week'], ['which piece do I move the most', 'did moved'], ['did I ever play en passant', 'did passant'], ['how many moves did I make', 'did moves'],
    ['show me my last game', 'last last=1'], ['did I win my last game', 'last last=1'], ['how did I do in my last ten games', 'results last=10'], ['how did I do against Rishi', 'results against=rishi'], ['what is my score against stockfish 800', 'results against=stockfish,800'], ['how many games did I win with the Sicilian as Black', 'results color=black open=sicilian'],
    ['what is my longest winning streak', 'streak'], ['what was my longest game', 'long'], ['how many games did I win by checkmate', 'ends'], ['how often did I lose on time', 'ends'], ['who do I play most', 'who'], ['what was my best win', 'bestwin'], ['how many blitz games did I win', 'results speed=blitz'], ['how many atomic games did I play', 'many variant=atomic'],
    ['what time control do I play most', 'speeds'], ['what is my usual first move', 'first'], ['what openings do I play most', 'openings'], ['when did I start playing', 'started'], ['what is my rating', 'rating'], ['how many puzzles did I solve', 'puzzles'], ['what mistakes do I repeat', 'mistakes'], ['how do I stop blundering', 'practise'], ['am I better with white or black', 'results']]) expect(ask(q), q).toBe(want);
  for (const q of ['how do I castle', 'how do I find brilliant moves', 'what is a brilliant move', 'what is the best move', 'how many blunders did my opponent make', 'how many brilliant moves did Magnus Carlsen play', 'how do I beat Rishi', 'how do I win with the Caro-Kann', 'how many legal moves are there', 'how many moves can I make', 'how do I checkmate', 'who is the best player', 'how many pizzas did I eat', 'Can you tell me all the possibilities in chess?', 'game', 'my']) expect(ask(q), q).toBeNull();
});
test('castling, captures, checks and promotions are counted for the player only', () => {
  const f = (moves, color, from) => M.facts({ moves, color, from });
  // 1. e4 d5 2. exd5 Nf6 3. Nf3 Nxd5 4. Bb5+ c6 5. O-O (both ways a castling can be written)
  for (const castle of ['e1g1', 'e1h1']) expect(f(`e2e4 d7d5 e4d5 g8f6 g1f3 f6d5 f1b5 c7c6 ${castle}`, 'white')).toMatchObject({ moves: 5, castle: 1, long: 0, check: 1, takes: { p: 1 }, lost: { p: 1 }, moved: { p: 2, n: 1, b: 1, k: 1 } });
  expect(f('e2e4 a7a6 e4e5 d7d5 e5d6', 'white')).toMatchObject({ passant: 1, takes: { p: 1 } });
  expect(f('e2e4 a7a6 e4e5 d7d5 e5d6', 'black')).toMatchObject({ moves: 2, passant: 0, lost: { p: 1 }, takes: { p: 0 } });
  expect(f('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8q', 'white')).toMatchObject({ promote: 1, takes: { p: 2, b: 1, r: 1 } });
  expect(f('e2e4 d7d5 e4d5', 'white', 2), 'the start belongs to another saved game').toMatchObject({ moves: 1, takes: { p: 1 } });
  expect(M.addFacts([f('e2e4', 'white'), f('e2e4 e2e4', 'white')])).toMatchObject({ games: 1, moves: 1 });
});
test('streaks, first moves and speeds', () => {
  const g = (id, result, more) => ({ id, t: id, result, color: 'white', ...more });
  expect(M.streaks([g(5, 'win'), g(1, 'win'), g(2, 'win'), g(3, 'draw'), g(4, 'loss')])).toMatchObject({ win: { best: 2, now: 1 }, safe: { best: 3, now: 1 }, loss: { best: 1, now: 0 } });
  expect(['1+0', '3+2', '10+0', '30+20', 'x', null].map(M.speed)).toEqual(['bullet', 'blitz', 'rapid', 'classical', null, null]);
  expect(M.firstMoves([g(1, 'win', { opens: true, s: ['e4', 'e5'] }), g(2, 'win', { opens: true, color: 'black', s: ['e4', 'c5'] })], x => x.s)).toEqual({ white: { n: 1, moves: [{ san: 'e4', n: 1 }] }, black: [{ after: 'e4', n: 1, moves: [{ san: 'c5', n: 1 }] }] });
});
test('without Pro the numbers of brilliant and speculative moves stay on the server', async () => {
  const { coachGames } = await loadSrc('ask-coach-server.js'), row = { id: 1, created_at: 1, variant: 'standard', start_fen: START, moves: 'e2e4', player_color: 'white', ply_count: 1, brilliant: 2, great: 1, counts: '{"brilliant":2,"great":1,"speculative":3,"best":4,"miss":0}' };
  const env = { DB: { prepare: () => ({ run: async () => {}, bind: () => ({ all: async () => ({ results: [row, { ...row, id: 2, counts: null }, { ...row, id: 3, brilliant: null }] }) }) }) } };
  expect((await coachGames(env, { id: 1 }, true)).games.map(g => g.lab)).toEqual([{ great: 1, brilliant: 2, speculative: 3, best: 4, all: 1 }, { great: 1, brilliant: 2 }, undefined]);
  const free = await coachGames(env, { id: 1 }, false);
  expect(free.locked).toBe(true); expect(free.games.map(g => g.lab)).toEqual([{ great: 1, best: 4, all: 1 }, { great: 1 }, undefined]);
});
test('the coach counts the player’s own moves and opens the games', async ({ page }) => {
  await look(page);
  const ids = []; for (const m of [ITALIAN + ' e1g1 e8g8', LONDON, ITALIAN]) ids.push((await save(page, m)).id);
  await page.reload();
  const box = page.locator('#answer');
  await type(page, 'How many speculative moves did I make?');
  await expect(box.locator('h2')).toHaveText('Review your games first');
  await expect(box.getByRole('link', { name: 'Review your latest game' })).toHaveAttribute('href', '/board?review=' + ids[2]);
  await post(page, '/api/reviewed', { id: ids[0], brilliant: 0, great: 0, counts: { speculative: 2, best: 2, blunder: 1 } });
  await post(page, '/api/reviewed', { id: ids[1], brilliant: 0, great: 0, counts: { best: 4 } });
  await page.reload();
  await type(page, 'How many speculative moves did I make?');
  await expect(box.locator('h2')).toHaveText('2 speculative moves');
  await expect(box).toContainText('From 2 reviewed games of 3. The others haven’t been reviewed yet, so there may be more.');
  await expect(box.locator('.games a')).toHaveCount(1); await expect(box.locator('.games a')).toHaveAttribute('href', `/board?review=${ids[0]}&show=speculative`);
  await type(page, 'how many blunders did I make in my last 2 games'); await expect(box.locator('h2')).toHaveText('0 blunders'); await expect(box).toContainText('Only your last 2 games.');
  await tapAsk(page, 'How good were my moves?'); await expect(box.locator('h2')).toHaveText('6 good moves, 1 bad'); await expect(box).not.toContainText('Only your');
  await box.getByRole('button', { name: /^Best/ }).click(); await expect(box.locator('h2')).toHaveText('6 best moves');
  await page.waitForTimeout(450); // in Safari this button is then where the last one was, and a second tap within 0.4 seconds counts as a double tap (src/second-tap.js)
  await tapAsk(page, 'How often did I castle, capture or check?'); await expect(box).toContainText('You castled 1 time');
  await type(page, 'how many pieces did I capture'); await expect(box.locator('h2')).toHaveText('You made 0 captures');
  await tapAsk(page, 'What happened in my last games?'); await expect(box.locator('h2')).toHaveText('Won against Stockfish 800'); await expect(box.locator('.games li')).toHaveCount(2);
  for (const [q, h] of [['what is my longest winning streak', '3 wins in a row'], ['how many games did I win with the Italian game', '2 won, 0 drawn, 0 lost'], ['who do I play most', 'You played Stockfish 800 the most'], ['what was my longest game', 'How long your games are'], ['how many games did I win by resignation', 'How your games ended'],
    ['what is my usual first move', 'You mostly start with e4'], ['what openings do I play most', 'The openings you play most'], ['what time control do I play most', 'Mostly without a clock'], ['what was my best win', 'Your strongest win: Stockfish 800'], ['how many atomic games did I win', 'No games like that'], ['when did I start playing', /20\d\d|December|January/], ['what is my rating', 'Your rating is on Stats']]) {
    await type(page, q); await expect(page.locator('#q-no'), q).toBeHidden(); await expect(box.locator('h2'), q).toHaveText(h);
  }
  await page.setViewportSize({ width: 360, height: 640 }); await tapAsk(page, 'How good were my moves?');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
