// Friends watching a game live: who can, what they see and when, and how players turn it off.
import { crowdTest as test, expect, post, tap, pieceOn } from './helpers.mjs';

const LATE = 15000; // WATCH_DELAY in src/worker.js
const get = async (p, url) => (await p.request.get(url)).json();
const status = async (p, id) => (await p.request.get('/api/online/' + id)).status();
async function befriend(a, b) {
  await post(a, '/api/friends', { action: 'add', name: b.name });
  await post(b, '/api/friends', { action: 'accept', name: a.name });
}
async function move(p, id, uci) { await post(p, `/api/online/${id}/move`, { uci, ver: (await get(p, '/api/online/' + id)).ver }); }
// Ann (white) plays Bob. Cat is Ann's friend, Dan is nobody's.
async function setup(crowd, moves = ['e2e4', 'e7e5'], minutes = 5) {
  const [ann, bob, cat, dan] = await crowd(4);
  await befriend(ann, cat);
  const { id } = await post(ann, '/api/online', { minutes, increment: 0, variant: 'standard', color: 'white' });
  await post(bob, `/api/online/${id}/join`);
  for (const [i, m] of moves.entries()) await move(i % 2 ? bob : ann, id, m);
  return { ann, bob, cat, dan, id };
}

test('a friend opens the game from the friends list and sees the moves late', async ({ crowd }) => {
  test.setTimeout(120_000);
  const { ann, bob, cat, id } = await setup(crowd);
  await post(bob, `/api/online/${id}/chat`, { m: 1 });
  await cat.goto('/friends');
  await expect(cat.locator('#l-fr')).toContainText('Playing now');
  await cat.locator('#l-fr').getByRole('link', { name: 'Watch' }).click();
  await expect(cat.locator('#status-text')).toHaveText('👁 Watching live, 15 seconds behind');
  await expect(cat.locator('#name-bot')).toHaveText(ann.name);
  for (const el of ['#chat', '#b-resign', '#b-draw', '#watch', '#offer', '#invite', '#join']) await expect(cat.locator(el)).toBeHidden();

  // A move shows after the delay, not before, and nothing in the answer gives it away.
  await expect(cat.locator('#moves')).toContainText('e5', { timeout: 20_000 });
  await move(ann, id, 'g1f3');
  const at = Date.now();
  await post(ann, `/api/online/${id}/draw`, { action: 'offer' });
  const seen = await get(cat, '/api/online/' + id);
  expect(seen).toMatchObject({ moves: ['e2e4', 'e7e5'], drawOffer: null, chat: [], chatN: 0, you: null });
  expect(seen.clock.running).toBe(true);
  await expect(cat.locator('#moves')).toContainText('Nf3', { timeout: 25_000 });
  expect(Date.now() - at).toBeGreaterThan(LATE - 500);
  await expect.poll(() => pieceOn(cat, 'f3')).not.toBe('');

  // The players see that someone is there, and the board does nothing for the person watching.
  await bob.goto('/play/' + id);
  await expect(bob.locator('#watch-text')).toHaveText('👁 1 person is watching, a few seconds behind.');
  const { ver } = await get(ann, '/api/online/' + id);
  await tap(cat, 'e5', 'e4');
  for (const [action, data] of [['move', { uci: 'b8c6', ver }], ['resign', {}], ['draw', { action: 'accept' }], ['chat', { m: 1 }], ['watch', { on: false }], ['rematch', {}]]) {
    expect((await cat.request.post(`/api/online/${id}/${action}`, { data })).status(), action).toBe(403);
  }
  expect((await get(ann, '/api/online/' + id)).ver).toBe(ver);

  // The end comes late too.
  await post(ann, `/api/online/${id}/resign`);
  expect((await get(cat, '/api/online/' + id)).status).toBe('active');
  await expect(cat.locator('#over-text')).toContainText(`${bob.name} won — Resignation`, { timeout: 25_000 });
  const next = await post(ann, `/api/online/${id}/rematch`);
  await cat.locator('#b-rematch').click({ timeout: 25_000 });
  await cat.waitForURL('**/play/' + next.id);
  await expect(cat.locator('#name-bot')).toHaveText(ann.name);
});

test('strangers and blocked players can’t watch, and aren’t told why', async ({ crowd }) => {
  const { ann, bob, cat, dan, id } = await setup(crowd);
  expect(await status(cat, id)).toBe(200);
  await dan.goto('/play/' + id);
  await expect(dan.locator('#gone-text')).toHaveText('You can’t open this game');
  await expect(dan.locator('#gone-mine')).toBeHidden();
  const no = await get(dan, '/api/online/' + id);
  expect(Object.keys(no).sort()).toEqual(['error', 'gone', 'why']);
  // Bob blocks Cat, who is only Ann's friend.
  await post(bob, '/api/friends', { action: 'block', name: cat.name });
  expect(await get(cat, '/api/online/' + id)).toEqual(no);
  expect((await get(cat, '/api/friends')).live).toEqual([]);
  await post(bob, '/api/friends', { action: 'unblock', name: cat.name });
  expect(await status(cat, id)).toBe(200);
  await post(ann, '/api/friends', { action: 'remove', name: cat.name });
  expect(await status(cat, id)).toBe(403);
});

test('a player turns watching off for one game, and for all games', async ({ crowd }) => {
  const { ann, bob, cat, id } = await setup(crowd, ['e2e4', 'e7e5'], 0);
  await cat.goto('/play/' + id);
  await expect(cat.locator('#status-text')).toContainText('Watching live');
  await bob.goto('/play/' + id);
  await expect(bob.locator('#watch-text')).toContainText('1 person is watching');
  await bob.locator('#b-watch').click();
  await expect(bob.locator('#watch-text')).toHaveText('Nobody can watch this game.');
  await expect(cat.locator('#gone-text')).toBeVisible();
  // The other player can't turn it back on, and a move made with the version from before still counts.
  expect(await post(ann, `/api/online/${id}/watch`, { on: true })).toEqual({ watch: { open: false, n: 0, mine: false } });
  expect(await status(cat, id)).toBe(403);
  await move(ann, id, 'g1f3');
  await bob.locator('#b-watch').click();
  await expect(bob.locator('#watch-text')).toContainText('👁');
  expect(await status(cat, id)).toBe(200);

  await ann.goto('/settings');
  await expect(ann.locator('#w-now')).toContainText('On.');
  await ann.locator('#w-go').click();
  await expect(ann.locator('#w-now')).toContainText('Off.');
  expect(await status(cat, id)).toBe(403);
  expect((await get(cat, '/api/friends')).live).toEqual([]);
  await ann.reload();
  await expect(ann.locator('#w-now')).toContainText('Off.');
  await ann.goto('/play/' + id);
  await expect(ann.locator('#status-text')).toContainText('Waiting for');
  await expect(ann.locator('#watch')).toBeHidden();
  await ann.goto('/settings');
  await ann.locator('#w-go').click();
  await expect(ann.locator('#w-now')).toContainText('On.');
  expect(await status(cat, id)).toBe(200);
});

test('people in the same room can watch, and a guest who plays can turn it off', async ({ crowd, friend }) => {
  const [ann, bob, eve] = await crowd(3);
  const { id: room } = await post(ann, '/api/rooms', { name: 'Chess club' });
  const { code } = await get(ann, '/api/rooms/' + room);
  for (const p of [bob, eve]) await post(p, '/api/rooms/join', { code });
  await post(ann, `/api/rooms/${room}/challenge`, { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  const ch = (await get(bob, '/api/rooms/' + room)).challenges[0], id = ch.id || ch.game_id;
  await post(bob, `/api/online/${id}/join`);
  expect(await get(eve, '/api/online/' + id)).toMatchObject({ watching: { delay: 15 }, room: { name: 'Chess club' } });

  const link = await post(ann, '/api/online', { minutes: 0, increment: 0, variant: 'standard', color: 'white' });
  await friend.goto('/play/' + link.id);
  await friend.locator('#b-join').click();
  await expect(friend.locator('#watch-text')).toHaveText('👁 Friends can watch this game.');
  await befriend(ann, eve);
  expect((await get(eve, '/api/online/' + link.id)).black).toBe('Guest');
  await friend.locator('#b-watch').click();
  await expect(friend.locator('#watch-text')).toHaveText('Nobody can watch this game.');
  expect(await status(eve, link.id)).toBe(403);
});
