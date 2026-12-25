// The Evening club look: what a new visitor gets, and that players keep the board, pieces and colours they picked.
import { test, expect, newAccount, asGuest, pieceFile, pieceOn, square } from './helpers.mjs';

const colour = page => square(page, 'a1').evaluate(el => getComputedStyle(el).backgroundColor);
const CLUB = 'rgb(138, 86, 56)', GREEN = 'rgb(118, 150, 86)', BLUE = /^(?!rgb\((138, 86, 56|118, 150, 86)\)).+/;
// Settings as an older visit left them. Only written once, so the page can change them afterwards.
const before = (page, settings) => page.addInitScript(s => {
  if (!sessionStorage.getItem('put')) { localStorage.setItem('rook-replay-settings', s); sessionStorage.setItem('put', 1); }
}, JSON.stringify(settings));
const pickBoard = async (page, name) => {
  await page.locator('#nv-user').click();
  await page.locator('#nv-colors-btn').click();
  await page.locator(`#cb-nav [data-board="${name}"]`).click();
};

test('a new visitor gets the wooden board, Classic pieces and night colours, and can pick the green board for good', async ({ page }) => {
  await asGuest(page);
  await page.goto('/analysis');
  await expect.poll(() => colour(page)).toBe(CLUB);
  expect(await pieceOn(page, 'a1')).toContain('cburnett');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await pickBoard(page, 'green');
  await expect.poll(() => colour(page)).toBe(GREEN);
  await page.goto('/analysis');
  await expect.poll(() => colour(page), 'still green on the next page').toBe(GREEN);
});

for (const [name, old] of [['Green', { theme: 'green', pieces: 'cburnett' }], ['Islands', { theme: 'islands', pieces: 'islands', islands: 1 }]]) test(`the old starting board and pieces (${name}) move to the club once`, async ({ page }) => {
  await before(page, { ...old, sound: false });
  await asGuest(page);
  await page.goto('/analysis');
  await expect.poll(() => colour(page)).toBe(CLUB);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rook-replay-settings')))).toMatchObject({ theme: 'club', pieces: 'cburnett', sound: false });
  await pickBoard(page, 'green');
  await page.goto('/analysis');
  await expect.poll(() => colour(page)).toBe(GREEN);
});

test('a board and pieces that a player picked themselves stay', async ({ page }) => {
  await before(page, { theme: 'blue', pieces: 'merida' });
  await newAccount(page);
  await page.goto('/analysis');
  await expect.poll(() => colour(page)).toMatch(BLUE);
  expect(await pieceOn(page, 'a1')).toContain('merida');
});

test('the day colours can be turned on, and stay on', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzles');
  const night = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.locator('#nv-user').click();
  await page.locator('#nv-colors-btn').click();
  await page.locator('#cb-nav [data-site="light"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/lessons');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(night);
});

for (const [who, width] of [['guest', 390], ['guest', 1280], ['player', 390], ['player', 1280]]) test(`a ${who} changes the pieces from the menu at ${width} px, and they stay`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  await (who === 'guest' ? asGuest(page) : newAccount(page));
  for (const [path, set, label] of [['/board', 'merida', 'Merida'], ['/analysis', 'celtic', 'Celtic'], ['/puzzles', 'cburnett', 'Classic']]) {
    await page.goto(path);
    const pieces = page.locator('#board .pc');
    await expect(pieces.first()).toBeVisible();
    await page.locator('#nv-user').click();
    await page.locator('#nv-colors-btn').click();
    await page.getByRole('button', { name: `${label} pieces` }).click();
    const all = async () => { const l = await pieces.evaluateAll(l => l.map(p => p.style.backgroundImage)); return l.length > 0 && l.every(url => pieceFile(url).includes(`/pieces/${set}/`)); };
    await expect.poll(all, `${path}: changed at once`).toBe(true);
    await page.reload();
    await expect.poll(all, `${path}: the same after a refresh`).toBe(true);
  }
});

for (const [name, key] of [['Ship deck', 'deck'], ['Beach', 'beach'], ['Storm', 'storm']]) test(`the ${name} board shows its pattern, and keeps it`, async ({ page }) => {
  await asGuest(page);
  const pattern = () => page.locator('#board .sq').evaluateAll(l => l.length === 64 && l.every(s => getComputedStyle(s).backgroundImage.includes('svg')));
  await page.goto('/board');
  expect(await pattern()).toBe(false);
  await page.locator('#nv-user').click();
  await page.locator('#nv-colors-btn').click();
  await page.getByRole('button', { name: `${name} board` }).click();
  await expect.poll(pattern, 'changed at once').toBe(true);
  for (const path of ['/board', '/analysis', '/puzzles']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('data-board', key);
    await expect.poll(pattern, `${path}: the same on a new page`).toBe(true);
  }
});

test('the pieces drawn for CheckBlitz are all there', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board');
  for (const set of ['brass', 'pirates', 'reef', 'origami']) {
    await page.locator('#pieces').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('change')); }, set);
    const urls = await page.locator('#board .pc').evaluateAll(l => [...new Set(l.map(p => p.style.backgroundImage.slice(5, -2)))]);
    expect(urls.filter(u => u.startsWith(`/pieces/${set}/`))).toHaveLength(12);
    for (const u of urls) expect((await page.request.get(u)).headers()['content-type'], u).toContain('svg');
  }
});

test('Settings opens the choice of pieces, which lists every set', async ({ page }) => {
  await newAccount(page);
  await page.goto('/board');
  const sets = await page.locator('#pieces option').evaluateAll(l => l.map(o => [o.value, o.textContent]));
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Change pieces and colours' }).click();
  await expect(page.locator('#cb-nav [data-pieces="merida"]')).toBeVisible();
  expect(await page.locator('#cb-nav [data-pieces]').evaluateAll(l => l.map(b => [b.dataset.pieces, b.title]))).toEqual(sets);
});

for (const width of [360, 390, 905]) test(`the menu bar fits a ${width} px wide screen`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 });
  await newAccount(page);
  await page.goto('/analysis');
  await expect(page.locator('#board')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

test('the browser tab, the installed app and an iPhone get the icons at an address that changes with the picture', async ({ page }) => {
  await asGuest(page);
  await page.goto('/analysis');
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  const icons = [...manifest.icons, ...manifest.shortcuts.flatMap(s => s.icons)].map(i => i.src);
  for (const rel of ['icon', 'apple-touch-icon']) icons.push(await page.locator(`link[rel="${rel}"]`).getAttribute('href'));
  for (const src of new Set(icons)) {
    expect(src).toMatch(/^\/icons\/[\w-]+\.png\?v=[0-9a-f]{8}$/);
    const answer = await page.request.get(src);
    expect([answer.status(), answer.headers()['content-type']], src).toEqual([200, 'image/png']);
  }
});

// Ganesh's Mac kept the pictures of an earlier design for a day and showed them in the new page, cropped far too close.
test('the opening screen asks for its pictures at an address that changes with the picture', async ({ page }) => {
  for (const guest of [false, true]) {
    if (guest) await asGuest(page);
    await page.goto('/');
    const pictures = await page.locator('.choose picture > *').evaluateAll(l => l.map(el => el.getAttribute(el.tagName === 'IMG' ? 'src' : 'srcset')));
    expect(pictures).toHaveLength(2); // one for computers, one for phones
    for (const src of pictures) {
      expect(src).toMatch(/^\/landing\/[\w-]+\.webp\?v=[0-9a-f]{8}$/);
      const answer = await page.request.get(src);
      expect([answer.status(), answer.headers()['content-type']], src).toEqual([200, 'image/webp']);
    }
  }
});

// Low windows on a MacBook, also with both of the links that are only there sometimes. What doesn't fit can be scrolled to.
for (const [width, height] of [[1470, 836], [1190, 676], [1280, 480], [1280, 360]]) test(`the opening screen in a window of ${width} x ${height}: nothing is cut off or out of reach`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await asGuest(page);
  await page.goto('/');
  await page.evaluate(() => { for (const id of ['last-game', 'quest-chest']) document.getElementById(id).hidden = false; });
  const cut = await page.locator('.choose').evaluate(el => {
    const last = document.documentElement.scrollHeight - scrollY, seen = [...el.querySelectorAll('h1, p, a, select')].filter(x => x.getClientRects().length);
    return seen.filter(x => { const r = x.getBoundingClientRect(), box = (x.closest('.choice') || el).getBoundingClientRect(); return r.top < box.top || r.bottom > box.bottom + 1 || r.bottom > last + 1; }).map(x => x.textContent.trim());
  });
  expect(cut).toEqual([]);
});
