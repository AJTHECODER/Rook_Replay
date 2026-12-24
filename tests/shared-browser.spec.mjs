// One phone or computer, more than one player: progress kept in the browser belongs to the player who made it.
import { test, expect, newAccount, PASSWORD, post } from './helpers.mjs';

const lessons = async page => (await (await page.request.get('/api/lessons/done')).json()).done;
const repertoire = async page => (await (await page.request.get('/api/repertoire')).json()).data;
const LINE = { white: [{ name: 'Ruy Lopez', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'] }], black: [], cards: {} };
async function logOut(page) {
  await page.locator('#nv-user').click();
  await page.locator('#ub-logout').click();
  await page.waitForURL('**/login');
}
async function logIn(page, username) {
  await page.locator('#l-user').fill(username);
  await page.locator('#l-pass').fill(PASSWORD);
  await page.locator('#f-login button[type=submit]').click();
  await page.waitForURL(url => url.pathname !== '/login');
}
// Everything a page could hand to the next player.
async function visitAll(page) {
  for (const url of ['/lessons', '/coach', '/repertoire', '/board']) { await page.goto(url); await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1); await page.waitForTimeout(1000); }
}

test('the next player on the same browser starts empty, and the first one finds everything back', async ({ page, friend }) => {
  const ben = await newAccount(friend); // an account that is already there, with nothing in it
  const anna = await newAccount(page);
  await post(page, '/api/lessons/done', { ids: ['fork', 'pin'] });
  await page.request.put('/api/repertoire', { data: { data: LINE } });
  await page.goto('/lessons');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('rook-replay-lessons'))).toContain('fork');
  await page.evaluate(l => {
    localStorage.setItem('rook-replay-repertoire', JSON.stringify(l));
    localStorage.setItem('cb-coach', JSON.stringify({ name: 'AnnaCoach' }));
    localStorage.setItem('rook-replay-coords', JSON.stringify({ white: 31 })); // only kept in the browser
  }, LINE);
  await logOut(page);
  await logIn(page, ben);
  await visitAll(page);
  expect(await lessons(page)).toEqual([]);
  expect(await repertoire(page)).toBeFalsy();
  expect((await (await page.request.get('/api/coach')).json()).coach).toBeFalsy();
  expect(await page.evaluate(() => localStorage.getItem('rook-replay-coords'))).toBe(null);
  await logOut(page);
  await logIn(page, anna);
  await page.goto('/lessons');
  expect((await lessons(page)).sort()).toEqual(['fork', 'pin']);
  expect(await page.evaluate(() => localStorage.getItem('rook-replay-coords'))).toContain('31');
});

test('a visitor’s progress still goes along to their new account', async ({ page }) => {
  await page.goto('/lessons');
  await page.evaluate(() => localStorage.setItem('rook-replay-lessons', JSON.stringify({ fork: true })));
  await newAccount(page);
  await page.goto('/lessons');
  await expect.poll(() => lessons(page)).toEqual(['fork']);
});

test('without logging out first (an old login that ran out), the next player starts empty too', async ({ page, friend }) => {
  const ben = await newAccount(friend);
  await newAccount(page);
  await post(page, '/api/lessons/done', { ids: ['fork'] });
  await page.goto('/lessons');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cb-owner'))).toBeTruthy();
  await page.context().clearCookies();
  await page.goto('/login');
  await logIn(page, ben);
  await visitAll(page);
  expect(await lessons(page)).toEqual([]);
});

test('a tab left open by the last player starts again as the next one', async ({ page, friend }) => {
  const ben = await newAccount(friend);
  await newAccount(page);
  await page.request.put('/api/repertoire', { data: { data: LINE } });
  const old = await page.context().newPage();
  await old.goto('/repertoire');
  await expect(old.locator('body')).toContainText('Ruy Lopez');
  await page.goto('/lessons');
  await logOut(page);
  await expect.poll(() => new URL(old.url()).pathname).toBe('/login'); // a page for members only
  await logIn(page, ben);
  await old.goto('/repertoire');
  await expect(old.locator('#nv-member:not([hidden])')).toHaveCount(1);
  await expect(old.locator('body')).not.toContainText('Ruy Lopez');
  expect(await repertoire(page)).toBeFalsy();
});

test('an unfinished game is still there after a visitor used the board', async ({ page }) => {
  const anna = await newAccount(page);
  const moves = () => page.evaluate(() => JSON.parse(localStorage.getItem('chess960-vs-stockfish-v1')).moves.slice(0, 1).join());
  await page.goto('/board?story=1&color=white');
  await expect(page.locator('#nv-member:not([hidden])')).toHaveCount(1);
  await page.evaluate(() => { const k = 'chess960-vs-stockfish-v1', s = JSON.parse(localStorage.getItem(k)); s.moves = ['g1f3', 'g8f6']; addEventListener('pagehide', () => localStorage.setItem(k, JSON.stringify(s))); });
  await page.goto('/lessons');
  expect(await moves()).toBe('g1f3');
  await logOut(page);
  await page.request.get('/guest', { maxRedirects: 0 });
  await page.goto('/board');
  await page.evaluate(() => { const k = 'chess960-vs-stockfish-v1', s = JSON.parse(localStorage.getItem(k)) || {}; s.moves = ['a2a4', 'a7a5']; addEventListener('pagehide', () => localStorage.setItem(k, JSON.stringify(s))); });
  await page.goto('/login');
  await logIn(page, anna);
  expect(await moves()).toBe('g1f3');
});
