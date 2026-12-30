// "Help train Spark!" (src/spark.js): a real choice, only games begun after a yes, and nothing about who played in the file.
import { readFileSync } from 'node:fs';
import { test, expect, newAccount, post, square, tap } from './helpers.mjs';
import { LANGUAGES } from '../src/i18n/phrases.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let no = 0;
// A lost game against a bot, as the board page sends it. The moves are different each time, so a test can find its own.
const tag = () => { const n = no++ + 16 * (process.pid % 4096), out = []; for (let i = 0, k = n; i < 4; i++, k = k >> 2) out.push(...[['g8f6', 'f6g8'], ['b8c6', 'c6b8'], ['g8h6', 'h6g8'], ['b8a6', 'a6b8']][k & 3].flatMap((m, j) => [m, j ? 'f3g1' : 'g1f3'])); return ['e2e4', ...out]; };
const game = (more = {}) => ({ key: 'spark-' + Math.random().toString(36).slice(2, 12), variant: 'standard', start_fen: START, moves: tag(), player_color: 'white', preset: 'e800', result: 'loss', termination: 'Resignation', extra: '{}', took: 0, late: 0, ...more });
const save = async (page, more) => { const g = game(more); await post(page, '/api/games', g); return g.moves.join(' '); };
const choice = async page => (await page.request.get('/api/spark')).json();
const bar = page => page.locator('#cb-notice.spark');
const file = async admin => { const r = await admin.request.get('/api/admin/spark/games'); expect(r.ok()).toBe(true); return (await r.text()).trim().split('\n').filter(Boolean).map(l => JSON.parse(l)); };

test('only games begun after a yes, against a bot, and nothing about who played', async ({ page, friend }) => {
  const name = await newAccount(page, { spark: true });
  await newAccount(friend, { admin: true });
  const before = await save(page);
  expect(await choice(page)).toEqual({ on: null, asks: true });
  await post(page, '/api/spark', { on: true });
  await page.waitForTimeout(50);
  const out = {
    before,
    'begun before the yes': await save(page, { took: 60000 }),
    'played offline before the yes': await save(page, { late: 60000 }),
    'an old page that does not say when it began': await save(page, { took: undefined }),
    'from before logging in': await save(page, { visitor: true }),
    'not against a bot': await save(page, { preset: null }),
    'another start': await save(page, { start_fen: START.replace('RNBQKBNR w', 'RNBQKBN1 w') }),
  };
  const yes = await save(page);
  const { id } = await post(page, '/api/online', { variant: 'standard', color: 'white', minutes: 0, increment: 0 });
  await post(friend, `/api/online/${id}/join`);
  const line = 'a2a4 a7a5 h2h4 h7h5 a1a3 a8a6';
  for (const [i, m] of line.split(' ').entries()) await post(i % 2 ? friend : page, `/api/online/${id}/move`, { uci: m, move: m, ply: i });
  await post(friend, `/api/online/${id}/resign`);
  await post(friend, '/api/spark', { on: true });

  const all = await file(friend), moves = all.map(g => g.moves);
  for (const [why, m] of Object.entries(out)) expect(moves, why).not.toContain(m);
  expect(moves).not.toContain(line);
  expect(all.find(g => g.moves === yes)).toEqual({ moves: yes, result: '0-1', player: 'white' }); // these three things and no more
  expect(JSON.stringify(all)).not.toContain(name);
  // The saved copy itself has nothing else either, and no order.
  expect(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8')).toContain('spark_games (id TEXT PRIMARY KEY, moves TEXT NOT NULL, result TEXT NOT NULL, player TEXT NOT NULL) WITHOUT ROWID');

  // A second yes changes nothing; a no takes everything off, and a new yes doesn't bring it back.
  await post(page, '/api/spark', { on: true });
  expect((await file(friend)).map(g => g.moves)).toContain(yes);
  await post(page, '/api/spark', { on: false });
  expect((await file(friend)).map(g => g.moves)).not.toContain(yes);
  const after = await save(page);
  await post(page, '/api/spark', { on: true });
  const now = (await file(friend)).map(g => g.moves);
  expect(now).not.toContain(yes); expect(now).not.toContain(after);
  expect((await page.request.get('/api/admin/spark/games')).status()).toBe(403);
  // Deleting the account takes its copies along.
  await page.waitForTimeout(50);
  const last = await save(page), { user } = await (await page.request.get('/api/me')).json();
  expect((await file(friend)).map(g => g.moves)).toContain(last);
  expect((await friend.request.delete('/api/admin/users/' + user.id)).ok()).toBe(true);
  expect((await file(friend)).map(g => g.moves)).not.toContain(last);
});

test('the question: after three games, not on a board, and No thanks is one tap and final', async ({ page }) => {
  await newAccount(page, { spark: true });
  const told = async () => { const { user } = await (await page.request.get('/api/me')).json(); return user.notice; };
  // Other messages go first.
  for (let n; (n = await told()) && n.id;) await post(page, '/api/notices/seen', { id: n.id });
  await save(page); await save(page);
  expect(await told()).toBe(null);
  await save(page);
  await page.goto('/board');
  await expect(page.locator('#ub-name')).not.toBeEmpty();
  await expect(bar(page)).toHaveCount(0);
  await page.goto('/other');
  await expect(bar(page)).toContainText('Can we use your games to make it smarter?');
  const [a, b] = await bar(page).getByRole('button').evaluateAll(l => l.map(x => { const s = getComputedStyle(x), r = x.getBoundingClientRect(); return [s.backgroundColor, s.color, s.fontWeight, s.fontSize, s.borderTopColor, r.height]; }));
  expect(a).toEqual(b); // neither answer stands out
  await bar(page).getByRole('button', { name: 'No thanks' }).click();
  await expect(bar(page)).toHaveCount(0);
  expect((await choice(page)).on).toBe(false);
  await page.evaluate(() => localStorage.removeItem('cb-spark-asked'));
  await page.goto('/other', { waitUntil: 'networkidle' });
  await expect(bar(page)).toHaveCount(0);
  // Changing their mind, both ways, in Settings.
  await page.goto('/settings');
  const card = page.locator('#spark');
  await expect(card).toContainText('Off. None of your games are used.');
  await card.getByRole('button').click();
  await expect(card).toContainText('On.');
  await card.getByRole('button', { name: 'Stop using my games' }).click();
  await expect(card).toContainText('Off.');
  expect((await choice(page)).on).toBe(false);
});

test('a game played on the board after a yes is on the list', async ({ page, friend }) => {
  await newAccount(page, { spark: true });
  await newAccount(friend, { admin: true });
  const count = async () => (await (await friend.request.get('/api/admin/spark')).json());
  await post(page, '/api/spark', { on: true });
  await page.goto('/board?strength=e800');
  await expect(square(page, 'e1')).toBeVisible();
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
  await page.evaluate(() => { const k = 'chess960-vs-stockfish-v1', o = 'rook-replay-settings';
    const s = JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), begunBy: localStorage.getItem('cb-owner'), startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', variant: 'standard', moves: ['f2f3', 'e7e5', 'g2g4'], player: 'black', saved: false, savedId: null, saveKey: null });
    localStorage.setItem(o, JSON.stringify({ ...JSON.parse(localStorage.getItem(o) || '{}'), autoReview: false }));
    addEventListener('pagehide', () => { localStorage.setItem(k, s); sessionStorage.removeItem('cb-board-mine'); }); });
  await page.reload();
  await expect(square(page, 'e1')).toBeVisible();
  const saved = page.waitForResponse(r => r.url().endsWith('/api/games') && r.request().method() === 'POST');
  await tap(page, 'd8', 'h4');
  expect((await saved).ok()).toBe(true);
  expect((await file(friend)).filter(g => g.moves === 'f2f3 e7e5 g2g4 d8h4' && g.result === '0-1' && g.player === 'black').length).toBeGreaterThan(0);
  expect((await count()).players).toBeGreaterThan(0);
});

test('in every language, on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await newAccount(page);
  await page.route('**/api/me', r => r.fulfill({ json: { user: { id: 1, username: 'asha', role: 'player', recovery: true, notice: { kind: 'spark' } } } }));
  await page.route('**/api/spark', r => r.fulfill({ json: { on: true, asks: true } }));
  await page.addInitScript(() => localStorage.removeItem('cb-spark-asked')); // asked afresh on every page
  for (const lang of ['en', ...Object.keys(LANGUAGES)]) {
    await page.goto('/other?lang=' + lang);
    await expect(bar(page)).toBeVisible();
    const words = ['Can we use your games', 'our own chess engine', 'Only your chess games will be used. We will not use any of your details.', 'Read more', 'No thanks'];
    for (const w of words) lang === 'en' ? await expect(bar(page)).toContainText(w) : await expect(bar(page)).not.toContainText(w);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await bar(page).getByRole('button').first().click();
    lang === 'en' ? await expect(bar(page)).toContainText('Thank you!') : await expect(bar(page)).not.toContainText('Thank you');
    await expect(bar(page).getByRole('button')).toHaveCount(1);
  }
});
