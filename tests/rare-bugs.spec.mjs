// The small, rare bugs that the checks of 25 and 26 December 2026 had left open.
import { crowdTest as test, expect, newAccount, asGuest, post, PASSWORD } from './helpers.mjs';
import { readFileSync } from 'node:fs';

const get = async (page, url) => (await page.request.get(url)).json();
const serverOnly = name => test.skip(name !== 'chromium', 'only about the server');
const board = async page => { await page.goto('/board'); await page.waitForFunction(() => window.__chessApp); };
// Sent at the same moment: the answers' statuses.
const atOnce = (page, url, list) => Promise.all(list.map(async data => (await page.request.post(url, { data })).status()));
const good = list => list.filter(s => s === 200).length;

test('things sent at the same moment: no puzzle is lost, and no limit is passed', async ({ page, crowd, browserName }) => {
  serverOnly(browserName);
  const me = await newAccount(page), puzzles = JSON.parse(readFileSync(new URL('../public/data/puzzles/r1200.json', import.meta.url))), list = (puzzles.puzzles || puzzles).slice(0, 6);
  const answers = await Promise.all(list.map(p => post(page, '/api/puzzles/result', { id: p[0], band: 1200, ok: true })));
  expect(answers.every(a => a.rated)).toBe(true);
  const { stats: st } = await get(page, '/api/puzzles/me');
  expect(st).toMatchObject({ played: 6, solved: 6, streak: 6, best_streak: 6 });
  expect(st.rating).toBeGreaterThan(1200 + 4 * 25); // each one counts for about 30

  expect(good(await atOnce(page, '/api/rooms', Array.from({ length: 8 }, (_, i) => ({ name: 'Room ' + i }))))).toBe(5);
  const { rooms } = await get(page, '/api/rooms');
  expect(good(await atOnce(page, `/api/rooms/${rooms[0].id}/tournament`, [{ minutes: 5 }, { minutes: 5 }, { minutes: 5 }]))).toBe(1);
  expect(good(await atOnce(page, `/api/rooms/${rooms[0].id}/battle`, [{ minutes: 5 }, { minutes: 5 }, { minutes: 5 }]))).toBe(1);

  const others = await crowd(5);
  for (const o of others) { await post(page, '/api/friends', { action: 'add', name: o.name }); await post(o, '/api/friends', { action: 'accept', name: me }); }
  expect(good(await atOnce(page, '/api/friends/challenge', others.map(o => ({ name: o.name, minutes: 5 }))))).toBe(3);
  expect((await get(page, '/api/online')).games.filter(g => g.status === 'waiting')).toHaveLength(3);

  const names = Array.from({ length: 5 }, (_, i) => ({ username: me.slice(0, 17) + 'x' + i, password: PASSWORD }));
  expect(good(await atOnce(page, '/api/username', names))).toBe(3);
});

test('White gets the extra seconds for the first move too, as Black does', async ({ page, crowd, browserName }) => {
  serverOnly(browserName);
  await newAccount(page);
  const [other] = await crowd(1), { id } = await post(page, '/api/online', { minutes: 5, increment: 10, color: 'white' });
  await post(other, `/api/online/${id}/join`);
  await post(page, `/api/online/${id}/move`, { uci: 'e2e4', ver: (await get(page, '/api/online/' + id)).ver });
  expect((await get(page, '/api/online/' + id)).clock.white).toBe(310_000);
});

test('the same game has the same key in every tab, and its variant is read back from the PGN', async ({ page }) => {
  const { saveKeyFor, newSaveKey } = await import('../src/save-key.js');
  const gid = newSaveKey();
  expect(saveKeyFor(gid, 0, 'e2e4 e7e5')).toMatch(/^[0-9a-f]{32}$/);
  expect(saveKeyFor(gid, 0, 'e2e4 e7e5')).toBe(saveKeyFor(gid, 0, 'e2e4 e7e5'));
  expect(new Set([saveKeyFor(gid, 0, 'e2e4 e7e5'), saveKeyFor(gid, 1, 'e2e4 e7e5'), saveKeyFor(gid, 0, 'e2e4 e7e6'), saveKeyFor(newSaveKey(), 0, 'e2e4 e7e5')]).size).toBe(4);
  await asGuest(page);
  await board(page);
  const got = await page.evaluate(() => {
    const A = window.__chessApp, out = [];
    for (const [v, id] of [['atomic960', 3], ['atomic', 518], ['horde', 518]]) { A.startGame(v, id, 'white', { tc: 'none', mode: 'human', odds: 'none' }); A.applyMove(A.derived.pos.turn === 'white' && v === 'horde' ? 'a4a5' : 'e2e4'); out.push(A.gamesFromPgn(A.pgnText())[0].variant); }
    return out;
  });
  expect(got).toEqual(['atomic960', 'atomic', 'horde']);
});

test('against a named bot, the line above the board names it', async ({ page }) => {
  await newAccount(page);
  await board(page);
  const rio = await page.evaluate(() => [...document.getElementById('bot').options].find(o => /Rookie Rio/.test(o.textContent)).value);
  await page.evaluate(() => { const A = window.__chessApp; A.startGame('standard', 518, 'black', { tc: 'none', mode: 'engine', odds: 'none' }); for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) A.applyMove(m); });
  await expect(page.locator('#status')).toContainText('You win');
  await page.evaluate(bot => { const A = window.__chessApp; A.startGame('standard', 518, 'white', { tc: 'none', mode: 'engine', odds: 'none', bot }); for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) A.applyMove(m); }, rio);
  await expect(page.locator('#status')).toContainText('Rookie Rio wins');
  await expect(page.locator('#status')).toContainText('Game review — Rookie Rio won');
});

test('the board fits a small laptop with the coach, with an opening, and in the repertoire', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 641 });
  await newAccount(page);
  await board(page);
  const bottom = () => page.evaluate(() => document.getElementById('board').getBoundingClientRect().bottom + scrollY);
  await page.evaluate(() => { document.getElementById('coach-talk').hidden = false; document.getElementById('ct-rates').hidden = false; document.getElementById('ct-say').textContent = 'Your move.'; });
  expect(await bottom()).toBeLessThanOrEqual(641);
  await page.evaluate(() => { document.getElementById('coach-talk').hidden = true; const g = document.getElementById('goal'); g.hidden = false; g.textContent = 'Italian Game: play Nf3'; });
  expect(await bottom()).toBeLessThanOrEqual(641);
  await page.goto('/repertoire');
  await expect(page.locator('#b-save')).toBeVisible();
  expect(await page.evaluate(() => document.getElementById('build-btns').getBoundingClientRect().bottom + scrollY)).toBeLessThanOrEqual(641);
});

test('two tabs on the repertoire know each other’s lines', async ({ page, context }) => {
  await newAccount(page);
  const two = await context.newPage(), lines = p => p.evaluate(() => window.__rep.R.white.map(l => l.moves.join(' ')));
  for (const p of [page, two]) { await p.goto('/repertoire'); await p.waitForFunction(() => window.__rep); await p.waitForLoadState('networkidle'); }
  await page.evaluate(() => window.__rep.addLine(['e2e4', 'e7e5'], 'One'));
  await expect.poll(() => lines(two), { timeout: 10_000 }).toEqual(['e2e4 e7e5']);
});

test('Bughouse: both clocks start with the first move of the game', async ({ page }) => {
  await newAccount(page);
  await page.goto('/bughouse');
  await page.waitForFunction(() => window.__bug);
  await page.locator('#b-time').selectOption({ index: 1 });
  await page.evaluate(() => { const b = document.getElementById('b-color'); if (b) b.value = 'white'; });
  await page.evaluate(() => window.__bug.newGame());
  await page.waitForFunction(() => window.__bug.G && window.__bug.G.boards.some(b => b.ucis.length), null, { timeout: 60_000 });
  const { base, started } = await page.evaluate(() => ({ base: window.__bug.G.base, started: window.__bug.G.boards.map(b => b.started) }));
  expect(base).toBeGreaterThan(0);
  expect(started).toEqual([true, true]);
});

test('the GIF maker counts moves from where the game starts', async ({ page }) => {
  await asGuest(page);
  await page.goto('/gif');
  await page.waitForFunction(() => window.__gifReady);
  await page.evaluate(() => { document.querySelector('#pgn').value = '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 20"]\n\n20... Kd7 21. e4 Kd6 22. Kd2 Kc5 *'; });
  expect(await page.evaluate(() => { document.querySelector('#from').value = '21'; document.querySelector('#to').value = '21'; const o = window.__gifOptions(); return [o.from, o.to]; })).toEqual([1, 3]);
});

test('a login that has run out says so on the pages with a menu and on the first page', async ({ page, context }) => {
  await newAccount(page);
  await page.goto('/puzzles');
  await expect(page.locator('#nv-user')).toBeVisible();
  await page.waitForFunction(() => localStorage.getItem('cb-owner'));
  await context.clearCookies();
  await page.goto('/');
  await expect(page.locator('#out')).toBeVisible();
  await asGuest(page);
  await page.goto('/puzzles');
  await expect(page.locator('#nv-out')).toContainText('You are logged out');
  await page.locator('#nv-out button').click();
  await page.reload();
  await expect(page.locator('#nv-login')).toHaveJSProperty('hidden', false);
  await expect(page.locator('#nv-out')).toHaveCount(0);
});

test('a visitor who never had an account isn’t told they are logged out', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#out')).toBeHidden();
  await asGuest(page);
  await page.goto('/puzzles');
  await expect(page.locator('#nv-login')).toHaveJSProperty('hidden', false);
  await expect(page.locator('#nv-out')).toHaveCount(0);
});

test('traps and checkmates learned before signing up are in the new account at once', async ({ page }) => {
  await page.goto('/login?signup=1');
  const [trap, mate] = ['traps', 'mates'].map(f => { const x = JSON.parse(readFileSync(new URL(`../src/${f}-data.json`, import.meta.url))); return (Array.isArray(x) ? x : Object.values(x).find(Array.isArray))[0].id; });
  await page.evaluate(([t, m]) => { localStorage.setItem('cb-traps', JSON.stringify([t])); localStorage.setItem('cb-mates', JSON.stringify([m])); }, [trap, mate]);
  await page.locator('#s-user').fill('early' + Date.now().toString(36));
  await page.locator('#s-pass').fill(PASSWORD);
  await page.locator('form:visible button[type=submit]').click();
  await expect.poll(async () => (await get(page, '/api/traps')).done).toEqual([trap]);
  await expect.poll(async () => (await get(page, '/api/mates')).done).toEqual([mate]);
});

test('the list of traps keeps the place of someone who uses the keyboard', async ({ page }) => {
  await asGuest(page);
  await page.goto('/traps');
  const second = page.locator('[data-pick]').nth(1), id = await second.getAttribute('data-pick');
  await second.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(`[data-pick="${id}"]`)).toBeFocused();
});

test('P reads the pieces out in the page’s own language', async ({ page, context }) => {
  await asGuest(page);
  await page.goto('/board');
  await page.evaluate(() => { localStorage.setItem('cb-lang', 'de'); document.cookie = 'cb_lang=de; path=/'; });
  await page.reload();
  await page.waitForFunction(() => window.__chessApp && window.cbWords);
  await page.locator('.bk [tabindex="0"]').focus();
  await page.keyboard.press('p');
  await expect(page.locator('.bk [role=status]')).toContainText('e1 weißer König');
});
