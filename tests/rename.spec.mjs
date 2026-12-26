// A player can give their own saved games a name, and go back to the normal one.
import { test, expect, newAccount, post } from './helpers.mjs';
import { onlineGame } from './boards.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MOVES = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const game = page => post(page, '/api/games', { variant: 'standard', start_fen: START, moves: MOVES, player_color: 'black', preset: 'e400', result: 'win', termination: 'Checkmate' });
const name = (page, id, name) => page.request.put(`/api/games/${id}/name`, { data: { name } });
const names = async page => (await (await page.request.get('/api/games')).json()).games.map(g => g.name);
const box = page => page.getByRole('dialog', { name: 'Name this game' });

test('naming a game on Stats, seeing it on Profile, and going back to the normal name', async ({ page }) => {
  await newAccount(page); await game(page); await game(page);
  await page.goto('/stats');
  const row = page.locator('#games tr').first();
  await row.getByRole('button', { name: 'Name this game' }).click();
  await box(page).getByRole('button', { name: 'Save' }).click();
  await expect(box(page)).toContainText('Please type a name.');
  await box(page).getByRole('textbox').fill('www.bad-site.com');
  await box(page).getByRole('button', { name: 'Save' }).click();
  await expect(box(page).getByRole('alert')).toContainText('Links to other websites');
  await box(page).getByRole('textbox').fill('My <b>brilliant</b> queen');
  await box(page).getByRole('textbox').press('Enter');
  await expect(box(page)).toHaveCount(0);
  await expect(row.locator('.gname')).toHaveText('My <b>brilliant</b> queen');
  await expect(page.locator('#games .gname')).toHaveCount(1);

  await page.goto('/profile');
  const mine = page.locator('#pf-games tr').first();
  await expect(mine.locator('.gname')).toHaveText('My <b>brilliant</b> queen');
  await mine.getByRole('button', { name: /^Rename/ }).click();
  await box(page).getByRole('button', { name: 'Use the normal name' }).click();
  await expect(page.locator('.gname')).toHaveCount(0);
  expect(await names(page)).toEqual([null, null]);
});

test('naming a game in its review, and the name on the shared link', async ({ page }) => {
  await newAccount(page);
  const { id } = await game(page), { token } = await post(page, `/api/games/${id}/share`);
  await page.goto('/board?review=' + id);
  await page.locator('#rv-rename').click();
  await box(page).getByRole('textbox').fill('Queen of the hill');
  await box(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#rv-name-text')).toHaveText('Queen of the hill');
  await page.reload();
  await expect(page.locator('#rv-name-text')).toHaveText('Queen of the hill');
  await page.goto('/g/' + token);
  await expect(page.locator('#title')).toHaveText('Queen of the hill');
  await expect(page.locator('#sub')).toContainText('Stockfish 400 vs ');
  expect(await (await page.request.get('/g/' + token)).text()).toContain('og:title" content="Queen of the hill · ');
  await page.goto('/gif');
  await expect(page.locator('#my-games')).toContainText('Queen of the hill');
});

test('each player of an online game has their own name for it, and nobody can name another player’s game', async ({ page, friend }) => {
  const { id, white } = await onlineGame(page, friend, MOVES.slice(0, 2));
  for (const [p, uci] of [[page, MOVES[2]], [friend, MOVES[3]]]) await post(p, `/api/online/${id}/move`, { uci, ver: (await (await p.request.get('/api/online/' + id)).json()).ver });
  const saved = async p => (await (await p.request.get(`/api/online/${id}/saved`)).json()).id;
  await expect.poll(() => names(page)).toEqual([null]);
  const mine = await saved(page), theirs = await saved(friend);
  expect(mine).not.toBe(theirs);
  expect((await name(page, mine, 'Ouch')).ok()).toBe(true);
  expect((await name(friend, mine, 'Ha ha')).status()).toBe(404);
  expect((await name(friend, theirs, 'Quickest win')).ok()).toBe(true);
  expect(await names(page)).toEqual(['Ouch']);
  expect(await names(friend)).toEqual(['Quickest win']);
  // Not on the profile that others see.
  expect(await (await friend.request.get('/api/profile/' + white)).text()).not.toContain('Ouch');
});

test('the rules for names', async ({ page }) => {
  await newAccount(page);
  const { id } = await game(page);
  for (const bad of ['f u c k', 'call 98765 43210', 'me@example.com']) expect((await name(page, id, bad)).status(), bad).toBe(400);
  expect(await names(page)).toEqual([null]);
  expect((await (await name(page, id, '  a \n b' + 'x'.repeat(80))).json()).name).toBe('a b' + 'x'.repeat(47));
});

test('the GIF maker shows the game’s own name and both players, with and without a review', async ({ page, friend }) => {
  test.setTimeout(120_000);
  const username = await newAccount(page);
  const { id } = await game(page);
  await name(page, id, 'Kingdom Of Rooks');
  // Is anything written on the line for the name? (y in 1080-wide units, tall and post)
  const written = y => page.evaluate(y => {
    const c = document.getElementById('stage'), k = c.width / 1080, d = c.getContext('2d').getImageData(Math.round(300 * k), Math.round((y - 20) * k), Math.round(480 * k), Math.round(40 * k)).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 190) n++; return n > 100;
  }, y);
  const own = page.getByLabel('Show the name you gave this game');
  await page.goto('/gif');
  await page.waitForFunction(() => window.__gifReady);
  await expect(own).toBeHidden();
  await page.locator(`[data-plain="${id}"]`).click();
  await expect(page.locator('#rv-title')).toContainText(`Kingdom Of Rooks · Stockfish 400 vs ${username} · 0-1`);
  await expect(own).toBeChecked();
  await expect.poll(() => written(114)).toBe(true);
  await page.locator('.shape:has([value=post])').click();
  await expect.poll(() => written(1308)).toBe(true);
  await page.selectOption('#size', '480');
  await page.click('#make');
  const year = new Date().getFullYear();
  await expect(page.locator('#dl')).toHaveAttribute('download', `Kingdom-Of-Rooks-${year}.gif`, { timeout: 45_000 });
  await own.uncheck();
  await expect.poll(() => written(1308)).toBe(false);
  await page.click('#make');
  await expect(page.locator('#dl')).toHaveAttribute('download', `Stockfish-400-vs-${username}-${year}.gif`, { timeout: 45_000 });

  await page.locator(`a[href="/board?review=${id}&gif=1"]`).click();
  await page.waitForURL('**/gif?from=review', { timeout: 60_000 });
  await expect(page.locator('#rv-title')).toContainText(`Kingdom Of Rooks · Stockfish 400 vs ${username} · 0-1`);
  await expect.poll(() => written(114)).toBe(true);

  // A game against a friend: both names, in both ways too.
  const g = await onlineGame(page, friend, MOVES.slice(0, 2));
  for (const [p, uci] of [[page, MOVES[2]], [friend, MOVES[3]]]) await post(p, `/api/online/${g.id}/move`, { uci, ver: (await (await p.request.get('/api/online/' + g.id)).json()).ver });
  const saved = async () => (await (await page.request.get(`/api/online/${g.id}/saved`)).json()).id;
  await expect.poll(saved).toBeTruthy();
  const online = await saved(), both = `${g.white} vs ${g.black}`;
  await page.goto('/gif');
  await page.locator(`[data-plain="${online}"]`).click();
  await expect(page.locator('#rv-title')).toHaveText(new RegExp(`^${both} · 0-1`));
  await expect(own).toBeHidden();
  await page.locator(`a[href="/board?review=${online}&gif=1"]`).click();
  await page.waitForURL('**/gif?from=review', { timeout: 60_000 });
  await expect(page.locator('#rv-title')).toHaveText(new RegExp(`^${both} · 0-1`));
});
