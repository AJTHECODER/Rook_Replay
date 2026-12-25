// Today's practice: a new player gets a full session, and a player with a history gets their own mistakes in it.
import { devices } from '@playwright/test';
import { test, expect, newAccount, post, square, drag } from './helpers.mjs';

const start = page => page.getByRole('button', { name: /^(Start|Continue)$/ });
const day = page => page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
const saved = async page => (await page.request.get('/api/training?today=' + await day(page))).json();
const NAMES = uci => [uci.slice(0, 2), uci.slice(2, 4)];

// Waits until it is the player's turn, and says which move the step wants ('' when the step is done).
async function wanted(page) {
  await page.waitForFunction(() => window.__training);
  let uci;
  await expect.poll(async () => (uci = await page.evaluate(() => {
    const { ctl, step } = window.__training, S = ctl.state;
    return S.done ? '' : S.busy ? null : step.pz.moves[S.idx];
  }))).not.toBeNull();
  return uci;
}
async function solveStep(page) {
  for (let uci; (uci = await wanted(page));) { const [a, b] = NAMES(uci); await square(page, a).click(); await square(page, b).click(); }
}
async function finishSession(page) {
  const n = await page.evaluate(() => window.__training.plan.items.length);
  for (let i = await page.evaluate(() => window.__training.i); i < n; i++) {
    await expect(page.locator('#s-count')).toHaveText(`Step ${i + 1} of ${n}`);
    await solveStep(page);
    await page.locator('#b-next').click();
  }
  return n;
}

test('a new player with no games gets a full session, can leave and come back, and finishes it', async ({ page }) => {
  await newAccount(page);
  await page.goto('/training');
  await expect(page.locator('#overview')).toContainText('Warm-up');
  await expect(page.locator('#overview')).toContainText('level test');
  await start(page).click();
  await solveStep(page);
  await page.locator('#b-next').click();
  await expect(page.locator('#s-count')).toHaveText('Step 2 of 9');
  const before = (await saved(page)).plan;
  await page.reload();
  await expect(page.locator('#overview')).toContainText('1 of 3 done');
  await start(page).click();
  await expect(page.locator('#s-count')).toHaveText('Step 2 of 9');
  expect((await saved(page)).plan).toEqual(before);
  await finishSession(page);
  await expect(page.locator('#overview')).toContainText('9 of 9 right first time');
  await page.reload();
  await expect(page.locator('#overview')).toContainText('Done!');
  await expect(start(page)).toHaveCount(0);
});

test('mistakes from your games and your openings are in it, and how they went is saved', async ({ page }) => {
  await newAccount(page);
  // 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6: White played d3 and missed Qxf7 mate.
  const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  await post(page, '/api/mistakes', { items: [{ fen, posKey: fen.split(' ').slice(0, 4).join(' '), moves: ['h5f7'], alt: 'c4f7', played: 'd2d3', playedSan: 'd3', bestSan: 'Qxf7#', cls: 'blunder', moveNo: 4, color: 'white', label: 'Test game', date: Date.now() }], today: new Date(Date.now() - 864e5).toISOString().slice(0, 10) });
  const r = await page.request.put('/api/repertoire', { data: { data: { white: [{ name: 'Italian Game', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'] }], black: [], cards: {} } } });
  expect(r.ok()).toBe(true);
  await page.goto('/training');
  await expect(page.locator('#overview')).toContainText('1 position from your own games and 2 puzzles to warm up');
  await expect(page.locator('#overview')).toContainText('Your openings');
  await start(page).click();
  await expect(page.locator('#s-title')).toHaveText('From your own game');
  // A wrong move counts as a miss; then the right one, dragged.
  await square(page, 'd2').click(); await square(page, 'd3').click();
  await expect(page.locator('#status')).toContainText('Not the best move');
  await page.waitForTimeout(800); // the red square goes away
  await drag(page, 'h5', 'f7');
  await expect(page.locator('#s-after')).toContainText('In the game you played d3. Best was Qxf7#.');
  await expect(page.locator('.mp-ghost')).toHaveCount(0);
  await expect(page.locator('#s-back')).toHaveText('This one comes back tomorrow.');
  await page.locator('#b-next').click();
  await finishSession(page);
  await expect(page.locator('#overview')).toContainText('8 of 9 right first time');
  expect((await saved(page)).results['0']).toBe(0);
  const mistakes = await (await page.request.get('/api/mistakes')).json();
  expect(mistakes.counts).toMatchObject({ total: 1, learned: 0 });
  const cards = Object.values((await (await page.request.get('/api/repertoire')).json()).data.cards);
  expect(cards.map(c => c.box)).toEqual([1, 1]);
});

test('every lesson exercise works as a step', async ({ page }) => {
  await newAccount(page);
  await page.goto('/training');
  await start(page).click();
  await wanted(page);
  const bad = await page.evaluate(() => {
    const T = window.__training, out = [];
    for (const l of T.LESSONS) l.exercises.forEach((x, i) => { const p = T.exercisePuzzle(x); if (!p.moves.length || p.moves.some(u => !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) || p.moves.length % 2 === 0) out.push(`${l.id} ${i + 1}`); });
    return out;
  });
  expect(bad).toEqual([]);
});

test('the practice API refuses bad steps', async ({ page }) => {
  await newAccount(page);
  await page.goto('/training');
  const today = await day(page);
  for (const data of [{ today, items: [] }, { today, items: [{ part: 'review', kind: 'puzzle', id: '<b>' }] }, { today: '2001-01-01', items: [{ part: 'review', kind: 'puzzle', id: 'abcde' }] }])
    expect((await page.request.post('/api/training', { data })).status()).toBe(400);
  expect((await page.request.post('/api/training/step', { data: { today, i: 99, r: 1 } })).status()).toBe(400);
});

// A lesson is only in the practice on some days, so it is asked for here on every day.
test('the practice API takes a lesson step, and only of a lesson that exists', async ({ page }) => {
  await newAccount(page);
  await page.goto('/training');
  const today = await day(page), start = id => page.request.post('/api/training', { data: { today, items: [{ part: 'tactic', kind: 'lesson', id }] } });
  expect((await start('no-such-lesson')).status()).toBe(400);
  const r = await start('rook');
  expect(r.status()).toBe(200);
  expect((await r.json()).plan.items[0]).toMatchObject({ kind: 'lesson' });
});

test.describe('on a phone', () => {
  const { viewport, userAgent, deviceScaleFactor } = devices['iPhone 15'];
  test.use({ viewport, userAgent, deviceScaleFactor, hasTouch: true });
  test('it fits, and the board keeps the finger', async ({ page }) => {
    await newAccount(page);
    await page.goto('/training');
    await start(page).click();
    await expect(page.locator('#board .mp-board')).toHaveCSS('touch-action', 'none');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});
