// Tournaments in a room, and team battles between two rooms.
import { crowdTest as test, expect, newAccount, post } from './helpers.mjs';

const get = async (p, url) => (await p.request.get(url)).json();
const refused = async (p, url, data = {}) => { const r = await p.request.post(url, { data }); return r.ok() ? 0 : r.status(); };
const room = async (p, name) => { const { id } = await post(p, '/api/rooms', { name }); return { id, code: (await get(p, '/api/rooms/' + id)).code }; };
const join = (p, r) => post(p, '/api/rooms/join', { code: r.code });
// White wins in four moves, or both agree to a draw.
async function play(id, people, result = 'white') {
  const g = await get(people[0], '/api/online/' + id), at = name => people.find(p => p.name === name);
  const w = at(g.white), b = at(g.black);
  for (const [i, uci] of ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'].slice(0, result === 'white' ? 7 : 2).entries()) {
    const p = i % 2 ? b : w, { ver } = await get(p, '/api/online/' + id);
    await post(p, `/api/online/${id}/move`, { uci, ver });
  }
  if (result === 'draw') { await post(w, `/api/online/${id}/draw`, { action: 'offer' }); await post(b, `/api/online/${id}/draw`, { action: 'accept' }); }
}

test('a room tournament: join, play, and a table with the winner', async ({ page, crowd }) => {
  page.name = await newAccount(page);
  const [ann, bob, outsider] = await crowd(3), r = await room(page, 'Sunday club');
  await join(ann, r); await join(bob, r);
  await page.goto('/rooms/' + r.id);
  await page.getByRole('button', { name: 'Start a tournament' }).click();
  await page.locator('#d-name').fill('Winter cup');
  await page.getByRole('button', { name: 'Make the tournament' }).click();
  await expect(page.locator('#tour')).toContainText('Winter cup');
  await expect(page.locator('#tour').getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
  const { id } = (await get(ann, '/api/rooms/' + r.id)).tournament;

  // Only people in the room can see or join it.
  expect((await outsider.request.get('/api/tournaments/' + id)).status()).toBe(403);
  expect(await refused(outsider, `/api/tournaments/${id}/join`)).toBe(403);
  expect(await refused(ann, `/api/tournaments/${id}/start`), 'only its maker starts it').toBe(403);
  expect(await refused(ann, `/api/rooms/${r.id}/tournament`, { name: 'Another' }), 'one at a time').toBe(409);
  await post(ann, `/api/tournaments/${id}/join`); await post(bob, `/api/tournaments/${id}/join`);
  // Leaving the room before the start takes you out of it.
  await post(bob, `/api/rooms/${r.id}/leave`);
  expect((await get(page, '/api/tournaments/' + id)).players).toEqual([page.name, ann.name]);
  await join(bob, r); await post(bob, `/api/tournaments/${id}/join`);

  await page.locator('#tour').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('#tour')).toContainText('0 of 3 games played');
  await expect(page.locator('#r-calls')).toContainText('Your tournament game with');
  // The page's player wins both games; the other two draw.
  for (const g of (await get(page, '/api/tournaments/' + id)).games) {
    if (!g.mine) await play(g.id, [ann, bob], 'draw');
    else if (g.white === page.name) await play(g.id, [page, ann, bob]);
    else { const o = [ann, bob].find(p => p.name === g.white); for (const [p, uci] of [[o, 'e2e4'], [page, 'e7e5']]) await post(p, `/api/online/${g.id}/move`, { uci, ver: (await get(p, '/api/online/' + g.id)).ver }); await post(o, `/api/online/${g.id}/resign`); }
  }
  await expect(page.locator('#tour')).toContainText(`🥇 ${page.name} won with 2 points`);
  await expect(page.locator('#tour tbody tr').first()).toContainText(page.name);
  await expect(page.locator('#tour tbody tr').nth(1).locator('.pts')).toHaveText('½');

  // The result is still there for the players when the room is gone, and still private.
  await post(page, `/api/rooms/${r.id}/delete`);
  await page.goto('/tournaments/' + id);
  await expect(page.locator('#t-winner')).toContainText(page.name);
  expect((await outsider.request.get('/api/tournaments/' + id)).status()).toBe(403);
});

test('a team battle: another room says yes, both teams get ready, and wins add up', async ({ page, crowd }) => {
  page.name = await newAccount(page);
  const [ann, bob, cat, dan, stranger] = await crowd(5);
  const red = await room(page, 'Red room'), blue = await room(bob, 'Blue room');
  await join(ann, red); await join(cat, blue); await join(dan, blue);
  expect(await refused(ann, `/api/rooms/${red.id}/battle`), 'only the room’s maker').toBe(403);
  await page.goto('/rooms/' + red.id);
  await page.getByRole('button', { name: 'Play against another room' }).click();
  await page.locator('#d-games').selectOption('1');
  await page.getByRole('button', { name: 'Make the team battle' }).click();
  const id = (await page.locator('#b-url').inputValue()).split('/').pop(), url = '/api/tournaments/' + id;

  // With only the link: the room's name, but not who is in it. Only someone with a room can say yes.
  const seen = await get(stranger, url);
  expect(seen.teams[0].name).toBe('Red room'); expect(seen.teams[0].players).toEqual([]); expect(seen.games).toEqual([]);
  expect(await refused(stranger, url + '/join')).toBe(403);
  expect(await refused(cat, url + '/accept', { room: blue.id }), 'not their room to choose').toBe(400);
  await bob.goto('/tournaments/' + id);
  await bob.locator('#b-room').selectOption({ label: 'Blue room' });
  await bob.getByRole('button', { name: 'Play with this room' }).click();
  await expect(bob.locator('#b-b')).toHaveText('Blue room');
  expect((await stranger.request.get(url)).status(), 'taken').toBe(403);

  // Everyone chooses for themselves whether to play.
  expect(await refused(page, url + '/ready'), 'one player is not a team').toBe(409);
  await post(ann, url + '/join');
  await page.goto('/rooms/' + red.id);
  await page.getByRole('button', { name: 'Our team is ready' }).click();
  await expect(page.locator('#battle')).toContainText('Red room is ready');
  await post(cat, url + '/join'); await post(dan, url + '/join');
  // Dan and Ann can't be put in a game together.
  expect((await dan.request.post('/api/friends', { data: { action: 'block', name: ann.name } })).ok()).toBe(true);
  await post(bob, url + '/ready');
  const all = [page, ann, bob, cat, dan], reds = [page.name, ann.name];
  let t = await get(page, url);
  expect(t.status).toBe('playing'); expect(t.games.length).toBe(3);
  for (const g of t.games) {
    expect(reds.includes(g.white), 'one player from each room').not.toBe(reds.includes(g.black));
    expect([g.white, g.black].sort()).not.toEqual([ann.name, dan.name].sort());
  }
  expect(await refused(page, url + '/finish'), 'the leader can’t stop it').toBe(409);
  for (const [i, g] of t.games.entries()) await play(g.id, all, i ? 'white' : 'draw');
  t = await get(page, url);
  const wins = t.games.slice(1).filter(g => reds.includes(g.white)).length;
  expect(t.status).toBe('finished');
  expect(t.teams.map(x => x.score)).toEqual([wins + 0.5, 2 - wins + 0.5]);
  await page.goto('/tournaments/' + id);
  await expect(page.locator('#b-winner')).toContainText(wins === 1 ? 'draw' : wins ? 'Red room won' : 'Blue room won');
  await page.goto('/rooms/' + red.id);
  await expect(page.locator('#battle')).toContainText('Blue room');
  await expect(page.getByRole('button', { name: 'Start a new team battle' })).toBeVisible();
});

test('deleting a room calls off a team battle that hasn’t started', async ({ page, crowd }) => {
  page.name = await newAccount(page);
  const [bob] = await crowd(1), red = await room(page, 'Red room'), blue = await room(bob, 'Blue room');
  await post(page, `/api/rooms/${red.id}/battle`, { minutes: 5, increment: 3 });
  const { id } = (await get(page, '/api/rooms/' + red.id)).battle;
  await post(bob, `/api/tournaments/${id}/accept`, { room: blue.id });
  await page.goto('/rooms/' + red.id);
  await expect(page.locator('#battle')).toContainText('Blue room');
  await post(bob, `/api/rooms/${blue.id}/delete`);
  await expect(page.locator('#battle')).toContainText('Your room plays against another room');
});

test('a finished tournament keeps its winner, has no abort, and never goes over its limit', async ({ page, crowd }) => {
  page.name = await newAccount(page);
  const all = [page, ...await crowd(4)], { id } = await post(page, '/api/tournaments', { name: 'Small cup', minutes: 5, increment: 0, maxPlayers: 3 });
  const joined = await Promise.all(all.slice(1).map(p => refused(p, `/api/tournaments/${id}/join`)));
  expect(joined.filter(x => x === 0)).toHaveLength(2);
  expect((await get(page, '/api/tournaments/' + id)).players).toHaveLength(3);
  await post(page, `/api/tournaments/${id}/start`);
  const { games } = await get(page, '/api/tournaments/' + id), at = name => all.find(p => p.name === name);
  const [mine, begun] = games.filter(g => g.mine), other = g => at(g.white === page.name ? g.black : g.white);

  // Before the first moves the button resigns, and says what that costs.
  await page.goto('/play/' + mine.id);
  await expect(page.locator('#b-resign')).toHaveText('Resign');
  let asked = '';
  page.once('dialog', d => { asked = d.message(); d.accept(); });
  await page.locator('#b-resign').click();
  await expect(page.locator('#over-text')).toHaveText('You lost. — Resignation');
  expect(asked).toContain('counts as a loss in the tournament');

  // A game that is still going when the tournament is ended doesn't change the result afterwards.
  for (const [i, uci] of ['e2e4', 'e7e5'].entries()) { const p = at(i ? begun.black : begun.white); await post(p, `/api/online/${begun.id}/move`, { uci, ver: (await get(p, '/api/online/' + begun.id)).ver }); }
  await post(page, `/api/tournaments/${id}/finish`);
  const table = async () => (await get(page, '/api/tournaments/' + id)).standings.map(p => [p.name, p.pts, p.rank]), before = await table();
  expect(before[0]).toEqual([other(mine).name, 1, 1]);
  await post(other(begun), `/api/online/${begun.id}/resign`);
  expect((await get(page, '/api/online/' + begun.id)).status).toBe('finished');
  expect(await table()).toEqual(before);
  await page.goto('/tournaments/' + id);
  await expect(page.locator('#t-games')).toContainText('doesn’t count');
});
