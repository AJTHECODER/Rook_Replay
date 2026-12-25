// Puzzle duels (/duel and /duel/<id>): the same five puzzles for everyone, each at their own time, with the clock on the server.
import { test, expect, newAccount, post, tap, asGuest, PASSWORD } from './helpers.mjs';

const BANDS = { easy: [600, 900], medium: [1200, 1500], hard: [1800, 2200] };
const square = s => s.slice(0, 2);
// The answers, looked up in the puzzle files by the position after the first moves (the page never gets them).
async function answers(page, level = 'easy') {
  const all = (await Promise.all(BANDS[level].map(async b => (await page.request.get(`/data/puzzles/r${String(b).padStart(4, '0')}.json`)).json()))).flat();
  const key = fen => fen.split(' ').slice(0, 2).join(' ');
  const byStart = new Map(all.map(p => [key(p[1]) + p[2].split(' ')[0], p[2].split(' ')]));
  return p => byStart.get(key(p.fen) + p.last);
}
const make = async (page, level = 'easy') => (await post(page, '/api/duels', { level })).id;
const state = async (page, id) => (await page.request.get('/api/duels/' + id)).json();
// Plays a whole duel by asking the server directly. wrong: how many wrong moves to make in the first puzzle.
async function finish(page, id) {
  const find = await answers(page);
  for (let i = 0; i < 5; i++) {
    let v = await post(page, `/api/duels/${id}/start`);
    const line = find(v.puzzle);
    for (let k = 1; k < line.length; k += 2) { const r = await post(page, `/api/duels/${id}/move`, { uci: line[k], ver: v.you.ver }); expect(r.right).toBe(true); v = r.view; if (r.end) break; }
  }
  return state(page, id);
}
// A move that can be played but isn't the answer. It leaves the position as it was, so the same one can be sent again (again: that move).
// The server sends the position before the other side's last move, so the player has the other colour.
async function wrongMove(page, id, ver, right, again) {
  const { puzzle: { fen } } = await state(page, id), [rows, side] = fen.split(' ');
  const mine = [], all = [];
  rows.split('/').forEach((row, r) => { let f = 0; for (const c of row) { if (c > '0' && c < '9') { f += +c; continue; } if ((c === c.toUpperCase()) === (side === 'b')) mine.push('abcdefgh'[f] + (8 - r)); f++; } });
  for (const a of 'abcdefgh') for (let r = 1; r < 9; r++) all.push(a + r);
  for (const uci of again ? [again] : mine.flatMap(from => all.filter(to => to !== from && from + to !== right.slice(0, 4)).map(to => from + to))) {
    const r = await page.request.post(`/api/duels/${id}/move`, { data: { uci, ver } });
    if (r.ok()) { const j = await r.json(); if (!j.right) return { ...j, uci }; throw new Error('another checkmate'); }
  }
  throw new Error('no wrong move found in ' + fen);
}

test('a duel by link: both play the same puzzles on the board and see their times next to each other', async ({ page, friend }) => {
  test.slow();
  const maker = await newAccount(page);
  await page.goto('/puzzles?mode=battle');
  await page.getByRole('link', { name: 'Send a puzzle duel' }).click();
  await page.getByRole('button', { name: 'Make a duel' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your puzzle duel');
  const link = await page.getByLabel('Link to the duel').inputValue(), id = link.split('/').pop();
  await expect(page.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute('href', new RegExp('^https://wa\\.me/\\?text=.*' + encodeURIComponent(link)));
  const mine = await finish(page, id);

  await friend.goto(link);
  await expect(friend.getByRole('heading', { level: 1 })).toHaveText(`${maker} wants a puzzle duel with you`);
  await expect(friend.locator('main')).toContainText(`Finished already: ${maker}.`);
  const find = await answers(friend);
  await friend.getByRole('button', { name: 'Start' }).click();
  for (let i = 0; i < 5; i++) {
    await expect(friend.getByRole('heading', { level: 1 })).toHaveText(`Puzzle ${i + 1} of 5`);
    const v = await state(friend, id), line = find(v.puzzle);
    expect(JSON.stringify(v), 'the answer and the others’ times are not sent').not.toMatch(/answer|total/);
    for (let k = 1; k < line.length; k += 2) {
      await expect.poll(() => friend.evaluate(n => { const s = window.__du.state; return s.done || (!s.busy && s.idx >= n); }, (k + 1) / 2)).toBe(true);
      if (await friend.evaluate(() => window.__du.state.done)) break;
      await tap(friend, square(line[k]), line[k].slice(2, 4));
    }
    await expect(friend.locator('#status')).toContainText('Solved in');
    await friend.locator('#b-next').click();
  }
  await expect(friend.locator('.who')).toHaveCount(2);
  await expect(friend.locator('.who.you .set li.ok')).toHaveCount(5);
  await expect(friend.locator('main')).toContainText(maker);
  await expect(friend.getByRole('link', { name: 'Make a free account' })).toHaveAttribute('href', `/login?signup=1&ref=${maker}&next=/duel/${id}`);
  await page.goto(link);
  await expect(page.locator('.who')).toHaveCount(2);
  await expect(page.locator('main')).toContainText('Guest 1');
  expect((await state(page, id)).players.find(p => p.you).total).toBe(mine.players[0].total);
  await page.goto('/duel');
  await expect(page.locator('#list')).toContainText('1 other finished');
});

test('a wrong move costs 15 seconds, giving up shows the answer, and a reload keeps the clock', async ({ page }) => {
  await newAccount(page);
  const id = await make(page), find = await answers(page);
  await page.goto('/duel/' + id);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('#clock')).toHaveText(/^0:0\d$/);
  const v = await state(page, id), line = find(v.puzzle);
  const j = await wrongMove(page, id, v.you.ver, line[1]);
  expect(j.view.puzzle.used).toBeGreaterThan(15);
  expect(j.answer).toBeUndefined();
  await page.reload();
  await expect(page.locator('#clock')).toHaveText(/^0:[1-5]\d$/);
  await page.locator('#b-giveup').click();
  await page.getByRole('button', { name: 'Give up? It counts as 3:00' }).click();
  await expect(page.locator('#status')).toContainText('Not solved, so it counts as 3:00.');
  await expect(page.locator('.set li.no')).toHaveText('✗ 3:00');
  expect((await state(page, id)).you.results).toEqual([[0, 180, 1]]);
  await page.locator('#b-next').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Puzzle 2 of 5');
});

test('guessing ends the puzzle, also with many moves at the same moment', async ({ page }) => {
  await newAccount(page);
  const id = await make(page), find = await answers(page);
  let v = await post(page, `/api/duels/${id}/start`), last;
  const line = find(v.puzzle), first = await wrongMove(page, id, v.you.ver, line[1]);
  // The same state sent many times: only the first one is looked at.
  const many = await Promise.all(Array.from({ length: 6 }, () => post(page, `/api/duels/${id}/move`, { uci: line[1], ver: v.you.ver })));
  expect(many.every(r => r.stale && r.right === undefined)).toBe(true);
  v = first.view;
  const both = await Promise.all([1, 2, 3].map(() => post(page, `/api/duels/${id}/move`, { uci: line[1], ver: v.you.ver })));
  expect(both.filter(r => r.right)).toHaveLength(1);
  v = await state(page, id);
  if (v.puzzle) v = (await post(page, `/api/duels/${id}/giveup`, { ver: v.you.ver })).view;
  v = await post(page, `/api/duels/${id}/start`);
  const n = v.you.results.length, right = find(v.puzzle)[1];
  for (let i = 0; i < 12 && v.puzzle; i++) { last = await wrongMove(page, id, v.you.ver, right, last && last.uci); v = last.view; }
  expect(v.you.results[n][0]).toBe(0);
  expect(v.you.results[n][1]).toBe(180);
  expect(last.answer[0]).toBe(right);
});

test('one go each; an account made afterwards keeps the result; times stay hidden until you finish', async ({ page, friend, browserName }) => {
  await newAccount(page);
  const id = await make(page);
  const theirs = await finish(friend, id);
  expect(theirs.players[0]).toMatchObject({ name: 'Guest 1', you: true, done: true });
  expect((await post(friend, `/api/duels/${id}/start`)).you.done).toBe(true);
  const before = await state(page, id);
  expect(before.players).toEqual([{ name: 'Guest 1', you: false, done: true }]);
  const name = 'd' + Date.now().toString(36) + browserName[0];
  await post(friend, '/api/signup', { username: name, password: PASSWORD, code: 'TESTPLAY' });
  expect((await state(friend, id)).players[0]).toMatchObject({ name, you: true, total: theirs.players[0].total });
});

test('making a duel needs an account, and a wrong or blocked link says so', async ({ page, friend }) => {
  await asGuest(friend);
  await friend.goto('/duel');
  await expect(friend.getByRole('link', { name: 'Sign up or log in' })).toHaveAttribute('href', '/login?signup=1&next=/duel');
  expect((await friend.request.post('/api/duels', { data: { level: 'easy' } })).status()).toBe(401);
  await newAccount(page);
  expect((await page.request.post('/api/duels', { data: { level: 'constructor' } })).status()).toBe(400);
  const id = await make(page, 'hard'), other = await newAccount(friend);
  const html = await (await page.request.get('/duel/doesnotexist', { headers: { accept: 'text/html' } })).text();
  expect(html).toContain('"gone":true');
  const preview = await (await friend.request.get('/duel/' + id)).text();
  expect(preview).toContain('wants a puzzle duel with you"');
  await post(page, '/api/friends', { action: 'block', name: other });
  expect((await friend.request.get('/duel/' + id)).status()).toBe(404);
  expect((await friend.request.post(`/api/duels/${id}/start`, { data: {} })).status()).toBe(403);
});
