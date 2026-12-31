// Problems found by the daily check of 31 December 2026.
import { readFileSync } from 'node:fs';
import { test, expect, drag, newAccount, post, tap } from './helpers.mjs';
import { loadSrc } from './load-src.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'.split(' ');
const get = async (page, url) => (await page.request.get(url)).json();
const app = (page, fn, arg) => page.waitForFunction(() => window.__chessApp).then(() => page.evaluate(fn, arg));
const save = (page, more = {}) => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: MATE, player_color: 'white', preset: 'e800', result: 'win', termination: 'Checkmate', extra: '{}', ...more });
const wide = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('practice done without internet is saved when the internet is back', async ({ page }) => {
  await newAccount(page);
  await page.goto('/training');
  await page.locator('#b-start').click();
  const solve = async () => {
    for (;;) {
      const u = await page.waitForFunction(() => { const T = window.__training, S = T && T.ctl.state; return !S || (!S.done && S.busy) ? null : { u: S.done ? '' : T.step.pz.moves[S.idx] }; }).then(h => h.jsonValue()).then(x => x.u);
      if (!u) break;
      for (const q of [u.slice(0, 2), u.slice(2, 4)]) await page.locator(`#board .mp-sq[data-s="${'abcdefgh'.indexOf(q[0]) + 8 * (q[1] - 1)}"]`).click();
    }
    await expect(page.locator('#b-next')).toBeVisible();
  };
  const results = async () => Object.keys((await get(page, '/api/training?today=' + today)).results || {}).length;
  const today = await page.evaluate(() => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); });
  await solve();
  await expect.poll(results).toBe(1);
  await page.context().setOffline(true);
  for (let i = 0; i < 2; i++) { await page.locator('#b-next').click(); await expect(page.locator('#s-count')).toContainText(`Step ${i + 2} of`); await solve(); }
  await expect(page.locator('#unsaved')).toContainText('kept on this device');
  await page.context().setOffline(false);
  await expect.poll(results, { timeout: 30_000 }).toBe(3);
  await expect(page.locator('#unsaved')).toBeHidden();
});

test('a Vision record that waited on this device reaches the account', async ({ page }) => {
  await newAccount(page);
  await page.goto('/vision');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cb-owner'))).toBeTruthy();
  const kept = await page.evaluate(async src => { const m = await import(src); m.addWaiting(localStorage.getItem('cb-owner'), { url: '/api/vision/best', body: { drill: 'safe', score: 7 }, t: Date.now(), id: 'x1' }); return m.waitingHere().length; }, await asModule('waiting.js'));
  expect(kept).toBe(1);
  await page.reload();
  await expect.poll(async () => (await get(page, '/api/vision/best')).best.safe).toBe(7);
});
async function asModule(name) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [new URL('../src/' + name, import.meta.url).pathname], bundle: true, format: 'esm', write: false });
  return 'data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64');
}

test('the word filter lets ordinary words through and still stops disguised ones', async () => {
  const { roomTextProblem: no } = await loadSrc('text-check.js');
  for (const t of ['gg and u?', 'shh it is a secret', 'the Bulls hit 100 points', 'I got 5 hits', 'FK Partizan', 'S&T Chess', 'Peñíscola', 'Homework: puzzles 101 102 103 104', 'Next lessons: 5.1. 12.1. 19.1. 26.1.', 'my FIDE ID is 12345678']) expect(no(t), t).toBeFalsy();
  for (const t of ['f u c k', 'F&K you', 'FK You', 'FK YOU', 'f&k', 's h i t', 'sh it', 'call me 98765 43210', 'me@example.com']) expect(no(t), t).toBeTruthy();
});

test('a contrast theme keeps the two colours of the squares', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari has no contrast themes');
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/coords');
  await page.locator('#board [data-sq], #board [data-s]').first().waitFor();
  expect(await page.evaluate(() => new Set([...document.querySelectorAll('.sq, .mp-sq')].slice(0, 16).map(e => getComputedStyle(e).backgroundColor)).size)).toBeGreaterThan(1);
});

test('the quest for another variant starts it, also after a legend', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?legend=tal&level=600');
  await app(page, () => {});
  await page.goto('/board?variant=atomic');
  await expect(page.locator('#variant')).toBeEnabled();
  await expect(page.locator('#variant')).toHaveValue('atomic');
  page.on('dialog', d => d.accept());
  await page.locator('#new-game').click();
  await expect.poll(() => app(page, () => window.__chessApp.state.variant)).toBe('atomic');
});

test('openings are found without the right accents, apostrophes and numbers', async ({ page }) => {
  await newAccount(page);
  await page.goto('/repertoire');
  await page.waitForFunction(() => window.__rep);
  for (const [q, want] of [['Queen’s Gambit', /Queen's Gambit/], ['queens gambit', /Queen's Gambit/], ['Grunfeld', /Grünfeld/], ['Reti', /Réti/]]) { await page.locator('#search').fill(q); await expect(page.locator('#hits'), q).toContainText(want); }
  await page.goto('/database');
  await expect(page.locator('#db-status')).toContainText('games in the database');
  await page.locator('#t-openings').click();
  const count = async q => { await page.locator('#o-search').fill(q); await expect(page.locator('#o-count')).toContainText(/\d/); return page.locator('#o-count').textContent(); };
  expect(await count('e4 e5 nf3')).toMatch(/[1-9]/);
  expect(await count('1.e4 e5 2.Nf3')).toBe(await count('e4 e5 nf3'));
});

test('pages left open overnight get the new daily puzzle', async ({ page }) => {
  const late = new Date(); late.setHours(23, 58, 0, 0);
  await page.clock.install({ time: late });
  await page.goto('/embed/daily');
  await page.waitForFunction(() => window.__embed && window.__embed.id);
  const first = await page.locator('#date').textContent();
  await page.clock.fastForward(40 * 60_000);
  await expect(page.locator('#date')).not.toHaveText(first);
  const tab = await page.context().newPage(); await tab.clock.install({ time: late });
  await tab.goto('/puzzles?mode=daily');
  const id = () => tab.evaluate(() => window.__pz && window.__pz.P && window.__pz.P.id);
  await expect.poll(id).toBeTruthy();
  const old = await id();
  await tab.clock.fastForward(5 * 60_000); // somebody may still be thinking
  expect(await id()).toBe(old);
  await tab.clock.fastForward(40 * 60_000);
  await expect.poll(id).not.toBe(old);
});

test('Analysis: two tabs keep each other’s notes, and setting up a position leaves the game alone', async ({ page }) => {
  await newAccount(page);
  await page.goto('/analysis'); await page.waitForFunction(() => window.__an);
  const tab = await page.context().newPage(); await tab.goto('/analysis'); await tab.waitForFunction(() => window.__an);
  await tab.locator('#note').fill('about the start'); await tab.evaluate(() => window.__an.play('e2e4')); await tab.locator('#note').fill('after e4');
  await page.evaluate(() => window.__an.play('d2d4'));
  await page.locator('#note').fill('after d4');
  await tab.reload(); await tab.waitForFunction(() => window.__an);
  expect(await tab.evaluate(() => [Object.values(window.__an.A.notes).sort(), window.__an.A.moves])).toEqual([['about the start', 'after d4', 'after e4'], ['e2e4']]);
  await tab.close();
  await page.evaluate(() => { document.getElementById('b-reset').click(); for (const u of ['e2e4', 'e7e5', 'g1f3']) window.__an.play(u); });
  await page.locator('#b-edit').click();
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  await page.locator('#ed-cancel').click();
  expect(await page.evaluate(() => [window.__an.A.moves.length, window.__an.A.idx])).toEqual([3, 3]);
});

test('Explorer goes on after a third repetition, reads old files and says where a game breaks off', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  await app(page, () => window.__chessApp.loadPgnText('1. e4 e5 2. Nf3 Nc6 3. Ng1 Nb8 4. Nf3 Nc6 5. Ng1 Nb8 6. Nf3 Nc6 7. Bb5 a6 1-0'));
  await app(page, () => window.__chessApp.exploreGo(10));
  expect(await app(page, () => window.__chessApp.derived.outcome)).toBeFalsy();
  await tap(page, 'd2', 'd4');
  await expect.poll(() => app(page, () => window.__chessApp.state.explore.line.at(-1))).toBe('d2d4');
  const file = text => page.locator('#ex-file').setInputFiles({ name: 'g.pgn', mimeType: 'text/plain', buffer: Buffer.from(text, 'latin1') });
  await page.goto('/board'); await app(page, () => document.getElementById('open-explorer').click());
  await file('[White "Müller"]\n[Black "Pérez"]\n\n1. e4 e5 *\n\n[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Ke4 *\n');
  await expect(page.locator('.exg').first()).toContainText('Müller – Pérez');
  await page.locator('.exg').nth(1).click();
  await expect(page.locator('#flash')).toContainText('Note: the PGN');
});

test('the tablebase says that a ladder win won’t count', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board?ladder=0');
  await expect.poll(() => app(page, () => window.__chessApp.state.ladder)).toBe(0);
  const asked = page.waitForEvent('dialog').then(async d => { const m = d.message(); await d.dismiss(); return m; });
  await page.evaluate(() => { document.getElementById('tb-btn').onclick(); });
  expect(await asked).toContain('won’t count for the bot ladder');
});

test('a battle that ended early shows its result when the tab is opened again', async ({ page, friend }) => {
  await newAccount(page); await newAccount(friend);
  await page.goto('/puzzles?mode=battle');
  await page.locator('#bt-create').click(); await page.locator('#bt-url').waitFor();
  const id = new URL(page.url()).searchParams.get('battle');
  await post(friend, `/api/battles/${id}/join`);
  await expect.poll(() => page.evaluate(() => window.__pz.P && window.__pz.P.kind), { timeout: 25_000 }).toBe('battle');
  await page.locator('#t-rated').click();
  for (const p of [friend, page]) await post(p, `/api/battles/${id}/score`, { score: 0, misses: 3, done: true });
  await page.evaluate(() => { window.__said = []; new MutationObserver(() => window.__said.push(document.getElementById('status').textContent)).observe(document.getElementById('status'), { childList: true, subtree: true, characterData: true }); });
  await page.locator('#t-battle').click();
  await expect(page.locator('#bt-new')).toBeVisible();
  await page.waitForTimeout(1500);
  expect((await page.evaluate(() => window.__said)).filter(t => /Waiting for/.test(t))).toEqual([]);
});

test('the best win of the week is one without help or odds, for Stats and for the coach', async ({ page }) => {
  await newAccount(page, { admin: true });
  await save(page, { extra: '{"odds":"none"}' });
  await save(page, { preset: 'e2000', extra: '{"hints":2}' });
  await save(page, { preset: 'e2500', start_fen: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', extra: '{"odds":"queen"}' });
  expect((await get(page, '/api/progress')).week.bestWin.opp).toBe(800);
  await page.addInitScript(() => localStorage.setItem('cb-coach-paused', '1'));
  await page.goto('/coach/ask');
  await page.getByLabel('Ask me anything about chess').fill('what was my best win'); await page.keyboard.press('Enter');
  await expect(page.locator('#answer h2')).toHaveText('Your strongest win: Stockfish 800');
});

test('the coach: questions about somebody else, "last month" and first games', async () => {
  const Q = await loadSrc('coach-questions.js'), OPENINGS = JSON.parse(readFileSync(new URL('../public/data/openings.json', import.meta.url), 'utf8')), WED = new Date(2026, 11, 30);
  const mine = q => { const x = Q.aboutMine(q, WED); return x && [x.ask, x.when, x.from, x.to].filter(Boolean).join(' '); };
  for (const q of ['how many times did my opponent castle', 'how many draws were offered']) expect(mine(q), q).toBeNull();
  expect(mine('how many games did I win in the last month')).toMatch(/2026-11-30 2026-12-30|2026-12-01 2026-12-30/);
  const opening = q => { const x = Q.aboutOpening(q, OPENINGS); return x && x.line.join(' '); };
  expect(opening('queens gambit')).toBe('d4 d5 c4'); expect(opening('Slav')).toBe('d4 d5 c4 c6');
});

test('the coach: a second tap opens nothing, and logged out it says so', async ({ page }) => {
  await newAccount(page, { admin: true });
  const { id } = await save(page);
  await post(page, '/api/reviewed', { id, brilliant: 0, great: 0, counts: { best: 1, good: 1, mistake: 1 } });
  await page.addInitScript(() => localStorage.setItem('cb-coach-paused', '1'));
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/coach/ask');
  await page.getByRole('button', { name: 'How good were my moves?' }).click();
  await page.waitForTimeout(500);
  const kind = page.locator('[data-kind=best]'); await kind.scrollIntoViewIfNeeded();
  const b = await kind.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(600);
  expect(new URL(page.url()).pathname).toBe('/coach/ask');
  await page.context().clearCookies();
  await page.getByRole('button', { name: 'Players', exact: true }).click();
  await page.getByLabel('Ask me anything about chess').fill('Tal'); await page.keyboard.press('Enter');
  await expect(page.locator('#l-answer')).toContainText('You are logged out.');
});

test('the coach stays silent while a rated game with a clock goes on in another tab', async ({ page }) => {
  await newAccount(page, { admin: true });
  const begin = async (p, opts) => {
    await p.goto('/board?story=1&color=white');
    await app(p, o => window.__chessApp.startGame('standard', 518, 'white', { mode: 'engine', ...o }), opts);
    await tap(p, 'e2', 'e4');
    await expect.poll(() => app(p, () => window.__chessApp.state.moves.length), { timeout: 30_000 }).toBeGreaterThan(1);
  };
  await begin(page, { tc: '10+0' });
  const tab = await page.context().newPage(); await begin(tab, { tc: 'none', odds: 'queen' });
  await tab.goto('/coach/ask');
  await tab.getByRole('button', { name: 'Openings', exact: true }).click(); await tab.getByRole('button', { name: 'French Defense' }).click();
  await expect(tab.locator('#l-answer h2')).toHaveText('Finish your game first');
});

test('a tournament with long names fits a small phone', async ({ page, browser, baseURL }) => {
  const long = c => (c + 'ChessPlayerNumber').slice(0, 14) + Math.random().toString(36).slice(2, 8).padEnd(6, 'x');
  const others = await Promise.all([1, 2].map(() => browser.newContext({ baseURL, ignoreHTTPSErrors: true, serviceWorkers: 'block' }))), [b, c3] = await Promise.all(others.map(c => c.newPage()));
  for (const [p, c] of [[page, 'Anna'], [b, 'Bela'], [c3, 'Cleo']]) await post(p, '/api/signup', { username: long(c), password: 'a-test-password', code: 'TESTPLAY' });
  const { id } = await post(page, '/api/tournaments', { name: 'Schulschachmeisterschaftsturnier 4B', minutes: 10, increment: 0, maxPlayers: 4 });
  for (const p of [b, c3]) await post(p, `/api/tournaments/${id}/join`);
  await post(page, `/api/tournaments/${id}/start`);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/tournaments/' + id);
  await expect(page.locator('#t-games .g').first()).toBeVisible();
  expect(await wide(page)).toBeLessThanOrEqual(0);
  expect(await page.locator('#tour .tbl').evaluate(e => e.scrollWidth - e.parentElement.clientWidth)).toBeLessThanOrEqual(0);
  for (const c of others) await c.close();
});

test('pages for a visitor who never chose a look are dark, and the foot names no year', async ({ page }) => {
  for (const u of ['/openings/', '/learn/']) { await page.goto(u); await expect(page.locator('html'), u).toHaveAttribute('data-theme', 'dark'); }
  await page.goto('/'); await expect(page.locator('footer').last()).toContainText('© CheckBlitz');
});

test('Pawn to Queen: a quick tap on Finish after a dragged move is not taken for a double tap', async ({ page }) => {
  await page.request.get('/guest', { maxRedirects: 0 });
  await page.goto('/school'); await page.waitForFunction(() => window.__school);
  for (const name of ['I have never played chess', 'Go to the map']) await page.getByRole('button', { name }).click();
  // Safari doesn't always send a click after a drag.
  await page.evaluate(() => addEventListener('click', e => { if (e.target.closest('#board')) e.stopImmediatePropagation(); }, true));
  await page.getByRole('button', { name: 'Start the lesson' }).click();
  await drag(page, 'e4', 'd5');
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.locator('#say')).toContainText('You know the board and the king');
});
