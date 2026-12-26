// The three messages about the free week of Pro: the right one at the right moment, once, with true numbers.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { test, expect, newAccount, post } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';
import { LANGUAGES } from '../src/i18n/phrases.mjs';

const HOUR = 3600000, DAY = 24 * HOUR, INDIA = 'Asia/Kolkata', LIMITS = { review: 5, puzzle: 15 };
const START = Date.parse('2027-01-04T15:00:00+05:30'), END = START + 7 * DAY; // Monday afternoon to Monday afternoon
const TODAY = 'Your free Pro week ends today', TOMORROW = 'Your free Pro week ends tomorrow', FIRST = 'Your first 7 days of Pro are free', OVER = 'Your free Pro week is over';

// The code on a database in memory, so a test can go through the whole week.
async function desk(start = START) {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite'), db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  db.exec('CREATE TABLE IF NOT EXISTS pro_plans (user_id INTEGER PRIMARY KEY, pro_until INTEGER NOT NULL, updated_at INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS pro_trials (user_id INTEGER PRIMARY KEY, started_at INTEGER NOT NULL, ends_at INTEGER NOT NULL)');
  db.prepare('INSERT INTO pro_trials VALUES (1, ?, ?)').run(start, start + 7 * DAY);
  db.prepare('INSERT INTO pro_plans VALUES (1, ?, 0)').run(start + 7 * DAY);
  const run = (sql, args) => db.prepare(sql).all(Object.fromEntries(args.map((a, i) => ['?' + (i + 1), a])));
  const env = { DB: { prepare: sql => ({ bind: (...a) => ({ first: async () => run(sql, a)[0] || null, run: async () => run(sql, a) }) }) } };
  const { trialNotice } = await loadSrc('trial-notices.js');
  return {
    db,
    // The player opens a page. read: they also close the message. Returns its title and body.
    open: async (t, { read = true, zone = INDIA } = {}) => {
      await trialNotice(env, 1, t, zone, LIMITS);
      const n = db.prepare('SELECT id, title, body FROM notices WHERE seen_at IS NULL').all();
      expect(n.length).toBeLessThanOrEqual(1);
      if (n[0] && read) db.prepare('UPDATE notices SET seen_at = ? WHERE id = ?').run(t, n[0].id);
      return n[0] ? n[0].title : null;
    },
    body: () => db.prepare('SELECT body FROM notices ORDER BY id DESC LIMIT 1').get().body,
    did: (reviews, puzzles, t = START + DAY) => {
      for (let i = 0; i < reviews; i++) db.prepare('INSERT INTO reviewed_games VALUES (1, ?, ?)').run(t + i, t);
      for (let i = 0; i < puzzles; i++) db.prepare('INSERT INTO puzzle_attempts (user_id, puzzle_id, ok, created_at) VALUES (1, ?, 1, ?)').run('p' + t + i, t);
    },
  };
}

test.describe('which message, and when', () => {
  test.skip(() => test.info().project.name !== 'chrome', 'no page is opened here');

  test('a whole week: each one comes once', async () => {
    const d = await desk();
    d.did(12, 84);
    d.did(2, 3, START - DAY); d.did(2, 3, END + 1); // before and after the week: not counted
    d.db.prepare('INSERT INTO puzzle_attempts (user_id, puzzle_id, ok, created_at) VALUES (1, ?, 0, ?)').run('missed', START + DAY);
    const seen = [];
    for (let t = START; t < END + 20 * DAY; t += HOUR) { const title = await d.open(t); if (title) seen.push([(t - START) / HOUR, title]); }
    // From midnight at the beginning of Sunday: 5 days and 9 hours after Monday 15:00.
    expect(seen).toEqual([[0, FIRST], [5 * 24 + 9, TOMORROW], [7 * 24, 'You reviewed 12 games and solved 84 puzzles in your free Pro week']]);
    expect(d.body()).toContain('5 game reviews and 15 rated puzzles a day');
  });

  test('“tomorrow” is the player’s own tomorrow, and never said too late', async () => {
    const d = await desk(), sundayLate = END - 16 * HOUR; // Sunday 23:00
    expect(await d.open(sundayLate, { read: false })).toBe(TOMORROW);
    expect(await d.open(END - HOUR)).toBe(TODAY); // not seen on Sunday: on Monday it says today
    expect(await d.open(END - 60000)).toBe(null);
    const e = await desk(); // it ends at 1:30 in the morning in Los Angeles
    expect(await e.open(END - 3 * HOUR, { zone: 'America/Los_Angeles' })).toBe(TOMORROW);
    expect(await e.open(END - HOUR, { zone: 'America/Los_Angeles' })).toBe(null); // they know
  });

  test('a message that was made but not seen in time is dropped', async () => {
    const d = await desk();
    expect(await d.open(START, { read: false })).toBe(FIRST);
    expect(await d.open(START + 3 * DAY)).toBe(null);
    expect(await d.open(END - DAY, { read: false })).toBe(TOMORROW);
    expect(await d.open(END + DAY, { read: false })).toBe(OVER);
    expect(await d.open(END + 8 * DAY)).toBe(null);
  });

  test('only numbers worth a mention', async () => {
    for (const [r, p, title] of [[0, 0, OVER], [2, 4, OVER], [3, 4, 'You reviewed 3 games in your free Pro week'], [1, 5, 'You solved 5 puzzles in your free Pro week']]) {
      const d = await desk(); d.did(r, p);
      expect(await d.open(END)).toBe(title);
    }
  });

  test('nothing for a player with more Pro, or whose week ended before these messages existed', async () => {
    const d = await desk();
    d.db.exec(`UPDATE pro_plans SET pro_until = ${END + 7 * DAY}`); // from a code or from inviting friends
    for (const t of [START, END - DAY, END, END + 8 * DAY]) expect(await d.open(t)).toBe(null);
    const { SINCE } = await loadSrc('trial-notices.js');
    const old = await desk(SINCE - 8 * DAY);
    expect(await old.open(SINCE)).toBe(null);
  });
});

test('a new player gets the first one, and closing it is enough', async ({ page }) => {
  await newAccount(page, { week: true });
  await page.goto('/other');
  const bar = page.locator('#cb-notice');
  await expect(bar).toContainText('⭐ ' + FIRST);
  await expect(bar.getByRole('link', { name: 'Play a game' })).toHaveAttribute('href', '/board');
  await expect(bar.getByRole('link', { name: 'Solve puzzles' })).toHaveAttribute('href', '/puzzles');
  const saved = page.waitForResponse('**/api/notices/seen');
  await bar.getByRole('button').click();
  await expect(bar).toHaveCount(0);
  await saved;
  await page.goto('/other', { waitUntil: 'networkidle' });
  await expect(bar).toHaveCount(0);
});

// A page as a player sees it with this message waiting. seen: the messages that were marked as seen.
async function waiting(page, notice) {
  const seen = [], { user } = await (await page.request.get('/api/me')).json();
  await page.route('**/api/me', r => r.fulfill({ json: { user: { ...user, notice: { id: 7, ...notice } } } }));
  await page.route('**/api/notices/seen', r => { seen.push(r.request().postDataJSON().id); return r.fulfill({ json: { ok: true } }); });
  return seen;
}

test('never next to a daily limit, not on top of a game, and not on the Pro page itself', async ({ page }) => {
  await newAccount(page, { free: true });
  const { wordsOf } = await loadSrc('trial-notices.js'), [title, body] = wordsOf('trial-over', {}, LIMITS), bar = page.locator('#cb-notice');
  const seen = await waiting(page, { kind: 'trial-over', title, body });
  await page.goto('/puzzles?mode=mistakes'); // only for Pro
  await expect(page.locator('.cb-limit')).toBeVisible();
  await expect(bar).toBeHidden();
  // A limit that is reached while the bar is there: the bar goes at once.
  for (let i = 0; i < 5; i++) await post(page, '/api/quota', { kind: 'rush', ref: 'test-' + i });
  await page.goto('/puzzles');
  await expect(bar).toBeVisible();
  await page.locator('#t-rush').click();
  await page.locator('#rush-start').click();
  await expect(page.locator('.cb-limit').first()).toBeVisible();
  await expect(bar).toBeHidden();
  const { id } = await post(page, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  for (const game of ['/board', '/play/' + id]) {
    await page.goto(game);
    await expect(page.locator('#ub-name')).not.toBeEmpty(); // the menu knows the player, so the message has come
    await expect(bar).toHaveCount(0);
  }
  await page.goto('/other');
  await expect(bar).toBeVisible();
  expect(seen).toEqual([]);
  await bar.getByRole('link', { name: 'See what Pro gives' }).click();
  await expect(page).toHaveURL('/pro');
  await expect(page.locator('#me-status')).toContainText('Free');
  await expect(bar).toHaveCount(0);
  expect(seen).toContain(7);
});

test('every message in every language, on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await newAccount(page, { free: true });
  const { wordsOf } = await loadSrc('trial-notices.js'), bar = page.locator('#cb-notice'), notice = {};
  await page.route('**/api/me', r => r.fulfill({ json: { user: { id: 1, username: 'asha', role: 'player', recovery: true, notice } } }));
  const both = { reviews: 12, puzzles: 84 };
  for (const lang of ['en', ...Object.keys(LANGUAGES)]) for (const [kind, did] of [['trial-start'], ['trial-tomorrow'], ['trial-today'], ['trial-over', {}], ['trial-over', both], ['trial-over', { reviews: 12 }], ['trial-over', { puzzles: 84 }]]) {
    const [title, body] = wordsOf(kind, did, LIMITS);
    Object.assign(notice, { id: 7, kind, title, body });
    await page.goto('/other?lang=' + lang);
    await expect(bar).toBeVisible();
    if (lang === 'en') { await expect(bar).toContainText(title); await expect(bar).toContainText(body); }
    else for (const en of [title, body, 'Play a game', 'Solve puzzles', 'See what Pro gives']) await expect(bar).not.toContainText(en);
    for (const n of Object.values(did || {})) await expect(bar).toContainText(String(n)); // the number is in every language
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});
