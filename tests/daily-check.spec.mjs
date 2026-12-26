// What the daily check of 26 December 2026 found, one test for each.
import { crowdTest as test, expect, post, newAccount, asGuest, tap } from './helpers.mjs';

const phone = { width: 390, height: 660 };
// A browser that keeps pages in memory shows the old page again after Back. The browsers of these tests don't, so the page is told.
const back = async page => { await page.evaluate(() => { window.before = true; dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }); await page.waitForFunction(() => !window.before && document.readyState === 'complete'); };
async function friendGame(white, black, moves = []) {
  const { id } = await post(white, '/api/online', { minutes: 0, increment: 0, variant: 'standard', color: 'white' });
  await post(black, `/api/online/${id}/join`);
  for (const [i, uci] of moves.entries()) await post(i % 2 ? black : white, `/api/online/${id}/move`, { uci, ply: i });
  return id;
}

test('the search on Famous games shows only the games it found', async ({ page }) => {
  await asGuest(page);
  await page.goto('/games');
  const rows = page.locator('.list a'), all = await rows.count(), first = await rows.first().locator('span').nth(1).innerText();
  expect(all).toBeGreaterThan(0);
  await page.locator('#filter').fill('zzzz');
  await expect(rows.filter({ visible: true })).toHaveCount(0);
  await page.locator('#filter').fill(first.split(' vs ').reverse().join(' ')); // both players, in any order
  await expect(rows.first()).toBeVisible();
  await rows.first().evaluate(a => { a.dataset.e = 'Test Congress'; });
  await page.locator('#filter').fill('congress');
  await expect(rows.filter({ visible: true })).toHaveCount(1);
});

test('calling a game off never turns into a loss', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  const id = await friendGame(page, friend, ['e2e4']);
  await page.goto('/play/' + id);
  await expect(page.locator('#b-resign')).toHaveText('Abort');
  // The friend moves while the question is open.
  page.once('dialog', async d => { expect(d.message()).toBe('Abort this game?'); await post(friend, `/api/online/${id}/move`, { uci: 'e7e5', ply: 1 }); await d.accept(); });
  await page.locator('#b-resign').click();
  await expect(page.locator('#status-text')).toContainText('can’t be called off');
  await expect(page.locator('#b-resign')).toHaveText('Resign');
  expect((await (await page.request.get('/api/online/' + id)).json()).status).toBe('active');
  page.once('dialog', d => d.accept());
  await page.locator('#b-resign').click();
  await expect.poll(async () => (await (await page.request.get('/api/online/' + id)).json()).status).toBe('finished');
});

test('after Back the buttons that make something work again', async ({ page }) => {
  await newAccount(page);
  for (const [url, button] of [['/play', '#c-go'], ['/tournaments', '#n-go'], ['/rooms', '#f-new [type=submit]'], ['/clubs', '#f-club [type=submit]']]) {
    await page.goto(url);
    await expect(page.locator(button)).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.locator(button).evaluate(b => { b.disabled = true; });
    await back(page);
    await expect(page.locator(button)).toBeEnabled();
    await page.waitForLoadState('networkidle');
  }
});

test('Back from a friend’s challenge stays on the friends page', async ({ page, friend }) => {
  const a = await newAccount(page), b = await newAccount(friend);
  await post(page, '/api/friends', { action: 'add', name: b });
  await post(friend, '/api/friends', { action: 'accept', name: a });
  const { id } = (await post(page, '/api/friends/challenge', { name: b, minutes: 0, increment: 0, variant: 'standard' })).challenges[0];
  for (const url of ['/friends', '/rivals?u=' + b]) {
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    if (url === '/friends') await post(friend, `/api/online/${id}/join`);
    await back(page);
    await page.waitForTimeout(1500);
    expect(new URL(page.url()).pathname).toBe(url.split('?')[0]);
    await expect(page.locator(`a[href="/play/${id}"]`).first()).toBeVisible();
  }
});

test('analysis: the bot gets the position that is being set up', async ({ page }) => {
  await newAccount(page);
  await page.goto('/analysis');
  await page.waitForFunction(() => window.__an);
  await page.locator('#b-edit').click();
  await page.locator('#ed-empty').click();
  await page.locator('#play-here').click();
  await expect(page.locator('#ed-err')).toContainText('one king'); // not a position yet: nothing starts
  await page.evaluate(() => { for (const [k, sq] of [['wK', 4], ['bK', 60], ['wR', 0]]) { __an.setPiece(k); __an.edTap(sq); } });
  await page.locator('#fen').fill('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  await page.locator('#fen-load').click(); // another position closes the set-up
  await expect(page.locator('#editor')).toBeHidden();
  expect(await page.evaluate(() => __an.A.start)).toBe('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  await page.locator('#b-edit').click();
  await page.locator('#ed-empty').click();
  await page.evaluate(() => { for (const [k, sq] of [['wK', 4], ['bK', 60], ['wR', 0]]) { __an.setPiece(k); __an.edTap(sq); } });
  await page.locator('#play-here').click();
  await page.waitForFunction(() => window.__chessApp);
  expect(await page.evaluate(() => __chessApp.state.startFen)).toMatch(/^4k3\/8\/8\/8\/8\/8\/8\/R3K3 w /);
});

test('phone: a new game against Echo goes up to the board', async ({ page }) => {
  await page.setViewportSize(phone);
  await newAccount(page);
  await page.goto('/board?findelo=800');
  await page.waitForFunction(() => window.__chessApp && __chessApp.state.find && !__chessApp.thinking);
  const gid = await page.evaluate(() => __chessApp.state.gid);
  await page.locator('#new-game').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200);
  await page.locator('#new-game').evaluate(b => b.click());
  await page.waitForFunction(g => __chessApp.state.gid !== g, gid);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test('phone: the button to go on is on the screen, in traps and in the opening study', async ({ page }) => {
  await page.setViewportSize(phone);
  await newAccount(page);
  const below = () => page.evaluate(() => { const b = document.querySelector('#btns .primary'); return b ? Math.round(b.getBoundingClientRect().bottom - innerHeight) : 1e4; });
  const boardTop = () => page.evaluate(() => Math.round(document.getElementById('board').getBoundingClientRect().top));
  await page.goto('/traps#damiano');
  await expect.poll(below).toBeLessThanOrEqual(0);
  for (let i = 0; i < 4; i++) {
    await page.locator('#btns [data-a="next"]').click();
    await expect(page.locator('#say p').first()).toBeVisible();
    await expect.poll(below).toBeLessThanOrEqual(0);
  }
  await page.goto('/opening-study#twoknights');
  await page.locator('#btns [data-a="learn"]').click();
  while (await page.locator('#btns [data-a="next"]').count()) {
    await expect(page.locator('#say p').first()).toBeVisible();
    await expect.poll(below).toBeLessThanOrEqual(0);
    await page.locator('#btns [data-a="next"]').click();
    await expect.poll(boardTop).toBeGreaterThanOrEqual(50); // the moves are played on a board that can be seen
  }
  await expect(page.locator('#say')).toContainText('What next?');
  await expect.poll(below).toBeLessThanOrEqual(0);
});

test('signing up with a space after the username works', async ({ page }) => {
  await page.goto('/login?signup=1');
  const field = page.locator('#s-user');
  await field.fill('Someone ');
  expect(await field.evaluate(f => f.checkValidity())).toBe(true);
  await field.fill('Some one');
  expect(await field.evaluate(f => f.checkValidity())).toBe(false);
  await field.fill('Someone ');
  await page.locator('#s-pass').fill('a-test-password');
  let sent; await page.route('**/api/signup', r => { sent = r.request().postDataJSON(); return r.fulfill({ status: 400, json: { error: 'A test' } }); });
  await page.locator('#f-signup [type=submit]').click();
  await expect.poll(() => sent && sent.username).toBe('Someone');
});

test('Win the won game left open overnight shows the new day, but not in the middle of a game', async ({ page }) => {
  await asGuest(page);
  await page.clock.install({ time: new Date('2026-12-25T18:00:00+05:30') });
  const wake = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  for (const url of ['/won-game', '/won-game?save']) {
    await page.clock.setSystemTime(new Date('2026-12-25T18:00:00+05:30'));
    await page.goto(url);
    await page.waitForFunction(() => window.__won);
    const day = await page.evaluate(() => { window.before = true; return __won.now.day; });
    await wake(); // the same day: nothing happens
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.before)).toBe(true);
    await page.clock.setSystemTime(new Date('2026-12-26T09:00:00+05:30'));
    await wake();
    await page.waitForFunction(d => !window.before && window.__won && __won.now.day !== d, day);
    await page.clock.runFor(1000);
  }
});

test('a friend request that was turned down can’t be brought back by the one who asked', async ({ page, friend }) => {
  const a = await newAccount(page), b = await newAccount(friend);
  const waiting = async () => (await (await friend.request.get('/api/friends')).json()).incoming;
  await post(page, '/api/friends', { action: 'add', name: b });
  expect(await waiting()).toEqual([a]);
  await post(friend, '/api/friends', { action: 'decline', name: a });
  expect((await page.request.post('/api/friends', { data: { action: 'accept', name: b } })).ok()).toBe(false);
  await post(page, '/api/friends', { action: 'add', name: b });
  expect(await waiting()).toEqual([]);
  // The one who said no can still change their mind.
  await post(friend, '/api/friends', { action: 'add', name: a });
  await post(page, '/api/friends', { action: 'accept', name: b });
  expect((await (await page.request.get('/api/friends')).json()).friends).toEqual([b]);
});

test('Google may read Two players', async ({ page }) => {
  expect(await (await page.request.get('/robots.txt')).text()).toContain('\nAllow: /two-players$\n');
});

test.describe('without an answer from the server', () => {
  test('the opening study says that nothing is lost, and keeps what it did get', async ({ page }) => {
    await newAccount(page);
    await post(page, '/api/opening-study', { parts: ['italian:0', 'italian:1'] });
    await page.goto('/lessons');
    await expect.poll(() => page.evaluate(() => !!localStorage.getItem('cb-plan'))).toBe(true);
    // A line from a time without internet can't be sent: the ones the server knows are shown all the same.
    await page.evaluate(() => localStorage.setItem('cb-opening-study', '["italian:2"]'));
    await page.route('**/api/opening-study', r => r.request().method() === 'POST' ? r.fulfill({ status: 400, json: {} }) : r.fallback());
    await page.goto('/opening-study');
    await expect.poll(() => page.evaluate(() => window.__study && __study.now.done.length)).toBe(3);
    expect(await page.evaluate(() => localStorage.getItem('cb-opening-study'))).toBe('["italian:2"]');
    await page.route('**/api/opening-study', r => r.fulfill({ status: 400, json: {} }));
    await page.reload();
    await expect(page.locator('main')).toContainText('Nothing is lost');
  });
});

test('your own coach’s warning goes away with Take back', async ({ page }) => {
  await asGuest(page);
  await page.goto('/coach');
  await page.evaluate(() => localStorage.setItem('cb-coach', JSON.stringify({ name: 'Coach Rook', elo: 400 })));
  await page.goto('/board?coach=white');
  await page.waitForFunction(() => window.__chessApp && __chessApp.engineReady, null, { timeout: 30_000 });
  await tap(page, 'e2', 'e4');
  await expect.poll(() => page.evaluate(() => __chessApp.state.moves.length), { timeout: 30_000 }).toBe(2);
  // A bishop for nothing: the coach asks first.
  await tap(page, 'f1', 'a6');
  await expect(page.locator('#coach-go')).toBeVisible({ timeout: 30_000 });
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(() => __chessApp.state.moves.length)).toBe(0);
  await expect(page.locator('#coach-go')).toHaveCount(0);
  await expect(page.locator('#coach-talk')).not.toContainText('Ba6');
});

test('o-o-o in small letters castles in a blindfold game', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?bf=1&color=white');
  await page.waitForFunction(() => window.__chessApp);
  await page.evaluate(() => __chessApp.setPosition('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', 'white', 'standard'));
  await page.locator('#san-input').fill('o-o-o');
  await page.locator('#san-input').press('Enter');
  await expect.poll(() => page.evaluate(() => __chessApp.state.moves[0])).toMatch(/^e1[ac]1$/);
});

test('someone who has only solved the first puzzle has no news to catch up on', async ({ page }) => {
  await asGuest(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('cb-first-puzzle', 'solved'); } });
  await page.goto('/playing');
  await expect(page.locator('#cb-nav [data-to="other"]')).not.toHaveClass(/news/);
});

test('a small phone shows the whole number under Another Elo in Tamil', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await newAccount(page);
  await page.addInitScript(() => localStorage.setItem('cb-lang', 'ta'));
  await page.goto('/board?pick');
  await expect(page.locator('#pick-elo')).toBeVisible();
  await expect.poll(() => page.locator('#pe-elo').evaluate(s => s.offsetWidth)).toBeGreaterThanOrEqual(130);
  expect(await page.locator('#pick-elo').evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);
});
