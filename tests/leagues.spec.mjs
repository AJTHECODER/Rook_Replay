// Season leagues: how points are counted, and what happens when a month ends.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import { test, expect, newAccount, post } from './helpers.mjs';
import { closeSeasons, ensureLeagueTables, leagueOf, leaguePage, season, seasonAt } from '../src/leagues.js';

const DEC = season('2026-12'), JAN = season('2027-01'), FEB = season('2027-02'), DAY = 86400000;

test('seasons are calendar months in India time', () => {
  expect(new Date(DEC.start).toISOString()).toBe('2026-11-30T18:30:00.000Z');
  expect(DEC).toMatchObject({ end: JAN.start, name: 'December 2026', lastDay: '31 December', nextStart: '1 January', next: '2027-01' });
  expect(FEB.lastDay).toBe('28 February');
  expect(seasonAt(JAN.start - 1).key).toBe('2026-12');
  expect(seasonAt(JAN.start).key).toBe('2027-01');
});

test('points, places, moving up and past seasons', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'no browser needed, so once is enough');
  // An empty database in memory, of the same kind as the site's.
  const local = await getPlatformProxy({ configPath: fileURLToPath(new URL('../wrangler.jsonc', import.meta.url)), persist: false, remoteBindings: false });
  try {
    const env = { DB: local.env.DB };
    const sql = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '');
    await env.DB.batch(sql.split(';').filter(s => s.trim()).map(s => env.DB.prepare(s)));
    await ensureLeagueTables(env);
    const ids = {};
    for (const [name, role] of [['asha', 'player'], ['ben', 'player'], ['chen', 'player'], ['boss', 'admin'], ['idle', 'player']]) {
      ids[name] = (await env.DB.prepare("INSERT INTO users (username, password_hash, password_salt, role, created_at) VALUES (?, '', '', ?, 0)").bind(name, role).run()).meta.last_row_id;
    }
    const games = (who, n, result, t, ply = 40) => env.DB.batch(Array.from({ length: n }, () => env.DB.prepare(
      "INSERT INTO games (user_id, variant, start_fen, moves, player_color, result, ply_count, created_at) VALUES (?, 'standard', '', '', 'white', ?, ?, ?)").bind(ids[who], result, ply, t)));
    const puzzles = (who, n, ok, t) => env.DB.batch(Array.from({ length: n }, (_, i) => env.DB.prepare(
      'INSERT INTO puzzle_attempts (user_id, puzzle_id, ok, created_at) VALUES (?, ?, ?, ?)').bind(ids[who], 'p' + i, ok, t)));
    const view = (who, t) => leaguePage(env, who && { id: ids[who], username: who, role: who === 'boss' ? 'admin' : 'player' }, t);
    const notices = async () => (await env.DB.prepare('SELECT u.username, n.title FROM notices n JOIN users u ON u.id = n.user_id ORDER BY n.id').all()).results.map(n => `${n.username}: ${n.title}`);

    // One day: the best 5 games count (4 wins and a draw, not the losses), 10 of 12 puzzles, and the daily puzzle.
    const noon = DEC.start + DAY / 2;
    await games('asha', 3, 'loss', noon); await games('asha', 1, 'draw', noon); await games('asha', 4, 'win', noon);
    await games('asha', 1, 'win', noon + DAY, 9); // too short to count
    await puzzles('asha', 12, 1, noon); await puzzles('asha', 5, 0, noon + DAY);
    await env.DB.prepare('INSERT INTO daily_puzzle (user_id, day, t) VALUES (?, ?, ?)').bind(ids.asha, '2026-12-01', noon).run();
    expect((await view('asha', noon)).me).toMatchObject({ league: 0, name: 'Bronze', games: 23, puzzles: 10, daily: 3, points: 36, place: 1 });

    // The first and last moments of the month belong to it; the moments around them don't.
    await games('ben', 1, 'win', DEC.start - 1); await games('ben', 1, 'win', DEC.start); await games('ben', 1, 'win', DEC.end - 1); await games('ben', 1, 'win', DEC.end);
    expect((await view('ben', noon)).me.points).toBe(10);

    // Asha reaches 100, Chen ties with Ben, and the admin has points but no place.
    for (let d = 2; d < 5; d++) await games('asha', 9, 'win', noon + d * DAY);
    await games('chen', 2, 'win', noon);
    for (let d = 0; d < 4; d++) await games('boss', 5, 'win', noon + d * DAY);
    const dec = await view('asha', noon);
    expect(dec.me.points).toBe(111);
    expect(dec.table.map(r => [r.place, r.username, r.points])).toEqual([[1, 'asha', 111], [2, 'ben', 10], [2, 'chen', 10]]);
    expect(dec.me.league, 'moving up waits for the end of the month').toBe(0);
    expect((await view('boss', noon)).me).toMatchObject({ points: 100, place: null, unranked: true });
    expect((await view('idle', noon)).me).toMatchObject({ points: 0, league: 0 });
    expect((await view(null, noon)).me).toBe(null);

    // January: two visitors at once close December, and it is written once.
    const [jan] = await Promise.all([view('asha', JAN.start + 1), view('ben', JAN.start + 1)]);
    expect(jan.me).toMatchObject({ league: 1, name: 'Silver', points: 0 });
    expect(jan.me.past).toEqual([{ season: 'December 2026', league: 0, points: 111, place: 1, reached: true }]);
    expect(jan.last).toMatchObject({ name: 'December 2026', top: [{ username: 'asha' }, { username: 'ben' }, { username: 'chen' }] });
    expect(jan.table).toMatchObject([{ username: 'ben', points: 5, league: 0 }]);
    expect((await notices()).sort()).toEqual(['asha: You won the silver knight and moved up to Silver!', 'boss: You won the silver knight and moved up to Silver!']);

    // 111 points would not be enough in Silver, and nobody moves down. Then Gold, then a gold star. Months nobody visited are closed too.
    for (let d = 0; d < 5; d++) await games('asha', 5, 'win', JAN.start + d * DAY);
    for (let d = 0; d < 8; d++) await games('asha', 5, 'win', FEB.start + d * DAY);
    const MAR = season('2027-03');
    for (let d = 0; d < 12; d++) await games('asha', 5, 'win', MAR.start + d * DAY);
    await closeSeasons(env, season('2027-05').start);
    const end = await leagueOf(env, ids.asha);
    expect(end).toMatchObject({ league: 2, name: 'Gold', stars: 1 });
    expect(end.past.map(p => [p.season, p.league, p.points, p.reached])).toEqual([['March 2027', 2, 300, true], ['February 2027', 1, 200, true], ['January 2027', 1, 125, false], ['December 2026', 0, 111, true]]);
    expect((await notices()).slice(2)).toEqual(['asha: You won the gold queen and moved up to Gold!', 'asha: You earned a gold star in the Gold league!']);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM league_seasons').first()).n).toBe(5);
  } finally { await local.dispose(); }
});

test('a finished game earns points on the leagues page', async ({ page }) => {
  const name = await newAccount(page);
  await page.goto('/leagues');
  await expect(page.locator('.pts')).toHaveText('0 of 100 points');
  await post(page, '/api/games', { variant: 'standard', result: 'win', player_color: 'white', start_fen: 'x', moves: Array(20).fill('e2e4') });
  await page.reload();
  await expect(page.locator('.pts')).toHaveText('5 of 100 points');
  await expect(page.locator('tr.me')).toContainText(name);
  await expect(page.locator('.shelf li')).toHaveText([/Bronze\s*You are here/, /Silver\s*95 points to go/, /Gold\s*After Silver/]);
  await expect.poll(() => page.locator('.shelf img').evaluateAll(all => all.every(i => i.naturalWidth > 0)), { message: 'trophy pictures load' }).toBe(true);
  await page.goto('/profile');
  await expect(page.locator('#pf-tiles')).toContainText('Bronze');
});

test('visitors are told how to join', async ({ page }) => {
  await page.request.get('/guest', { maxRedirects: 0 });
  await page.goto('/leagues');
  await expect(page.getByRole('link', { name: 'Make a free account' })).toBeVisible();
});
