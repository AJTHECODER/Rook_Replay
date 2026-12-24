// Clubs: rooms that last, with a badge, people who ask to join, and helpers.
import { crowdTest as test, expect, newAccount, post } from './helpers.mjs';

const get = async (p, url) => (await p.request.get(url)).json();
const refused = async (p, url, data = {}) => { const r = await p.request.post(url, { data }); return r.ok() ? 0 : r.status(); };
const club = async (p, name, more = {}) => { const { id } = await post(p, '/api/rooms', { name, club: { icon: 'star', colour: 'sun', about: '', ...more } }); return { id, url: '/api/rooms/' + id, code: (await get(p, '/api/rooms/' + id)).code }; };
const ask = (p, c) => post(p, '/api/rooms/join', { code: c.code });
const names = v => v.players.map(p => p.name);

test('make a club, someone asks to join, and the leader lets them in', async ({ page, friend }) => {
  const me = await newAccount(page), other = await newAccount(friend);
  await page.goto('/clubs');
  await page.getByLabel('Name of the club').fill('Midnight Knights');
  await page.getByRole('radio', { name: 'anchor' }).check();
  await page.getByRole('radio', { name: 'coral' }).check();
  await page.getByLabel(/What is it about/).fill('We love late games');
  await page.getByRole('button', { name: 'Make the club' }).click();
  await expect(page).toHaveURL(/\/clubs\/[\w-]{12}$/);
  await expect(page.locator('#r-name')).toHaveText('Midnight Knights');
  await expect(page.locator('#r-sub')).toHaveText('Led by you · 1 person');
  const link = await page.locator('#r-url').inputValue(), url = '/api/rooms/' + page.url().split('/').pop();
  expect(link).toMatch(/\/club\/[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  // The invitation says what the club is, but not who is in it. Asking doesn't let you see or write anything yet.
  await friend.goto(link);
  await expect(friend.locator('#i-body')).toContainText('We love late games');
  await friend.getByRole('button', { name: 'Ask to join' }).click();
  await expect(friend.locator('#i-body')).toContainText('You’ve asked to join');
  expect((await friend.request.get(url)).status()).toBe(404);
  expect(await refused(friend, url + '/say', { text: 'hi' })).toBe(404);
  await friend.goto('/clubs');
  await expect(friend.locator('#mine')).toContainText('Waiting for a yes');

  await page.locator('#c-ask').getByRole('button', { name: `Let ${other} in` }).click();
  await expect(page.locator('#players')).toContainText(other);
  await expect(page.locator('#c-ask')).toBeHidden();
  await friend.goto(link); // now opens the club itself
  await expect(friend).toHaveURL(/\/clubs\//);
  await friend.locator('#say').fill('Hello club');
  await friend.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('#log')).toContainText('Hello club');
  // It isn't among the rooms, and its room address goes to the club.
  await friend.goto('/rooms');
  await expect(friend.locator('#f-new')).toBeVisible();
  await expect(friend.locator('#mine-card')).toBeHidden();
  await friend.goto(page.url().replace('/clubs/', '/rooms/'));
  await expect(friend).toHaveURL(/\/clubs\//);

  // Settings: a new name, and only leaders write.
  await page.locator('#more-t').click();
  await page.locator('#e-club-name').fill('Morning Knights');
  await page.locator('#e-club-quiet').selectOption('1');
  await page.locator('#f-edit').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#r-name')).toHaveText('Morning Knights');
  await expect(friend.locator('#s-quiet')).toBeVisible();
  expect(await refused(friend, url + '/say', { text: 'hi' })).toBe(403);
  expect(me).not.toBe(other);
});

test('someone who is turned down isn’t told, and can’t ask twice', async ({ page, crowd }) => {
  await newAccount(page);
  const [ann] = await crowd(1), c = await club(page, 'Star club');
  await ask(ann, c);
  await post(page, c.url + '/decline', { name: ann.name });
  expect(await ask(ann, c)).toEqual({ waiting: true });
  expect((await get(ann, '/api/rooms/code/' + c.code)).waiting).toBe(true);
  let v = await get(page, c.url);
  expect(v.asking).toEqual([]); expect(v.removed).toEqual([ann.name]);
  await post(page, c.url + '/allow', { name: ann.name });
  await ask(ann, c);
  v = await get(page, c.url);
  expect(v.asking).toEqual([ann.name]);
  // Someone the leader has blocked can't ask at all.
  const [bob] = await crowd(1);
  await post(page, '/api/friends', { action: 'block', name: bob.name });
  expect(await refused(bob, '/api/rooms/join', { code: c.code })).toBe(403);
});

test('helpers help, and only the leader leads', async ({ page, crowd }) => {
  page.name = await newAccount(page);
  const [ann, bob, cat] = await crowd(3), c = await club(page, 'Open club', { ask: false });
  for (const p of [ann, bob]) expect((await ask(p, c)).id).toBe(c.id);
  const about = { name: 'Taken over' };
  for (const [action, data] of [['club', about], ['delete', {}], ['code', {}], ['helper', { name: ann.name, on: true }], ['lead', { name: ann.name }], ['accept', { name: cat.name }], ['remove', { name: bob.name }]]) expect(await refused(ann, `${c.url}/${action}`, data), action).toBe(403);
  expect(await refused(page, c.url + '/lead', { name: ann.name }), 'helpers first').toBe(409);

  await page.goto('/clubs/' + c.id);
  await page.getByRole('button', { name: 'More for ' + ann.name }).click();
  await page.getByRole('button', { name: 'Make a helper' }).click();
  await expect(page.locator('#players')).toContainText('helper');
  for (const [action, data] of [['club', about], ['delete', {}], ['helper', { name: bob.name, on: true }], ['remove', { name: page.name }]]) expect(await refused(ann, `${c.url}/${action}`, data), action).toBe(403);
  await post(bob, c.url + '/say', { text: 'A message' });
  const m = (await get(ann, c.url)).messages[0];
  await post(ann, c.url + '/unsend', { message: m.id });
  expect((await get(page, c.url)).messages).toEqual([]);
  await post(ann, c.url + '/remove', { name: bob.name });
  expect(await refused(bob, '/api/rooms/join', { code: c.code }), 'taken out').toBe(403);
  // People who ask are seen by helpers, not by everyone.
  await post(page, c.url + '/club', { name: 'Open club', ask: true });
  await ask(cat, c);
  expect((await get(ann, c.url)).asking).toEqual([cat.name]);
  await post(ann, c.url + '/accept', { name: cat.name });
  const v = await get(cat, c.url);
  expect(v.asking).toEqual([]); expect(v.removed).toEqual([]);

  // The leader hands it over and leaves; the club goes on.
  expect(await refused(page, c.url + '/leave')).toBe(400);
  await post(page, c.url + '/lead', { name: ann.name });
  await post(page, c.url + '/leave');
  const after = await get(ann, c.url);
  expect(after.isCreator).toBe(true); expect(names(after)).toEqual([ann.name, cat.name]);
});

test('a club goes on when its leader’s account is deleted, if it has a helper', async ({ page, crowd }) => {
  await newAccount(page, { admin: true });
  const [ann, bob] = await crowd(2), kept = await club(ann, 'Kept', { ask: false }), gone = await club(ann, 'Gone', { ask: false });
  for (const c of [kept, gone]) await ask(bob, c);
  await post(ann, kept.url + '/helper', { name: bob.name, on: true });
  const { id } = (await get(page, '/api/admin/users')).users.find(u => u.username === ann.name);
  expect((await page.request.delete('/api/admin/users/' + id)).ok()).toBe(true);
  expect((await get(bob, kept.url)).isCreator).toBe(true);
  expect((await bob.request.get(gone.url)).status()).toBe(404);
});

test('clubs are safe: kind names, limits, and reports reach the admin', async ({ page, crowd }) => {
  await newAccount(page, { admin: true });
  const [ann, bob] = await crowd(2);
  for (const bad of [{ name: 'fuck club' }, { name: 'Good club', club: { about: 'call 98765 43210' } }, { name: 'Good club', club: { about: 'see badsite.com' } }]) expect(await refused(ann, '/api/rooms', { club: {}, ...bad })).toBe(400);
  // Ratings and dates are ordinary chess talk, not rude words or phone numbers.
  const { id: chat } = await post(ann, '/api/rooms', { name: 'Chat' }), say = text => refused(ann, `/api/rooms/${chat}/say`, { text });
  for (const fine of ['My rating is 455', 'We play on 24.12.2026 at 18:30', '1200 1350']) expect(await say(fine), fine).toBe(0);
  for (const bad of ['98765 43210', '212 555 1234', 'you a55', 'ring 24122026']) expect(await say(bad), bad).toBe(400);
  await post(ann, `/api/rooms/${chat}/delete`);
  const c = await club(ann, 'Odd club', { icon: '<script>', colour: 'constructor', about: 'Something odd', ask: false });
  expect((await get(ann, c.url)).club).toEqual({ icon: 'knight', colour: 'sea', about: 'Something odd', ask: false, quiet: false });
  for (const n of ['Two', 'Three']) await club(ann, n);
  expect(await refused(ann, '/api/rooms', { name: 'Four', club: {} })).toBe(409);
  expect(await refused(ann, '/api/rooms', { name: 'A room' }), 'rooms are counted apart').toBe(0);
  expect(await refused(ann, c.url + '/expiry', { expires: Date.now() + 1e8 })).toBe(400);

  await ask(bob, c);
  await bob.goto('/clubs/' + c.id);
  await bob.locator('#more-t').click();
  await bob.getByRole('button', { name: 'Report the club' }).click();
  await bob.getByRole('button', { name: 'Send report' }).click();
  await expect(bob.locator('#dlg')).toContainText('Your report was sent');
  expect(await refused(bob, c.url + '/report', { reason: 'other' })).toBe(409);
  await page.goto('/admin');
  await page.evaluate(() => { window.confirm = () => true; });
  const report = page.locator('#rep-list .msg', { hasText: ann.name });
  await expect(report).toContainText('Something odd');
  await report.getByRole('button', { name: 'Delete the club' }).dispatchEvent('click');
  await expect(report).toContainText('the club is gone');
  expect((await bob.request.get(c.url)).status()).toBe(404);
});

test('a club adds up its members’ league points, and plays other clubs', async ({ page, crowd }) => {
  page.name = await newAccount(page);
  const [bob, out] = await crowd(2), a = await club(page, 'Red club', { ask: false }), b = await club(bob, 'Blue club');
  const game = { variant: 'standard', player_color: 'white', start_fen: 'x', moves: Array(20).fill('e2e4') };
  await ask(bob, a);
  await post(page, '/api/games', { ...game, result: 'win' }); await post(bob, '/api/games', { ...game, result: 'draw' }); await post(out, '/api/games', { ...game, result: 'win' });
  expect(await get(bob, a.url + '/points')).toMatchObject({ total: 8, top: [{ name: page.name, points: 5, me: false }, { name: bob.name, points: 3, me: true }] });
  expect((await out.request.get(a.url + '/points')).status()).toBe(404);
  await page.goto('/clubs/' + a.id);
  await expect(page.locator('#points')).toContainText('8 points together in');
  await page.getByRole('button', { name: 'Play against another club' }).click();
  await page.getByRole('button', { name: 'Make the team battle' }).click();
  const battle = (await page.locator('#b-url').inputValue()).split('/').pop();
  const { id: roomId } = await post(bob, '/api/rooms', { name: 'A room' });
  expect((await get(bob, '/api/tournaments/' + battle)).choices.map(c => c.name)).toEqual(['Blue club']);
  expect(await refused(bob, `/api/tournaments/${battle}/accept`, { room: roomId })).toBe(400);
  await bob.goto('/tournaments/' + battle);
  await bob.getByRole('button', { name: 'Play with this club' }).click();
  await expect(bob.locator('#b-b')).toHaveText('Blue club');
  await expect(page.locator('#battle')).toContainText('Blue club');
  expect(b.id).not.toBe(a.id);
});
