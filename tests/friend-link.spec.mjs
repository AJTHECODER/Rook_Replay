// A friend opens an invite link and plays without an account.
import { test, expect, newAccount, post, tap, PASSWORD } from './helpers.mjs';

async function link(page, options = {}) {
  const name = await newAccount(page);
  const { id } = await post(page, '/api/online', { minutes: 5, increment: 3, variant: 'standard', color: 'white', ...options });
  await page.goto('/play/' + id);
  return { id, name, url: '/play/' + id };
}
const games = async page => (await (await page.request.get('/api/games')).json()).games;
// The quickest checkmate: the friend, with black, wins.
async function foolsMate(page, friend) {
  for (const [who, from, to] of [[page, 'f2', 'f3'], [friend, 'e7', 'e5'], [page, 'g2', 'g4'], [friend, 'd8', 'h4']]) {
    await expect(who.locator('#status-text')).toHaveText('Your move');
    await tap(who, from, to);
  }
  await expect(friend.locator('#over-text')).toContainText('You won');
}

test('a friend without an account opens the link, plays, wins and then keeps the game', async ({ page, friend, browserName }) => {
  const { url, name } = await link(page);
  await expect(page.locator('#b-whatsapp')).toHaveAttribute('href', new RegExp('^https://wa\\.me/\\?text=.*' + encodeURIComponent(url)));
  await friend.goto(url);
  await expect(friend.locator('#join-text')).toHaveText(`${name} wants to play chess with you`);
  await expect(friend.locator('#join-how')).toContainText('You play black');
  await friend.locator('#b-join').click();
  await expect(page.locator('#name-top')).toHaveText('Guest');
  await expect(page.locator('#chat-who')).toBeHidden();
  // Refreshing doesn't lose the seat.
  await friend.reload();
  await expect(friend.locator('#name-bot')).toHaveText('You');
  await expect(friend.locator('#keep')).toBeHidden();
  await foolsMate(page, friend);
  expect((await games(page)).map(g => [g.result, g.opponent])).toEqual([['loss', 'Guest']]);
  await expect(friend.locator('#keep')).toBeVisible();
  await expect(friend.locator('#over-text')).not.toContainText('Stats');

  // Signing up keeps the game and remembers who sent the link.
  await friend.locator('#keep-a').click();
  await expect(friend.locator('#s-perks')).toContainText(name);
  const me = 'g' + Date.now().toString(36) + browserName[0];
  await post(friend, '/api/signup', { username: me, password: PASSWORD, code: 'TESTPLAY', ref: name });
  expect((await games(friend)).map(g => [g.result, g.opponent])).toEqual([['win', name]]);
  expect(await (await page.request.get('/api/invites')).json()).toMatchObject({ count: 1, played: 1 });
  await friend.goto(url);
  await expect(friend.locator('#over-text')).toContainText('saved to your Stats');
});

test('a rematch works, and logging in during a game keeps the seat', async ({ page, friend, browser, baseURL }) => {
  const other = await browser.newContext({ baseURL, ignoreHTTPSErrors: true });
  const member = await newAccount(await other.newPage());
  await other.close();
  const { url } = await link(page);
  await friend.goto(url);
  await friend.locator('#b-join').click();
  await foolsMate(page, friend);
  await friend.locator('#b-rematch').click();
  await friend.waitForURL(u => u.pathname !== url);
  await expect(page.locator('#b-rematch')).toHaveText('Join the rematch');
  await expect(friend.locator('#status-text')).toHaveText('Your move');
  await post(friend, '/api/login', { username: member, password: PASSWORD });
  await friend.reload();
  await expect(friend.locator('#name-bot')).toHaveText(`${member} (you)`);
  await tap(friend, 'e2', 'e4');
  await expect(friend.locator('#status-text')).toContainText('Waiting for');
});

test('a used, cancelled or wrong link says so', async ({ page, friend, browser, baseURL }) => {
  const { url, id } = await link(page);
  await friend.goto(url);
  await friend.locator('#b-join').click();
  await expect(friend.locator('#name-bot')).toHaveText('You');
  const third = await browser.newContext({ baseURL, ignoreHTTPSErrors: true }), late = await third.newPage();
  await late.goto(url);
  await expect(late.locator('#gone-text')).toHaveText('Two people are already playing this game.');
  for (const action of ['move', 'resign', 'chat', 'draw', 'rematch', 'saved']) expect((await late.request.post(`/api/online/${id}/${action}`, { data: {} })).status(), action).toBe(401);
  await late.goto('/play/doesnotexist');
  await expect(late.locator('#gone-text')).toHaveText('This link doesn’t work.');
  // Being a guest in a game opens nothing else.
  expect((await friend.request.get('/api/games')).status()).toBe(401);
  expect((await friend.request.post('/api/online', { data: {} })).status()).toBe(401);
  await third.close();
});

test('room games stay closed to guests', async ({ page, friend }) => {
  await newAccount(page);
  const { id: room } = await post(page, '/api/rooms', { name: 'Chess club' });
  await post(page, `/api/rooms/${room}/challenge`, { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  const { challenges } = await (await page.request.get('/api/rooms/' + room)).json();
  const id = challenges[0].id || challenges[0].game_id;
  expect((await friend.request.post(`/api/online/${id}/join`, { data: {} })).status()).toBe(401);
  await friend.goto('/play/' + id);
  expect(new URL(friend.url()).pathname).toBe('/login');
});

test('the link has a preview for WhatsApp, without an account', async ({ page, friend }) => {
  const { url, name } = await link(page);
  const html = await (await friend.request.get(url, { headers: { 'user-agent': 'WhatsApp/2.24' } })).text();
  expect(html).toContain(`<meta property="og:title" content="${name} wants to play chess with you">`);
  expect(html).toContain('You don’t need an account.');
});

test('the player who sent the link hears that the friend is waiting', async ({ page, friend }) => {
  const { url, id } = await link(page);
  await page.goto('/stats');
  await friend.goto(url);
  await friend.locator('#b-join').click();
  await expect(friend.locator('#name-bot')).toHaveText('You');
  expect(await (await page.request.get('/api/friends/news')).json()).toMatchObject({ ready: { id, name: 'Your friend' } });
  // A rematch starts with both players in it, so nobody is waiting to be told.
  await post(page, `/api/online/${id}/resign`);
  await post(page, `/api/online/${id}/rematch`);
  expect(await (await page.request.get('/api/friends/news')).json()).toMatchObject({ ready: null });
});

test.describe('losing the connection', () => {
  test('the page says so, and carries on when it is back', async ({ page, friend }) => {
    const { url } = await link(page, { minutes: 0, increment: 0 });
    await friend.goto(url);
    await friend.locator('#b-join').click();
    await expect(friend.locator('#status-text')).toContainText('Waiting for');
    await friend.context().setOffline(true);
    await expect(friend.locator('#status-text')).toContainText('No connection');
    await friend.context().setOffline(false);
    await expect(friend.locator('#status-text')).toContainText('Waiting for');
    await expect(page.locator('#status-text')).toHaveText('Your move'); // the first player's page looks every few seconds
    await tap(page, 'e2', 'e4');
    await expect(friend.locator('#status-text')).toHaveText('Your move');
  });
});
