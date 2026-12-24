// A game and its chat are for the two people playing. People in the same room or tournament can look on, without the chat.
import { crowdTest as test, expect, post } from './helpers.mjs';

const get = async (p, url) => (await p.request.get(url)).json();
const ask = async (p, id) => { const r = await p.request.get('/api/online/' + id); return [r.status(), await r.json()]; };
const CLOCK = { minutes: 5, increment: 0, variant: 'standard', color: 'white' };
const talk = async (a, b, id) => { await post(a, `/api/online/${id}/chat`, { m: 0 }); await post(b, `/api/online/${id}/chat`, { m: 1 }); };
const LOOKING = { you: null, status: 'active', chat: [], chatN: 0, drawOffer: null };

test('someone who isn’t playing can’t open the game or read its chat from the link', async ({ crowd }) => {
  const [ann, bob, dan] = await crowd(3);
  const { id } = await post(ann, '/api/online', CLOCK);
  // Until somebody joins, the link is an invitation.
  await dan.goto('/play/' + id);
  await expect(dan.locator('#join-text')).toHaveText(`${ann.name} wants to play chess with you`);
  await post(bob, `/api/online/${id}/join`);
  await talk(ann, bob, id);
  await expect(dan.locator('#gone-text')).toHaveText('You can’t open this game');
  expect(await ask(dan, id)).toEqual([403, { error: 'You can’t open this game', gone: true, why: expect.stringContaining('Two people are already playing it') }]);
  await post(ann, '/api/friends', { action: 'block', name: dan.name });
  expect((await ask(dan, id))[0]).toBe(403);
  for (const p of [ann, bob]) expect((await get(p, '/api/online/' + id)).chat.map(c => c.m)).toEqual([0, 1]);
  await post(ann, `/api/online/${id}/resign`);
  expect(await ask(dan, id)).toEqual([403, { error: 'You can’t open this game', gone: true, why: expect.stringContaining('It is over') }]);
  expect((await ask(bob, id))[1]).toMatchObject({ you: 'black', status: 'aborted' });
});

test('people in the room can look on without the chat, unless they are blocked', async ({ crowd }) => {
  const [ann, bob, eve, dan] = await crowd(4);
  const { id: room } = await post(ann, '/api/rooms', { name: 'Chess club' });
  const { code } = await get(ann, '/api/rooms/' + room);
  for (const p of [bob, eve]) await post(p, '/api/rooms/join', { code });
  await post(ann, `/api/rooms/${room}/challenge`, CLOCK);
  const { id } = (await get(bob, '/api/rooms/' + room)).challenges[0];
  await post(bob, `/api/online/${id}/join`);
  await talk(ann, bob, id);
  await post(ann, `/api/online/${id}/draw`, { action: 'offer' });
  expect(await ask(eve, id)).toMatchObject([200, { ...LOOKING, room: { name: 'Chess club' } }]);
  await eve.goto('/play/' + id);
  await expect(eve.locator('#status-text')).toContainText('Watching live');
  expect((await ask(dan, id))[0]).toBe(403);
  await post(bob, '/api/friends', { action: 'block', name: eve.name });
  await expect(eve.locator('#gone-text')).toBeVisible();
});

test('players in a tournament can look at each other’s games', async ({ crowd }) => {
  const [ann, bob, cat, dan] = await crowd(4);
  const { id: t } = await post(ann, '/api/tournaments', { name: 'Cup', minutes: 5, increment: 0, variant: 'standard' });
  for (const p of [bob, cat]) await post(p, `/api/tournaments/${t}/join`);
  await post(ann, `/api/tournaments/${t}/start`);
  const { games } = await get(ann, '/api/tournaments/' + t), g = games.find(g => ![g.white, g.black].includes(cat.name));
  const [w, b] = g.white === ann.name ? [ann, bob] : [bob, ann];
  await talk(w, b, g.id);
  expect(await ask(cat, g.id)).toMatchObject([200, { ...LOOKING, tournament: { name: 'Cup' } }]);
  expect((await ask(dan, g.id))[0]).toBe(403);
});
