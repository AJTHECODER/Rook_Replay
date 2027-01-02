// What the daily check of 27 December 2026 found, one test for each.
import { crowdTest as test, expect, post, newAccount, asGuest, tap } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const mate = '/board?side=white&fen=' + encodeURIComponent('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
const get = async (page, url) => (await page.request.get(url)).json();

test('a move that walks into a forced mate is not called good', async () => {
  const { classify } = await loadSrc('review.js');
  const lost = { wBest: 8, wAfter: 0, wSecond: null, isBest: false };
  expect(classify(lost).cls).toBe('good');
  expect(classify({ ...lost, allowsMate: true }).cls).toBe('inaccuracy');
});

test('a message about the last game goes away when the next one starts', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await asGuest(page);
  await page.goto(mate);
  await tap(page, 'd1', 'd8');
  const note = page.locator('#flash');
  await expect(note).toContainText('Make a free account');
  const box = await note.boundingBox();
  expect(box.y + box.height).toBeLessThan(200); // at the top, off the buttons under the board
  await page.locator('#new-game').click();
  await expect(note).toBeHidden();
});

test('news of a badge waits when the page is left', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await page.evaluate(async () => { const id = (await (await fetch('/api/me')).json()).user.id; sessionStorage.setItem('cb-board-news', JSON.stringify({ who: id, news: [{ at: 0, message: ['Badge earned: Test!'] }] })); });
  await page.reload();
  await expect(page.locator('#flash')).toHaveText('Badge earned: Test!');
  expect(await page.evaluate(() => sessionStorage.getItem('cb-board-news'))).toBeNull();
});

test('a message sent again after logging in gets its sender', async ({ page, friend }) => {
  await newAccount(friend, { admin: true });
  await asGuest(page);
  const body = { topic: 'refund', message: 'Please send it back ' + Date.now(), email: '' };
  // From a network of its own: the other tests share the five messages a day of theirs.
  const send = async () => expect((await page.request.post('/api/contact', { headers: { 'cf-connecting-ip': '203.0.113.27' }, data: body })).ok()).toBe(true);
  await send();
  const name = await newAccount(page);
  await send();
  const mine = (await get(friend, '/api/admin/messages')).messages.filter(m => m.message === body.message);
  expect(mine.map(m => m.username)).toEqual([name]);
  // Somebody else with the same words has a message of their own.
  const other = await newAccount(page);
  await send();
  expect((await get(friend, '/api/admin/messages')).messages.filter(m => m.message === body.message).map(m => m.username).sort()).toEqual([name, other].sort());
});

test('two players: a double tap on “Yes, resign” leaves the result on the screen', async ({ page }) => {
  await page.goto('/two-players');
  await page.locator('#start').click();
  for (const [a, b] of [['e2', 'e4'], ['e7', 'e5']]) { await tap(page, a, b); await page.waitForTimeout(600); }
  await page.locator('#seat-bottom [data-act="resign"]').click();
  await page.waitForTimeout(500);
  await page.locator('#seat-bottom [data-act="resign-yes"]').dblclick();
  await expect(page.locator('#seat-bottom [data-act="again"]')).toBeVisible();
  await page.waitForTimeout(500);
  await page.locator('#seat-bottom [data-act="again"]').click();
  await expect(page.locator('[data-act="again"]')).toHaveCount(0);
});

test('a pupil taken out of the club can’t end its tournament', async ({ page, crowd }) => {
  await newAccount(page);
  const [maker, b, c] = await crowd(3);
  const club = await post(page, '/api/rooms', { name: 'Tuesday club', club: { icon: 'star', colour: 'sun', about: 'x', ask: false } }), url = '/api/rooms/' + club.id;
  const { code } = await get(page, url);
  for (const p of [maker, b, c]) await post(p, '/api/rooms/join', { code });
  const { tournament: t } = await post(maker, url + '/tournament', { name: 'Cup', minutes: 10, maxPlayers: 5 });
  for (const p of [b, c]) await post(p, `/api/tournaments/${t.id}/join`);
  await post(maker, `/api/tournaments/${t.id}/start`);
  expect((await get(maker, `/api/tournaments/${t.id}`)).canRun).toBe(true);
  await post(page, url + '/remove', { name: maker.name });
  expect((await maker.request.post(`/api/tournaments/${t.id}/finish`, { data: {} })).status()).toBe(403);
  const now = await get(maker, `/api/tournaments/${t.id}`);
  expect([now.status, now.canRun]).toEqual(['playing', false]);
  expect((await get(page, `/api/tournaments/${t.id}`)).canRun).toBe(true); // the leader still can
});

test('repertoire: a move that takes the place of a deleted one is practised', async ({ page }) => {
  await newAccount(page);
  await page.goto('/repertoire');
  const play = async list => { for (const sq of list) await page.locator(`#board .sq[data-sq="${sq}"]`).click(); await page.locator('#b-save').click(); };
  await play(['e2', 'e4', 'e7', 'e5']);
  await expect(page.locator('#lines')).toContainText('1.e4');
  await page.evaluate(() => { __rep.R.cards['white:rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'] = { box: 5, due: Date.now() + 1e9 }; });
  page.once('dialog', d => d.accept());
  await page.locator('[data-del="0"]').click();
  await expect(page.locator('#lines')).not.toContainText('1.e4');
  await page.locator('#b-clear').click();
  await play(['d2', 'd4', 'd7', 'd5']);
  await expect(page.locator('#lines')).toContainText('1.d4');
  expect(await page.evaluate(() => Object.keys(__rep.R.cards))).toEqual([]);
});

test('a printed board has its squares and pieces', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzles');
  await expect(page.locator('#board .sq').first()).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  expect(await page.evaluate(() => { const s = getComputedStyle(document.querySelector('#board .sq')); return s.getPropertyValue('print-color-adjust') || s.getPropertyValue('-webkit-print-color-adjust'); })).toBe('exact');
});

test('room settings keep what is being typed when someone joins, and chat keeps the next message', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  const room = await post(page, '/api/rooms', { name: 'Maths', expires: Date.now() + 9 * 864e5 }), url = '/api/rooms/' + room.id;
  const { code } = await get(page, url);
  await page.goto('/rooms/' + room.id);
  await page.locator('#e-name').evaluate(e => { e.closest('details')?.setAttribute('open', ''); });
  await page.locator('#e-name').fill('Chess on Friday');
  await page.locator('#say').focus();
  const name = await newAccount(friend); await post(friend, '/api/rooms/join', { code });
  await expect(page.locator('#room')).toContainText(name, { timeout: 20000 });
  await expect(page.locator('#e-name')).toHaveValue('Chess on Friday');
  await page.route('**/say', async r => { await new Promise(ok => setTimeout(ok, 800)); await r.continue(); });
  await page.locator('#say').fill('First'); await page.keyboard.press('Enter');
  await page.locator('#say').fill('Second');
  await expect(page.locator('#room')).toContainText('First');
  await page.waitForTimeout(500);
  await expect(page.locator('#say')).toHaveValue('Second');
});

test('chess clock: says what is not allowed, and a refresh keeps the game', async ({ page }) => {
  await page.goto('/clock');
  await page.locator('#b-setup').click();
  await page.locator('#c-min').fill('400'); await page.locator('#c-ok').click();
  await expect(page.locator('#c-msg')).toContainText('0.25 to 300');
  await page.locator('#c-min').fill('7'); await page.keyboard.press('Enter');
  await expect(page.locator('#setup')).toBeHidden();
  await page.evaluate(() => { __clock.tap(1); __clock.tap(0); });
  await page.reload();
  await expect(page.locator('#b-pause')).toHaveText('▶ Resume');
  expect(await page.evaluate(() => __clock.C.moves), 'the first tap is a move too').toEqual([1, 1]);
});

test('a PGN with side lines or several games says what is left out', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  await page.evaluate(() => __chessApp.loadPgnText('1. e4 e5 2. Nf3 (2. Bc4 Nf6) Nc6 *'));
  await expect(page.locator('#flash')).toContainText('side lines in this PGN are left out');
  await page.goto('/gif');
  await page.locator('#pgn').fill('[White "A"]\n\n1. e4 e5 *\n\n[White "B"]\n\n1. d4 d5 *\n');
  await expect(page.locator('#info')).toContainText('the first of 2 games');
});

test('a quest for a variant opens the board with it chosen', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?variant=chess960');
  await expect(page.locator('#variant')).toHaveValue('chess960');
  await expect(page.locator('#variant')).toBeInViewport();
});

test('phone: another two-minute lesson starts at the top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 660 });
  await page.goto('/two-minute-lesson');
  const day = page.locator('button[data-day]').first();
  await day.scrollIntoViewIfNeeded(); await day.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(5);
  await expect(page.locator('#title')).toBeInViewport();
});

test('passport: the second tap of a double tap leaves the stamp open', async ({ page }) => {
  await page.goto('/passport');
  await page.locator('#book [data-s]').first().click();
  await page.evaluate(() => document.getElementById('one').click());
  await expect(page.locator('#one')).toBeVisible();
  await page.waitForTimeout(550);
  await page.evaluate(() => document.getElementById('one').click());
  await expect(page.locator('#one')).toBeHidden();
});

test('the owner finds a player whose name begins with pay_', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  const name = 'pay_' + Date.now().toString(36);
  await post(friend, '/api/signup', { username: name, password: 'a-test-password', code: 'TESTPLAY' });
  expect((await get(page, '/api/admin/payments?q=' + name)).user.username).toBe(name);
});
