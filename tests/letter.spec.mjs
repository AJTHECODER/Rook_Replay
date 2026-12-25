// The coach's Sunday letter (/report): what it says is counted from the player's own games and puzzles, and it knows how the last goal went.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { test, expect, newAccount } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const get = async (page, url) => (await page.request.get(url)).json();
const HOUR = 3600000, DAY = 24 * HOUR;
const SUNDAY = Date.parse('2026-12-20T00:00:00+05:30'); // weeks begin on Sunday, India time
const FROM = SUNDAY - 7 * DAY, NOON = SUNDAY + 12 * HOUR;

// The letter's own code on a database in memory, so a test can go through several weeks.
async function desk() {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite'), db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  db.exec('CREATE TABLE lesson_done (user_id INTEGER NOT NULL, lesson_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, lesson_id))');
  const run = (sql, args) => { const nums = /\?\d/.test(sql), s = db.prepare(sql); return nums ? s.all(Object.fromEntries(args.map((a, i) => ['?' + (i + 1), a]))) : s.all(...args); };
  const prepare = sql => { const make = args => ({ bind: (...a) => make(a), first: async () => run(sql, args)[0] || null, all: async () => ({ results: run(sql, args) }), run: async () => run(sql, args) }); return make([]); };
  const env = { DB: { prepare, batch: async l => { for (const s of l) await s.run(); } } };
  const server = await loadSrc('letter-server.js'), text = await loadSrc('coach-letter.js');
  // As in src/worker.js; the rating goes up 20 for a win and down 20 for a loss.
  const tools = { RATED_SQL: `SELECT id, preset, result, created_at FROM games WHERE extra LIKE '%"rated":true%'`, tacticScores: () => ({ weakest: [] }),
    ratingFrom: rows => { let r = 1000; return { history: rows.map(g => ({ t: g.created_at, r: r += g.result === 'win' ? 20 : g.result === 'loss' ? -20 : 0, opp: +g.preset.slice(1), res: g.result })) }; } };
  const user = { id: 1, username: 'Asha', joined: FROM - 60 * DAY };
  const D = {
    db, user, server, env,
    game: (t, result = 'win', preset = 'e800', tc = null) => db.prepare(`INSERT INTO games (user_id, variant, start_fen, moves, player_color, preset, result, time_control, created_at, extra) VALUES (1, 'standard', '', '', 'white', ?, ?, ?, ?, '{"rated":true}')`).run(preset, result, tc, t),
    puzzle: (t, ok = 1, rating = 1200, theme = null) => {
      db.prepare('INSERT INTO puzzle_attempts (user_id, puzzle_id, ok, rating_after, created_at) VALUES (1, ?, ?, ?, ?)').run('p' + t + Math.random(), +ok, rating, t);
      if (theme) db.prepare('INSERT INTO puzzle_theme_stats VALUES (1, ?, 1, ?) ON CONFLICT DO UPDATE SET played = played + 1, solved = solved + excluded.solved').run(theme, ok);
    },
    // Opens the page at a moment, as src/coach-letter.js does. Returns the letter and all its words.
    open: async (t, why = {}, coach = null) => {
      let got = await server.getLetter(env, user, t);
      if (got.write) got = await server.writeLetter(env, user, t, why, false, tools);
      if (got.soon) return { got, words: '' };
      return { got, words: text.html(text.compose(got.letter, coach, user.username, got.have), coach, got).replace(/<svg[\s\S]*?<\/svg>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1') };
    },
  };
  return D;
}
test.describe('the words', () => {
  test.skip(() => test.info().project.name !== 'chrome', 'no page is opened here');

  test('a busy week: only that week is counted, and only what went up is called better', async () => {
    const d = await desk();
    d.game(FROM - 1, 'win', 'e800');            // the last moment of the week before
    d.game(FROM, 'win', 'e1000'); d.game(FROM + DAY, 'win'); d.game(FROM + 2 * DAY, 'loss'); d.game(SUNDAY - 1, 'draw');
    d.game(SUNDAY, 'win', 'e2000');              // already the next week
    for (let i = 0; i < 10; i++) { d.puzzle(FROM - 2 * DAY + i, i < 5, 1200); d.puzzle(FROM + DAY + i, i < 8, 1230); }
    const { words } = await d.open(NOON);
    expect(words).toContain('Sunday 20 December · about 13 to 19 December');
    expect(words).toContain('This week you played 4 games (2 wins, 1 draw and 1 loss) and solved 8 of 10 puzzles.');
    expect(words).toContain('Your rating against the bots went up from 1020 to 1040.');
    expect(words).toContain('You beat the 1000 bot, the strongest one you have beaten in a rated game so far.');
    expect(words).toContain('Your puzzle rating went up from 1200 to 1230.');
    expect(words).not.toContain('2000');
    expect(words).toContain('Review one of your games You played 4 games this week and didn’t review any.');
    expect(words).not.toContain('last letter');
  });

  test('a quiet week: short and kind, with nothing made up', async () => {
    const d = await desk();
    d.game(FROM - 9 * DAY);
    const { got, words } = await d.open(NOON);
    expect(got.letter.quiet).toBe(true);
    expect(words).toContain('I have no saved games or rated puzzles from you this week.');
    expect(words).toContain('Play one game, of any kind One is enough.');
    expect(words).not.toMatch(/better|went up|\bwins?\b|In my last letter/);
  });

  test('a week that went badly is told as it is, and a first rating isn’t called better', async () => {
    const d = await desk();
    d.game(FROM - DAY); d.game(FROM + 1, 'loss'); d.game(FROM + 2, 'loss');
    const bad = (await d.open(NOON)).words;
    expect(bad).toContain('There is no big step up to tell you about this week.');
    expect(bad).toContain('Your rating against the bots went from 1020 to 980.');
    expect(bad).not.toContain('What got better');
    const e = await desk();
    e.game(FROM + 1, 'draw');
    const first = (await e.open(NOON)).words;
    expect(first).toContain('Your rating against the bots now stands at 1000, after your first rated game.');
    expect(first).not.toContain('What got better');
  });

  test('the next letter says how the goal went: done, begun, not at all, or read too late', async () => {
    const why = { lost: 8, found: [{ why: 'hanging', n: 4, move: 14, ahead: 0 }] }, next = NOON + 7 * DAY, fork = n => { for (let i = 0; i < n; i++) d.puzzle(NOON + DAY + i, 1, 1200, 'hangingPiece'); };
    let d = await desk(); d.game(FROM + 1); d.puzzle(FROM + 2, 1, 1200, 'hangingPiece');
    const first = await d.open(NOON, why);
    expect(first.words).toContain('Solve 10 new puzzles on “Free pieces” In 4 of your last 8 lost games, a piece stood where your opponent could simply take it. It usually went wrong around move 14.');
    expect(first.got.have).toBe(0);
    fork(12);
    expect((await d.open(NOON + 2 * DAY)).got.have).toBe(12);
    expect((await d.open(NOON + 2 * DAY)).words).toContain('Done. The rest of the week is yours.');
    const done = await d.open(next, why);
    expect(done.words).toContain('In my last letter I asked you to solve 10 new puzzles on “Free pieces”. You did it: 12 puzzles solved.');
    expect(done.got.letter.goal.theme).toBeUndefined(); // a new goal, though the reason is still there
    expect(done.got.older).toBe('2026-12-20');

    d = await desk(); d.game(FROM + 1); await d.open(NOON, why); fork(4);
    const some = await d.open(next, why);
    expect(some.words).toContain('So far that is 4 puzzles solved, of 10. That’s a good start. Let’s finish it this week.');
    expect(some.got).toMatchObject({ have: 4, letter: { goal: { theme: 'hangingPiece', kept: true } } });
    const after = await d.open(next + 7 * DAY, why); // it stays only once
    expect(after.words).toContain('This week we try something else.');
    expect(after.got.letter.goal.kept).toBeUndefined();

    d = await desk(); d.game(FROM + 1); await d.open(NOON, why);
    expect((await d.open(next, why)).words).toContain('That didn’t happen. No problem, some weeks are full.');

    d = await desk(); d.game(FROM + 1); await d.open(SUNDAY + 6.5 * DAY, why);
    const late = await d.open(next, why);
    expect(late.words).toContain('You have only had that letter for a short while, so the goal stays.');
    expect(late.got.letter.goal.theme).toBe('hangingPiece');
  });

  test('every goal can be counted, a letter never changes, and every coach writes one', async () => {
    const { pickGoal } = await loadSrc('letter-server.js'), { VOICES } = await loadSrc('coach-letter.js'), { PERSONALITIES } = await loadSrc('coach-avatar.js');
    const week = { games: { n: 2 }, reviews: 0 };
    expect(pickGoal({ why: { lost: 9, found: [{ why: 'time', n: 3 }] }, week, overall: null })).toMatchObject({ id: 'clock', need: 3 });
    expect(pickGoal({ why: null, week, overall: null, last: { id: 'review' } }).id).toBe('puzzles');
    expect(pickGoal({ why: null, week, overall: null, lesson: true, last: { id: 'review' } }).id).toBe('lesson');
    expect(pickGoal({ why: null, week, weak: { theme: 'pin', pct: 40 }, overall: 60, last: { id: 'review' } })).toMatchObject({ id: 'theme', theme: 'pin' });
    const d = await desk(); d.game(FROM + 1);
    const before = await d.open(NOON); d.game(FROM + 5);
    expect((await d.open(NOON + DAY)).got.letter).toEqual(before.got.letter);
    for (const personality of Object.keys(PERSONALITIES)) {
      expect(Object.keys(VOICES[personality])).toEqual(Object.keys(VOICES.friendly));
      expect((await d.open(NOON, {}, { name: 'Coach Vera', personality, look: {} })).words).toContain(VOICES[personality].bye + ' Coach Vera');
    }
    // What a browser sends can't put words in the letter.
    const e = await desk(); e.game(FROM + 1, 'loss');
    const odd = await e.open(NOON, { lost: 9, found: [{ why: 'constructor', n: 4 }, { why: 'time', n: 4, ahead: '<b>', opening: { name: '<script>' } }] });
    expect(JSON.stringify(odd.got.letter)).not.toContain('<');
    expect(odd.got.letter.goal).toMatchObject({ id: 'clock', because: { why: 'time', n: 4, ahead: null } });
  });

  test('the notice comes once, on Sunday morning, to people who play', async () => {
    const d = await desk(), add = d.db.prepare("INSERT INTO users (id, username, password_hash, password_salt, created_at) VALUES (?, ?, '', '', ?)");
    add.run(1, 'Asha', 0); add.run(2, 'Away', 0); add.run(3, 'New', SUNDAY + HOUR);
    d.game(FROM + 1);
    d.db.exec('CREATE TABLE coaches (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)');
    const all = () => d.db.prepare('SELECT user_id, title, seen_at IS NULL AS open FROM notices ORDER BY id').all().map(x => [x.user_id, x.title, x.open]);
    for (const h of [-3, 5, 32]) await d.server.tellAboutLetters(d.env, SUNDAY + h * HOUR); // Saturday, too early, Monday
    expect(all()).toEqual([]);
    for (const h of [9, 12]) await d.server.tellAboutLetters(d.env, SUNDAY + h * HOUR);
    expect(all()).toEqual([[1, 'Your Sunday letter from Coach Rook', 1]]);
    d.db.prepare('INSERT INTO coaches VALUES (1, ?, 0)').run(JSON.stringify({ name: 'Coach Vera' }));
    await d.server.tellAboutLetters(d.env, SUNDAY + 7 * DAY + 9 * HOUR); // the old one makes room for the new one
    expect(all()).toEqual([[1, 'Your Sunday letter from Coach Rook', 0], [1, 'Your Sunday letter from Coach Vera', 1]]);
    await d.open(SUNDAY + 14 * DAY + HOUR); // already read before the notice
    await d.server.tellAboutLetters(d.env, SUNDAY + 14 * DAY + 9 * HOUR);
    expect(all().filter(x => x[2])).toEqual([]);
  });
});

// ------------------------------------------------------------ the page
const LETTER = { week: '2026-12-20', v: 1, games: { n: 5, w: 3, d: 0, l: 2 }, puzzles: { n: 20, ok: 15 }, days: 4, reviews: 0, mates: 0, daily: 0, lessons: 0, lesson: null, rating: { from: 900, to: 950, n: 5 }, beat: null, puzzleRating: { from: 1200, to: 1260 },
  before: null, last: null, quiet: false, goal: { id: 'theme', theme: 'fork', name: 'Forks', need: 10, base: 0, since: 0, pct: 40, overall: 70 } };

test('a new player is told when the first letter comes, by their own coach, and the numbers are one tap away', async ({ page }) => {
  const name = await newAccount(page);
  await page.request.put('/api/coach', { data: { coach: { name: 'Coach Vera', personality: 'calm' } } });
  await page.goto('/report');
  const letter = page.locator('#letter');
  await expect(letter).toContainText(`Dear ${name},`);
  await expect(letter).toContainText('I’m Coach Vera, your coach. Every Sunday I write you a letter');
  await expect(letter.locator('svg').first()).toBeVisible();
  await expect(page.locator('#stats')).toBeHidden();
  await page.getByText('See your last 7 days in numbers').click();
  await expect(page.locator('#stats')).toContainText('games · 0W 0D 0L');
  expect((await get(page, '/api/letter')).soon).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect((await page.request.post('/api/letter', { data: {} })).ok()).toBe(true); // asking for one early doesn't make one
  expect((await get(page, '/api/letter')).letter).toBeUndefined();
  expect((await page.request.get('/api/letter?week=2026-12-06')).status()).toBe(404);
});

test('the letter fits a phone, shows how far the goal is, and leads to it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await newAccount(page);
  await page.route('**/api/letter', r => r.fulfill({ json: { letter: LETTER, older: '2026-12-13', newest: true, have: 3, coach: null } }));
  await page.goto('/report');
  const letter = page.locator('#letter');
  await expect(letter).toContainText('This week you played 5 games (3 wins and 2 losses) and solved 15 of 20 puzzles.');
  await expect(letter).toContainText('3 puzzles solved, of 10');
  await expect(letter.getByRole('link', { name: 'Start the puzzles' })).toHaveAttribute('href', '/puzzles?mode=themes&theme=fork');
  await expect(letter.getByRole('link', { name: 'Read the letter before this one' })).toHaveAttribute('href', '/report?week=2026-12-13');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('the notice leads to the letter, in every language, and stays away while the letter is open', async ({ page }) => {
  await newAccount(page);
  const seen = [], notice = { id: 7, kind: 'letter', title: 'Your Sunday letter from Coach Vera', body: null }, me = await get(page, '/api/me');
  await page.route('**/api/me', r => r.fulfill({ json: { user: { ...me.user, notice } } }));
  await page.route('**/api/notices/seen', r => { seen.push(r.request().postDataJSON().id); return r.fulfill({ json: { ok: true } }); });
  const bar = page.locator('#cb-notice');
  for (const [lang, words, read] of [['hi', 'Coach Vera की ओर से', 'पढ़ें'], ['ta', 'Coach Vera எழுதிய', 'படிக்கவும்'], ['de', 'Dein Sonntagsbrief von Coach Vera', 'Lesen'], ['it', 'La tua lettera della domenica da Coach Vera', 'Leggi'], ['en', notice.title, 'Read it']]) {
    await page.goto('/other?lang=' + lang);
    await expect(bar).toContainText(words);
    await expect(bar.getByRole('link')).toHaveText(read);
  }
  await bar.getByRole('link').click();
  await expect(page).toHaveURL('/report');
  await expect(page.locator('#letter')).toContainText('Dear');
  await expect(bar).toHaveCount(0);
  expect(seen).toContain(7);
});
