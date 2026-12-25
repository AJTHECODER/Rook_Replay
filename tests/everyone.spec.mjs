// Boards for players who use only the keyboard, listen to a screen reader, or don't see every colour.
import { test, expect, newAccount, asGuest, pieceOn, pickSquare, square } from './helpers.mjs';
import { boards } from './boards.mjs';

const CLUB = '2k5/P7/1K6/8/8/8/8/8 w - - 0 1';
const at = (page, name) => page.locator('#board').getByRole('button', { name, exact: true });
const news = page => page.locator('#board .bk [role=status]');

for (const [name, open] of Object.entries(boards)) test(`${name}: castle with the keyboard`, async ({ page, friend }) => {
  await open(page, friend);
  await expect.poll(() => pieceOn(page, 'e1')).not.toBe('');
  await expect(page.locator('#board').getByRole('button')).toHaveCount(64);
  expect(await page.locator('#board [tabindex="0"]').count(), 'one stop for the Tab key').toBe(1);
  await pickSquare(page, '#board', 'e1');
  await expect(at(page, 'e1 white king · picked up')).toBeFocused();
  await pickSquare(page, '#board', 'g1');
  await expect(at(page, 'g1 white king')).toBeFocused();
  await expect.poll(() => pieceOn(page, 'f1')).not.toBe('');
  expect(await pieceOn(page, 'h1')).toBe('');
});

test('a screen reader hears the other side’s move and all the pieces', async ({ page }) => {
  await boards['today’s practice'](page);
  await expect(news(page)).toHaveText('Black knight from g8 to f6');
  await page.locator('#board [tabindex="0"]').focus();
  await page.keyboard.press('p');
  await expect(news(page)).toContainText('White: king e1, queen d1, rooks a1 and h1, bishops c1 and c4');
  await expect(news(page)).toContainText('Black: king e8');
});

test('tablebase and analysis: a pawn becomes a queen with the keyboard, and the board can be set up', async ({ page }) => {
  await newAccount(page);
  for (const path of ['/tablebase', '/analysis']) {
    await page.goto(`${path}?fen=${encodeURIComponent(CLUB)}`);
    await pickSquare(page, '#board', 'a7'); await pickSquare(page, '#board', 'b8'); // a pawn doesn’t go there
    await expect(page.locator('#promo'), path).toBeHidden();
    await pickSquare(page, '#board', 'a7'); await pickSquare(page, '#board', 'a8');
    await expect(page.locator('.promo-btn[aria-label="queen"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#promo')).toBeHidden();
    await expect(page.locator('#board .bk [tabindex="0"]')).toBeFocused();
  }
  await page.locator('#b-edit').click();
  await page.locator('#ed-empty').click();
  await page.locator('#palette').getByRole('button', { name: 'white rook' }).click();
  await pickSquare(page, '#board', 'd4');
  await expect(at(page, 'd4 white rook')).toBeFocused();
});

test('puzzle maker: pieces are put on the board with the keyboard', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzle-maker');
  await page.getByRole('button', { name: 'white rook' }).click();
  await pickSquare(page, '#board', 'd4');
  await expect(at(page, 'd4 white rook')).toBeFocused();
});

test('endgames can be played with the keyboard', async ({ page }) => {
  await newAccount(page);
  await page.goto('/endgames');
  await page.waitForFunction(() => window.__eg && !window.__eg.busy, null, { timeout: 45_000 });
  const move = await page.evaluate(() => { const G = __eg.G, n = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1); for (const [f, to] of G.pos.allDests()) for (const t of to) if (G.pos.board.get(f).role === 'king') return [n(f), n(t)]; });
  await pickSquare(page, '#board', move[0]); await pickSquare(page, '#board', move[1]);
  await expect(news(page)).toHaveText(/^Stockfish played /, { timeout: 30_000 });
});

test('Coordinates: places instead of names during a round, and a sign on a wrong square', async ({ page }) => {
  await newAccount(page);
  await page.goto('/coords');
  await page.locator('#start').click();
  await expect(page.locator('#board .bk div').first()).toHaveAttribute('aria-label', /^column 1 from the left, row 8 from the bottom$/);
  const [right, wrong] = await page.evaluate(() => { const t = __coords.R.target, f = document.querySelector('#board .sq').dataset.sq === 'h1'; const i = f ? 63 - ((7 - (t >> 3)) * 8 + (t & 7)) : (7 - (t >> 3)) * 8 + (t & 7); return [i, (i + 9) % 64]; });
  const pick = i => page.locator('#board .bk div').nth(i).dispatchEvent('click');
  await pick(wrong);
  await expect(page.locator('#miss')).toHaveText('1');
  await pick(right);
  await expect(page.locator('#score')).toHaveText('1');
});

test('Vision can be answered with the keyboard', async ({ page }) => {
  await newAccount(page);
  await page.goto('/vision');
  await page.locator('#b-start').click();
  await page.waitForFunction(() => window.__vision.R);
  const own = await page.evaluate(() => { const R = __vision.R, them = document.querySelector('.drill.on').dataset.d === 'hanging'; const c = them ? (R.me === 'white' ? 'black' : 'white') : R.me; const s = [...R.pos.board[c]][0]; return 'abcdefgh'[s & 7] + ((s >> 3) + 1); });
  await pickSquare(page, '#board', own);
  await expect(page.locator(`#board .bk [aria-label^="${own}"]`)).toHaveAttribute('aria-label', / · picked$/);
  await page.evaluate(() => __vision.submit());
  await expect(page.locator(`#board .bk [aria-label^="${own}"]`)).toHaveAttribute('aria-label', / · (right|wrong)$/);
  const sign = page.locator('#board .sq:is(.right, .wrong)').first();
  expect(await sign.evaluate(el => getComputedStyle(el, '::after').backgroundImage)).toContain('svg');
});

test('a board that is only looked at says what is on it', async ({ page }) => {
  await asGuest(page);
  await page.goto('/traps');
  await expect(page.locator('#peek')).toHaveAttribute('aria-label', /^White: king [a-h][1-8], .* Black: king /);
  await page.goto('/opening-quiz');
  await expect(page.getByRole('img', { name: /^White: king e1, queen d1, rooks a1 and h1/ })).toHaveCount(1);
});

test('colours and signs: a choice next to the boards that stays', async ({ page }) => {
  await asGuest(page);
  await page.goto('/analysis?fen=' + encodeURIComponent('rnbqkbnr/pppp1ppp/8/4p3/5P2/8/PPPPP1PP/RNBQKBNR b KQkq - 0 1') + '&moves=d8h4');
  const edge = () => square(page, 'h4').evaluate(el => getComputedStyle(el, '::before').borderTopStyle);
  const good = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--good').trim());
  const before = await good();
  expect(await edge()).not.toBe('dashed');
  await page.locator('#nv-user').click(); await page.locator('#nv-colors-btn').click();
  const pick = page.getByRole('button', { name: 'Colours and signs' });
  await expect(pick).toHaveAttribute('aria-pressed', 'false');
  await pick.press('Enter');
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  await expect(pick).toBeFocused();
  expect(await edge()).toBe('dashed');
  await page.goto('/puzzles');
  expect(await good(), 'on the next page too').not.toBe(before);
  await page.locator('#nv-user').click(); await page.locator('#nv-colors-btn').click();
  await page.getByRole('button', { name: 'Colours', exact: true }).click();
  expect(await good()).toBe(before);
});

test('Win the won game can be played with the keyboard', async ({ page }) => {
  await asGuest(page);
  await page.goto('/won-game');
  await page.waitForFunction(() => window.__won && __won.now.turn === __won.now.me);
  const from = await page.evaluate(() => { const names = [...document.querySelectorAll('#board .bk [role=button]')].map(c => c.getAttribute('aria-label')); return names.find(n => n.includes(`${__won.now.me} king`)).slice(0, 2); });
  await pickSquare(page, '#board', from);
  await expect(page.locator(`#board .bk [aria-label^="${from}"]`)).toHaveAttribute('aria-label', / · picked up$/);
  const to = await page.locator('#board .bk [aria-label$="can move here"]').first().getAttribute('aria-label');
  await pickSquare(page, '#board', to.slice(0, 2));
  await expect(news(page)).toHaveText(/^(White|Black) (king|queen|rook|bishop|knight|pawn|castles)/, { timeout: 30_000 });
});
