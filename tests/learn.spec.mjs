// Practice pages: what counts towards the day's limit, what a visitor keeps, and what is on the screen when the clock runs.
import { devices } from '@playwright/test';
import { test, expect, newAccount, asGuest, post, tap } from './helpers.mjs';

const text = page => page.locator('#status-text');
const ready = page => expect(text(page)).toContainText('Your turn');
const used = async page => (await (await page.request.get('/api/plan')).json()).used;
const puzzle = page => page.evaluate(() => window.__pz.P.id);
const right = page => page.evaluate(() => window.__pz.tryMove(window.__pz.solutionMove()));
const dayKey = (n = 0) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
async function solve(page) {
  await ready(page);
  await expect.poll(() => page.evaluate(() => { const { P } = window.__pz; if (!P.done && P.pos.turn === P.color) window.__pz.tryMove(window.__pz.solutionMove()); return window.__pz.P.done; }), { intervals: [200] }).toBe(true);
}
// The top and the bottom of something, in the window.
const box = (page, sel) => page.locator(sel).evaluate(el => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: innerHeight }; });

test('a rated puzzle counts from the first move, and is still there after a refresh', async ({ page }) => {
  await newAccount(page, { free: true });
  await page.goto('/puzzles');
  await ready(page);
  const first = await puzzle(page);
  await page.reload();
  await ready(page);
  expect(await puzzle(page)).toBe(first);
  expect((await used(page)).puzzle).toBe(0);
  await right(page);
  await expect.poll(async () => (await used(page)).puzzle).toBe(1);
  // Looking at a tactic is free too; the first move uses the one of the day.
  await page.locator('#t-themes').click();
  await ready(page);
  expect((await used(page)).weak).toBe(0);
  await page.locator('[data-t="fork"]').click();
  await expect.poll(() => page.evaluate(() => !!window.__pz.P && window.__pz.P.themes.includes('fork'))).toBe(true);
  await ready(page);
  await right(page);
  await expect.poll(async () => (await used(page)).weak).toBe(1);
  await page.locator('[data-t="pin"]').click();
  await expect(text(page)).toContainText('Daily limit reached');
});

test('the server keeps the limit, also when a puzzle was opened before', async ({ page }) => {
  await newAccount(page, { free: true });
  await page.goto('/puzzles');
  await ready(page);
  for (let i = 0; i < 15; i++) await post(page, '/api/quota', { kind: 'puzzle', ref: 'other' + i });
  expect((await page.request.post('/api/quota', { data: { kind: 'puzzle', ref: 'more', look: true } })).status()).toBe(402);
  await right(page);
  await expect(text(page)).toContainText('Daily limit reached');
  expect(await page.evaluate(() => window.__pz.stats.played)).toBe(0);
  await page.reload();
  await expect(text(page)).toContainText('Daily limit reached');
});

test('a visitor who did nothing is asked for an account, not told about a limit', async ({ page }) => {
  await asGuest(page);
  for (const mode of ['themes', 'mistakes']) {
    await page.goto('/puzzles?mode=' + mode);
    await expect(text(page)).toContainText('need a free account');
  }
});

test('a daily puzzle finished after midnight counts for its own day', async ({ page }) => {
  await asGuest(page);
  const at = new Date(); at.setHours(23, 58, 0, 0);
  await page.clock.install({ time: at });
  await page.goto('/puzzles?mode=daily');
  await ready(page);
  await page.clock.fastForward(5 * 60_000);
  await solve(page);
  await expect(page.locator('#daily-streak')).toContainText('1-day streak');
  await expect(page.locator('#daily-streak')).toContainText('keep it going');
  expect(await page.evaluate(() => localStorage.getItem('cb-guest-daily'))).toBe(JSON.stringify([dayKey()]));
});

test('a visitor’s ladder, daily streak and puzzle rating go to their new account', async ({ page }) => {
  const visitor = rating => page.evaluate(([rating, days]) => {
    localStorage.setItem('cb-ladder', '3');
    localStorage.setItem('cb-guest-daily', JSON.stringify(days));
    localStorage.setItem('cb-guest-puzzles', JSON.stringify({ rating, played: 4, survival_best: 6 }));
  }, [rating, [dayKey(-40), dayKey(-2), dayKey(-1)]]);
  await page.goto('/ladder');
  await visitor(1430);
  await newAccount(page);
  await page.goto('/ladder');
  await expect(page.locator('#prog-t')).toContainText('Rung 5');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cb-ladder')), 'handed over').toBe(null); // the page shows the browser's copy first
  const mine = async () => ({ ladder: (await (await page.request.get('/api/ladder')).json()).beaten, daily: await (await page.request.get('/api/puzzles/daily?today=' + dayKey())).json(), stats: (await (await page.request.get('/api/puzzles/me')).json()).stats });
  const got = await mine();
  expect(got.ladder).toBe(3);
  expect(got.daily).toMatchObject({ streak: 2, total: 2 });
  expect(got.stats).toMatchObject({ rating: 1430, played: 0, survival_best: 6 });
  expect(await page.evaluate(() => localStorage.getItem('cb-ladder'))).toBe(null);
  // Never over something the account has, never more than the level test gives, and not from another player.
  await post(page, '/api/visitor', { ladder: 1, rating: 2500, survival: 2, days: 'x' });
  expect(await mine()).toEqual(got);
  expect(await post(page, '/api/visitor', { ladder: 9, owner: '999999' })).toEqual({ ok: false });
  await newAccount(page);
  await post(page, '/api/visitor', { ladder: 99, rating: 9999, days: Array.from({ length: 60 }, (_, i) => dayKey(-i)) });
  const most = await mine();
  expect(most.ladder).toBe(14);
  expect(most.stats.rating).toBe(2600);
  expect(most.daily.best).toBeLessThanOrEqual(9);
});

test('Sprint: "choose a piece" closes when the time is up', async ({ page }) => {
  await asGuest(page);
  await page.clock.install();
  await page.goto('/puzzles?mode=rush');
  await page.locator('#rush-start').click();
  await page.clock.fastForward(1000);
  await ready(page);
  await page.evaluate(() => {
    const { P } = window.__pz, pos = P.pos;
    pos.board.clear(); pos.turn = P.color;
    const me = P.color, r = me === 'white' ? [48, 56] : [8, 0];
    pos.board.set(r[0], { role: 'pawn', color: me }); pos.board.set(27, { role: 'king', color: me }); pos.board.set(31, { role: 'king', color: me === 'white' ? 'black' : 'white' });
    window.__pz.tryMove({ from: r[0], to: r[1] });
  });
  await expect(page.locator('#promo')).toBeVisible();
  await page.clock.fastForward(4 * 60_000);
  await expect(text(page)).toContainText('Time');
  await expect(page.locator('#promo')).toBeHidden();
});

test('Coordinates: changing the mode during a round doesn’t move the score', async ({ page }) => {
  await asGuest(page);
  await page.goto('/coords');
  await page.locator('#start').click();
  await page.evaluate(() => window.__coords.answer(window.__coords.R.target));
  await page.locator('#mode').selectOption('name');
  await page.evaluate(() => window.__coords.finish());
  expect(await page.evaluate(() => localStorage.getItem('rook-replay-coords'))).toBe('{"find-white":1}');
});

test('Vision: a pinned piece doesn’t protect anything', async ({ page }) => {
  await asGuest(page);
  await page.goto('/vision');
  const free = fen => page.evaluate(f => [...window.__vision.winnable(window.__vision.at(f))].sort((a, b) => a - b), fen);
  expect(await free('4k3/8/4b3/3n4/8/8/8/3RR1K1 w - - 0 1')).toEqual([35, 44]);
  expect(await free('6k1/8/4b3/3n4/8/8/8/3RR1K1 w - - 0 1')).toEqual([44]);
});

test('repertoire: the limit message has no "PRO:" in it, also from the opening list', async ({ page }) => {
  await newAccount(page, { free: true });
  await page.goto('/repertoire');
  await expect(async () => { await page.locator('#search').fill(''); await page.locator('#search').fill('Italian Game'); await expect(page.locator('#hits button').first()).toBeVisible({ timeout: 500 }); }).toPass();
  for (let i = 0; i < 12 && !(await page.locator('#limit-pop').count()); i++) { await page.locator('#hits button').nth(i).click(); await page.waitForTimeout(100); }
  await expect(page.locator('#err')).toContainText('3 lines for each colour');
  await expect(page.locator('#err')).not.toContainText('PRO:');
  await expect(page.locator('#limit-pop')).toContainText('You’ve saved 3 opening lines for White.');
});

test('school: a warm-up goes on after a refresh, and a high land doesn’t say you finished it', async ({ page }) => {
  await newAccount(page, { free: true });
  await post(page, '/api/school', { today: dayKey(), ev: { kind: 'start', lvl: 1500 } });
  await page.goto('/school');
  await expect(page.locator('.bubble')).toContainText('This is your land');
  await page.goto('/school#warmup');
  const step = () => page.evaluate(() => { const n = window.__school.ctl && window.__school.ctl.now; return n && n.live && { answer: n.answer, n: n.n }; });
  const play = async until => {
    for (let i = 0; i < 60; i++) {
      if (await page.locator('#prog').textContent().then(t => until(t))) return;
      const next = page.locator('#btns [data-a="next"]');
      if (await next.count()) { await next.click(); await page.waitForTimeout(150); continue; }
      const s = await step();
      if (s) await tap(page, s.answer.slice(0, 2), s.answer.slice(2, 4)); else await page.waitForTimeout(150);
    }
    throw new Error('the warm-up never got there');
  };
  await play(t => t.includes('2 of 3'));
  await expect.poll(() => page.evaluate(() => window.__school.saving)).toBe(false);
  await page.reload();
  await expect(page.locator('#prog')).toContainText('2 of 3');
  await play(t => t === '');
  await expect(page.locator('#say')).toContainText('of 3 right first time');
  await page.goto('/school#home');
  await expect(page.locator('.quest')).toContainText('Done: 3 of 3');
});

test('the second tap of a double tap is ignored', async ({ page }) => {
  await asGuest(page);
  const twice = async sel => { const b = await page.locator(sel).boundingBox(); await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2, { delay: 40 }); await page.waitForTimeout(300); };
  // Guess the move: "Show me" comes where "Try again" was.
  await page.goto('/games/guess#kinghunt');
  await page.waitForFunction(() => window.__guess && window.__guess.now.wait === 'guess', null, { timeout: 30_000 });
  const bad = await page.evaluate(() => Object.entries(window.__guess.now.moves).find(([, m]) => /^[bcd]/.test(m))[0]);
  await tap(page, bad.slice(0, 2), bad.slice(2, 4));
  await expect(page.locator('#btns [data-a="again"]')).toBeVisible();
  await twice('#btns [data-a="again"]');
  expect(await page.evaluate(() => window.__guess.now.wait)).toBe('guess');
  // Pawn to Queen homework: "Hint" can come where "Next" was.
  await page.goto('/school');
  await page.getByRole('button', { name: 'I have never played chess' }).click();
  await page.goto('/school#homework-1-2');
  await page.waitForFunction(() => window.__school && window.__school.ctl && window.__school.ctl.now.live);
  await page.locator('#btns [data-a="show"]').click();
  while (!(await page.locator('#btns [data-a="next"]').count())) { await page.waitForTimeout(500); if (await page.locator('#btns [data-a="goon"]').count()) await page.locator('#btns [data-a="goon"]').click(); const s = await page.evaluate(() => window.__school.ctl.now); if (s.live) await tap(page, s.answer.slice(0, 2), s.answer.slice(2, 4)); }
  await page.waitForTimeout(500);
  await twice('#btns [data-a="next"]');
  await expect(page.locator('#prog')).toContainText('2 of 5');
  await expect(page.locator('#st')).not.toContainText('blue square');
});

test('on a small laptop the board, its message and its buttons fit the window', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await asGuest(page);
  for (const [url, below, start] of [['/puzzles', '#btns'], ['/lessons', '#b-hint'], ['/endgames', '#b-hint'], ['/coords', '#choices', '#start'], ['/vision', '#answers', '#b-start'], ['/opening-quiz', '#opts', '#b-start']]) {
    await page.goto(url);
    if (url === '/coords') await page.locator('#mode').selectOption('name');
    if (start) await page.locator(start).click();
    await expect(page.locator(below)).toBeVisible();
    if (url === '/puzzles') await ready(page);
    const m = page.locator('#status');
    if (/lessons|endgames/.test(url)) await m.evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 60));
    const low = await box(page, below), board = await box(page, '#board');
    expect(low.bottom, url).toBeLessThanOrEqual(low.h);
    expect(board.bottom - board.top, url).toBeGreaterThanOrEqual(295);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: devices['iPhone 15'].viewport });
  test('the clock and the question are on the screen when a round starts', async ({ page }) => {
    await asGuest(page);
    for (const [url, start, ...parts] of [['/coords', '#start', '#target', '#time', '#board'], ['/vision', '#b-start', '#h-clock', '#question', '#board', '#answers'], ['/opening-quiz', '#b-start', '#h-clock', '#question', '#board']]) {
      await page.goto(url);
      await page.locator(start).click();
      if (url !== '/coords') await expect(page.locator('#question')).toContainText(/You are|Which/);
      for (const p of parts) { const b = await box(page, p); expect(b.top, url + ' ' + p).toBeGreaterThanOrEqual(50); expect(b.bottom, url + ' ' + p).toBeLessThanOrEqual(b.h); }
    }
  });
  test('the first lesson: the reading is above the board, and the bar says what to do', async ({ page }) => {
    await asGuest(page);
    await page.goto('/school');
    await page.getByRole('button', { name: 'I have never played chess' }).click();
    await page.goto('/school#lesson-1-1-1');
    await expect(page.locator('#st')).toHaveText('Capture the black pawn with your king.');
    expect((await box(page, '.reading')).bottom).toBeLessThan((await box(page, '#st')).top);
    await tap(page, 'e4', 'e5');
    await expect(page.locator('#st')).toContainText('Capture the black pawn');
  });
});

test('Coordinates: the question, the board and the answers fit phones and low windows', async ({ page }) => {
  await asGuest(page);
  for (const [width, height] of [[390, 664], [320, 480], [664, 390], [844, 340], [1366, 500], [1366, 540], [800, 600]]) for (const mode of ['find', 'name']) {
    await page.setViewportSize({ width, height });
    await page.goto('/coords');
    await page.locator('#mode').selectOption(mode);
    await page.locator('#start').click();
    for (const p of ['#target', '#time', '#board', ...(mode === 'name' ? ['#choices'] : [])]) {
      const b = await box(page, p), what = `${width}x${height} ${mode} ${p}`;
      expect(b.top, what).toBeGreaterThanOrEqual(50); expect(b.bottom, what).toBeLessThanOrEqual(height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'wider than the window').toBeLessThanOrEqual(0);
  }
});

test('on a phone the Sprint puts the board on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await asGuest(page);
  await page.goto('/puzzles?mode=rush');
  await expect(page.locator('#status-text')).toContainText('Press Start');
  await page.locator('#rush-start').click();
  await ready(page);
  for (const p of ['#status', '#rush-top', '#board']) { const b = await box(page, p); expect(b.top, p).toBeGreaterThanOrEqual(50); expect(b.bottom, p).toBeLessThanOrEqual(b.h); }
});

test('the level test in Pawn to Queen: the second tap of a double tap doesn’t skip its result', async ({ page }) => {
  await asGuest(page);
  await page.goto('/school#level');
  const button = a => page.locator(`#btns [data-a="${a}"]`);
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction(() => window.__school && window.__school.ctl && window.__school.ctl.now.live);
    await button('pass').click();
    if (i < 4) { await page.waitForTimeout(450); await button('next').click(); }
  }
  await page.waitForTimeout(450);
  // The result's own button comes to where "Finish" was.
  await page.evaluate(() => {
    const at = { bubbles: true, detail: 1, clientX: 100, clientY: 100 };
    document.querySelector('#btns [data-a="next"]').dispatchEvent(new MouseEvent('click', at));
    setTimeout(() => document.querySelector('#school [data-go="home"].primary').dispatchEvent(new MouseEvent('click', at)), 150);
  });
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/#placed$/);
});

test('lessons: a visitor is told which lessons need Pro', async ({ page }) => {
  await asGuest(page);
  await page.goto('/lessons?l=reti');
  await expect(page.locator('#l-text')).toContainText('This lesson is part of Pro');
  await expect(page.locator('#l-text')).not.toContainText('Create a free account');
  await page.goto('/lessons?l=pin');
  await expect(page.locator('#l-text')).toContainText('Create a free account');
});

test('the Saavedra study: the computer plays the famous line', async ({ page }) => {
  await asGuest(page);
  await page.goto('/endgames?l=saavedra');
  await page.waitForFunction(() => window.__eg && !window.__eg.busy); // Stockfish is ready
  const mine = ['c6c7', 'b6b5', 'b5b4', 'b4b3', 'b3c2'], theirs = ['d5d6', 'd6d5', 'd5d4', 'd4d3', 'd3d4'];
  for (const [i, m] of mine.entries()) {
    await tap(page, m.slice(0, 2), m.slice(2));
    await expect.poll(() => page.evaluate(() => __eg.G.history.length)).toBe(2 * i + 2);
    expect(await page.evaluate(() => { const m = __eg.G.history.at(-1).move, s = n => 'abcdefgh'[n & 7] + ((n >> 3) + 1); return s(m.from) + s(m.to); })).toBe(theirs[i]);
  }
  await tap(page, 'c7', 'c8');
  await page.locator('#promo-row [data-r="rook"]').click();
  await expect(page.locator('#status-text')).toContainText('Lesson complete');
});
