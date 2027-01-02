// What the daily check of 2 January 2027 found (1102 to 1105 and 1109 in its list).
import { test, crowdTest, expect, newAccount, post, tap } from './helpers.mjs';

const get = async (page, url) => (await page.request.get(url)).json();
// Two taps in the same place. The second comes as soon as the button that the first one brought there can be pressed.
async function twoTaps(page, first, answer) {
  await first.scrollIntoViewIfNeeded(); const b = await first.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  const done = page.waitForResponse(r => answer.test(r.url()) && r.request().method() === 'POST');
  await page.mouse.click(x, y); await done; await page.waitForTimeout(120); await page.mouse.click(x, y); await page.waitForTimeout(700);
}

crowdTest('a double tap on somebody answers only that person, and Join doesn’t step out again', async ({ page, crowd }) => {
  const me = await newAccount(page), [a, b, c, d] = await crowd(4);
  for (const p of [a, b, c, d]) await post(p, '/api/friends', { action: 'add', name: me });
  // Also when the answer takes longer than a double tap does.
  await page.route('**/api/friends', async r => { if (r.request().method() === 'POST') await new Promise(ok => setTimeout(ok, 600)); await r.continue(); });
  await page.goto('/friends'); await expect(page.locator('#l-in [data-act=decline]')).toHaveCount(4);
  await twoTaps(page, page.locator('#l-in [data-act=decline]').first(), /api\/friends/); expect((await get(page, '/api/friends')).incoming).toHaveLength(3);
  await twoTaps(page, page.locator('#l-in [data-act=accept]').first(), /api\/friends/); expect((await get(page, '/api/friends'))).toMatchObject({ friends: [expect.any(String)] });
  await page.locator('#l-in [data-act=accept]').first().click(); await expect.poll(async () => (await get(page, '/api/friends')).friends.length, 'the next person, a moment later').toBe(2);

  const club = await post(page, '/api/rooms', { name: 'Club of taps', club: { icon: 'rook', colour: 'green', about: '' } }), { code } = await get(page, `/api/rooms/${club.id}`);
  for (const p of [a, b, c]) await post(p, '/api/rooms/join', { code });
  await page.goto('/clubs/' + club.id); await expect(page.locator('#ask [data-act=decline]')).toHaveCount(3);
  await twoTaps(page, page.locator('#ask [data-act=decline]').first(), /decline/); expect((await get(page, `/api/rooms/${club.id}`)).asking).toHaveLength(2);

  const room = await post(a, '/api/rooms', { name: 'Room of taps', expires: Date.now() + 7 * 864e5 }), key = (await get(a, `/api/rooms/${room.id}`)).code;
  await post(page, '/api/rooms/join', { code: key });
  const { tournament } = await post(a, `/api/rooms/${room.id}/tournament`, { name: 'Cup', minutes: 5, increment: 0, maxPlayers: 8, variant: 'standard' });
  await page.goto('/rooms/' + room.id); await twoTaps(page, page.locator('#tour [data-tour=join]'), /join/);
  expect((await get(a, '/api/tournaments/' + tournament.id)).players).toContain(me);
  await page.locator('#tour').getByRole('button', { name: 'Step out' }).click(); await expect(page.locator('#tour').getByRole('button', { name: 'Join' })).toBeVisible();
});

test('Pawn to Queen: a finished lesson and a finished test count without "Finish"', async ({ page }) => {
  await newAccount(page); await page.goto('/school'); await page.getByRole('button', { name: 'I have never played chess' }).click(); await page.getByRole('button', { name: 'Go to the map' }).click();
  const solveAll = async hash => {
    await page.evaluate(h => { location.hash = h; }, hash); const next = page.locator('#btns [data-a="next"]');
    for (let i = 0; i < 60; i++) {
      await page.waitForFunction(() => { const c = window.__school.ctl; return c && (c.now.live || document.querySelector('#btns [data-a="next"], #btns [data-a="goon"]')); });
      if (await next.count() && await next.textContent() === 'Finish') return;
      const go = page.locator('#btns [data-a="next"], #btns [data-a="goon"]'); if (await go.count()) { await go.dispatchEvent('click'); continue; }
      const u = await page.evaluate(() => window.__school.ctl.now.answer); if (u) await tap(page, u.slice(0, 2), u.slice(2, 4));
    }
  };
  await solveAll('lesson-1-1-1'); await expect.poll(async () => (await get(page, '/api/school')).lessons).toHaveLength(1);
  await solveAll('test-1'); await page.reload(); // no Finish, no Map
  await expect.poll(async () => (await get(page, '/api/school')).state.open).toBe(1);
  expect(await page.evaluate(() => window.__school.lessons.length)).toBe(1);
});

test('a review works when the very first move of a set-up position is a miss', async ({ page }) => {
  await newAccount(page);
  const { id } = await post(page, '/api/games', { variant: 'standard', start_fen: '1k6/8/K7/1P6/8/8/8/8 w - - 0 1', moves: ['b5b6', 'b8a8', 'b6b7', 'a8b8', 'a6b6'], player_color: 'white', preset: 'e1200', result: 'draw', termination: 'Stalemate', time_control: null, extra: '{}', key: 'k-miss-2jan' });
  await page.goto('/board?review=' + id); await page.waitForFunction(() => window.__chessApp?.review?.done, null, { timeout: 80_000 });
  // The engine decides if it calls it a miss, so say so, and draw the review again.
  await page.evaluate(() => { window.__chessApp.review.moves[0].cls = 'miss'; }); await page.click('#rv-first'); await expect(page.locator('#rv-next')).toBeEnabled();
  await expect(page.locator('#review-wrap')).toContainText('Game report'); await page.click('#rv-next'); await page.click('#rv-next');
});

crowdTest('a deleted player’s name goes from the games, reports and tournaments that others keep', async ({ page, crowd, browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the server');
  await newAccount(page, { admin: true }); const [anna, bob, carl] = await crowd(3), uid = (await get(anna, '/api/me')).user.id;
  const { id: g } = await post(anna, '/api/online', { variant: 'standard', color: 'white', minutes: 5, increment: 0 }); await post(bob, `/api/online/${g}/join`);
  for (const [p, m, i] of [[anna, 'f2f3', 0], [bob, 'e7e5', 1], [anna, 'g2g4', 2], [bob, 'd8h4', 3]]) await post(p, `/api/online/${g}/move`, { uci: m, ply: i });
  const room = await post(bob, '/api/rooms', { name: 'Talk', expires: Date.now() + 7 * 864e5 }), { code } = await get(bob, `/api/rooms/${room.id}`);
  for (const p of [anna, carl]) await post(p, '/api/rooms/join', { code });
  await post(anna, `/api/rooms/${room.id}/say`, { text: 'hello from Anna' }); await post(carl, `/api/rooms/${room.id}/say`, { text: 'you are silly' });
  const said = (await get(bob, `/api/rooms/${room.id}`)).messages.find(m => m.who === carl.name); await post(bob, `/api/rooms/${room.id}/report`, { message: said.id, reason: 'behaviour' });
  const cup = await post(anna, '/api/tournaments', { minutes: 5, increment: 0, maxPlayers: 8, variant: 'standard' }); await post(bob, `/api/tournaments/${cup.id}/join`);
  expect((await get(bob, '/api/games')).games[0].opponent).toBe(anna.name);
  expect((await page.request.delete('/api/admin/users/' + uid)).ok()).toBe(true);

  const game = (await get(bob, '/api/games')).games[0]; expect(game.opponent).toBe('Deleted player');
  const report = (await get(page, '/api/admin/player-reports')).reports.find(r => r.target === carl.name), tour = await get(bob, '/api/tournaments/' + cup.id);
  expect(JSON.parse(report.context).lines.map(l => l.text)).toEqual(['you are silly']); expect(tour.name).toBe('Tournament');
  expect(JSON.stringify([await get(bob, '/api/games/' + game.id), report, tour, await get(bob, '/api/ask-coach')])).not.toContain(anna.name);
  expect(JSON.stringify(await get(bob, '/api/games/' + game.id))).toContain(bob.name);
});
