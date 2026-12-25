// Rivals: the score between two friends, who can see it, and challenging the friend again.
import { crowdTest as test, expect, post, newAccount } from './helpers.mjs';
import { bestGame, rivalry } from '../src/rivals-core.js';

const get = async (p, url) => (await p.request.get(url)).json();
const rival = (p, name) => p.request.get('/api/friends/rival?u=' + encodeURIComponent(name));
async function befriend(a, b) {
  await post(a, '/api/friends', { action: 'add', name: b.name });
  await post(b, '/api/friends', { action: 'accept', name: a.name });
}
// A whole game: the moves, and then `quits` resigns.
async function game(white, black, moves, quits) {
  const { id } = await post(white, '/api/online', { minutes: 0, increment: 0, variant: 'standard', color: 'white' });
  await post(black, `/api/online/${id}/join`);
  for (const [i, uci] of moves.split(' ').filter(Boolean).entries()) await post(i % 2 ? black : white, `/api/online/${id}/move`, { uci, ply: i });
  if (quits) await post(quits, `/api/online/${id}/resign`);
  return id;
}
const FOOLS = 'f2f3 e7e5 g2g4 d8h4', SCHOLARS = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7';

test('scores, runs and best games are added up right', () => {
  let t = 0;
  const g = (r, termination = 'Resignation', plies = 20, white = true) => ({ id: ++t, white, result: { w: white ? '1-0' : '0-1', l: white ? '0-1' : '1-0', d: '1/2-1/2' }[r], termination, plies, t });
  const games = list => [...list].map((r, i) => g(r, undefined, 20, i % 2 === 0));
  expect(rivalry([])).toMatchObject({ won: 0, drawn: 0, lost: 0, last: null, run: { longest: 0, now: 0 }, best: null });
  expect(rivalry(games('wwlwwwdw'))).toMatchObject({ won: 6, drawn: 1, lost: 1, last: 'win', run: { longest: 3, now: 1 } });
  expect(rivalry(games('lww')).run).toEqual({ longest: 2, now: 2 });
  // The quickest checkmate, else the longest win, else the longest game.
  expect(bestGame([g('w', 'Time', 2), g('w', 'Checkmate', 41), g('w', 'Checkmate', 27), g('l', 'Checkmate', 4)])).toMatchObject({ plies: 27, why: 'mate' });
  expect(bestGame([g('w', 'Time', 2), g('w', 'Time', 60), g('l', 'Time', 90)])).toMatchObject({ plies: 60, why: 'win' });
  expect(bestGame([g('l', 'Time', 30), g('d', 'Draw agreed', 80)])).toMatchObject({ plies: 80, why: 'long' });
  expect(bestGame([g('w', 'Resignation', 4), g('l', 'Resignation', 9)])).toBe(null);
});

test('two friends see their score, also of games from before they were friends, and challenge each other from it', async ({ crowd }) => {
  test.setTimeout(120_000);
  const [ann, bob, cat] = await crowd(3);
  await game(ann, bob, SCHOLARS);
  await befriend(ann, bob);
  await ann.goto('/friends');
  await ann.getByRole('link', { name: 'Rivals: see your score' }).click();
  await ann.waitForURL('**/rivals?u=' + bob.name);
  await expect(ann.locator('#line')).toHaveText('You’re one win ahead.');
  const mate = await game(bob, ann, FOOLS);
  await game(ann, bob, 'e2e4 e7e5', bob);
  await game(ann, bob, 'd2d4 d7d5', ann);
  await game(ann, bob, 'd2d4', bob); // called off: Bob never moved
  await game(ann, cat, SCHOLARS);    // not Bob
  await ann.reload();
  await expect(ann.locator('h1')).toHaveText('You and ' + bob.name);
  await expect(ann.locator('#won')).toHaveText('3');
  await expect(ann.locator('#lost')).toHaveText('1');
  await expect(ann.locator('#line')).toContainText('You’re 2 wins ahead.');
  await expect(ann.locator('#games')).toHaveText('4 games');
  await expect(ann.locator('#r-n')).toHaveText('3 wins in a row');
  await expect(ann.locator('#b-text')).toHaveText(`Checkmate in 2 moves, your quickest against ${bob.name}.`);
  await expect(ann.locator('#board')).toHaveAttribute('aria-label', /queen/i);
  const { id } = await get(ann, `/api/online/${mate}/saved`);
  await expect(ann.locator('#b-see')).toHaveAttribute('href', '/board?review=' + id);

  // Bob is behind, and reads something kind.
  await bob.goto('/rivals?u=' + ann.name);
  await expect(bob.locator('#won')).toHaveText('1');
  await expect(bob.locator('#lost')).toHaveText('3');
  await expect(bob.locator('#line')).toHaveText('You won the last one. Keep going!');
  await expect(bob.locator('#best')).toBeHidden(); // his only win ended after a move each

  // A challenge from the page, seen on the friend's page, and the game starts for both.
  await ann.getByRole('button', { name: 'Challenge ' + bob.name }).click();
  await expect(ann.locator('#play')).toContainText(`Waiting for ${bob.name} · 10 min`);
  await ann.getByRole('button', { name: 'Cancel' }).click();
  await ann.getByRole('button', { name: 'Challenge ' + bob.name }).click();
  await expect(ann.locator('#play')).toContainText('Waiting for');
  await bob.reload();
  await expect(bob.locator('#play')).toContainText(`${ann.name} wants to play`);
  await bob.getByRole('button', { name: 'Play', exact: true }).click();
  await bob.waitForURL('**/play/*');
  await ann.waitForURL(bob.url());
});

test('only the two friends can open it, and everyone else gets the same answer', async ({ crowd }) => {
  const [ann, bob, cat] = await crowd(3);
  const admin = await cat.context().newPage(); // the same browser, now with an admin's account
  await game(ann, bob, SCHOLARS);
  const answer = async (p, name) => { const r = await rival(p, name); expect(r.status()).toBe(403); return r.json(); };
  const no = await answer(ann, 'nobody_here'); // no such player, or an account that was deleted
  expect(await answer(ann, bob.name)).toEqual(no); // played, but not friends
  expect(await answer(ann, ann.name)).toEqual(no);
  await befriend(ann, bob);
  expect((await rival(ann, bob.name)).status()).toBe(200);
  await ann.goto('/rivals?u=' + bob.name);
  await expect(ann.locator('#won')).toHaveText('1');

  // Removed, then friends again: the score is back.
  await post(bob, '/api/friends', { action: 'remove', name: ann.name });
  expect(await answer(ann, bob.name)).toEqual(no);
  expect(await answer(bob, ann.name)).toEqual(no);
  await ann.reload();
  await expect(ann.locator('#l-text')).toHaveText(no.error);
  await expect(ann.locator('#all')).toBeHidden();
  await befriend(ann, bob);
  expect(await (await rival(ann, bob.name)).json()).toMatchObject({ won: 1, lost: 0 });

  // Blocked: closed for both, also on a page that is still open, and nobody is told why.
  await ann.reload();
  await expect(ann.locator('#won')).toHaveText('1');
  await post(bob, '/api/friends', { action: 'block', name: ann.name });
  await ann.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(ann.locator('#all')).toBeHidden();
  expect(await answer(ann, bob.name)).toEqual(no);
  expect(await answer(bob, ann.name)).toEqual(no);

  // A deleted account.
  await post(bob, '/api/friends', { action: 'unblock', name: ann.name });
  await befriend(ann, bob);
  expect((await rival(ann, bob.name)).status()).toBe(200);
  const { id } = (await get(bob, '/api/me')).user || await get(bob, '/api/me');
  await newAccount(admin, { admin: true });
  expect((await admin.request.delete('/api/admin/users/' + id)).ok()).toBe(true);
  expect(await answer(ann, bob.name)).toEqual(no);
  await ann.goto('/friends');
  await expect(ann.locator('#l-fr')).toHaveText('No friends here yet.');
});

test('friends who never played, on a phone', async ({ crowd }) => {
  const [ann, bob] = await crowd(2);
  await befriend(ann, bob);
  await ann.setViewportSize({ width: 360, height: 700 });
  await ann.goto('/rivals?u=' + bob.name);
  await expect(ann.locator('#line')).toHaveText('No finished games yet. The first one starts your score!');
  await expect(ann.locator('#run')).toBeHidden();
  await expect(ann.locator('#best')).toBeHidden();
  await expect(ann.getByRole('button', { name: 'Challenge ' + bob.name })).toBeVisible();
  for (const url of ['/rivals?u=' + bob.name, '/friends']) {
    await ann.goto(url);
    await ann.waitForLoadState('networkidle');
    expect(await ann.evaluate(() => document.documentElement.scrollWidth), url).toBeLessThanOrEqual(360);
  }
});
