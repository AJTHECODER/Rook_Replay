// The learning pages without a mouse: boards, lists and the chess clock.
import { test, expect, newAccount, asGuest, pieceOn } from './helpers.mjs';

// Goes to a square with the arrow keys and chooses it. at: the square the keyboard is on.
async function pickSquare(page, board, to) {
  await page.evaluate(b => document.querySelector(b + ' .bk [tabindex="0"]').focus(), board);
  for (let i = 0; i < 16; i++) {
    const at = await page.evaluate(() => document.activeElement.getAttribute('aria-label').slice(0, 2));
    if (at === to) break;
    const flipped = await page.evaluate(b => document.querySelector(b + ' .bk').firstChild.getAttribute('aria-label').startsWith('h1'), board);
    const dx = to.charCodeAt(0) - at.charCodeAt(0), dy = to[1] - at[1], s = flipped ? -1 : 1;
    await page.keyboard.press(dx ? (dx * s > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy * s > 0 ? 'ArrowUp' : 'ArrowDown'));
  }
  await page.keyboard.press('Enter');
}

test('a puzzle can be solved with the keyboard', async ({ page }) => {
  await asGuest(page);
  await page.goto('/puzzles');
  const uci = () => page.evaluate(() => { if (!__pz.P || __pz.P.done || __pz.P.pos.turn !== __pz.P.color) return null; const m = __pz.solutionMove(); return [__pz.sq(m.from), __pz.sq(m.to)]; });
  await expect(page.locator('#status-text')).toContainText('Your turn');
  await expect(page.locator('#board .bk [role=status]')).toContainText('The other side played');
  for (let i = 0; i < 40 && !(await page.evaluate(() => __pz.P.done)); i++) {
    const m = await uci();
    if (!m) { await page.waitForTimeout(200); continue; }
    await pickSquare(page, '#board', m[0]);
    await expect(page.locator(`#board .bk [aria-label^="${m[0]}"]`)).toHaveAttribute('aria-label', / · picked up$/);
    await expect(page.locator(`#board .bk [aria-label^="${m[1]}"]`)).toHaveAttribute('aria-label', / · can move here$/);
    await pickSquare(page, '#board', m[1]);
    await page.waitForTimeout(100);
    if (await page.locator('#promo').isVisible()) await page.keyboard.press('Enter');
  }
  await expect(page.locator('#status-text')).toContainText('Puzzle solved');
});

test('Bughouse can be played with the keyboard, also from the pocket', async ({ page }) => {
  await newAccount(page);
  await page.goto('/bughouse');
  await page.locator('#b-color').selectOption('white');
  await page.locator('#b-time').selectOption('0');
  await page.locator('#b-new').click();
  await pickSquare(page, '#board-a', 'e2');
  await pickSquare(page, '#board-a', 'e4');
  await expect(page.locator('#moves-a')).toContainText('1. e4');
  await page.evaluate(() => { for (const B of __bug.G.boards) B.thinking = true; __bug.setFen(0, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[N] w KQkq - 0 1'); });
  await page.locator('#a-bot .pk[data-role="knight"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#board-a .bk [aria-label^="f3"]')).toHaveAttribute('aria-label', 'f3 · can move here');
  await pickSquare(page, '#board-a', 'f3');
  await expect(page.locator('#moves-a')).toContainText('N@f3');
});

test('the lists of the database can be used with the keyboard', async ({ page }) => {
  await newAccount(page);
  await page.goto('/database');
  const move = page.locator('#ex-moves .rowgo').first();
  await expect(move).toBeVisible();
  const san = await move.textContent();
  await move.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#ex-line')).toContainText(san);
  expect(await page.evaluate(() => document.activeElement.closest('#ex-moves') !== null || document.activeElement.id === 'ex-back'), 'the keyboard stays in the list').toBe(true);
  await page.locator('#ex-games .rowgo').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#viewer')).toBeVisible();
  await page.locator('#v-close').focus();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => document.activeElement.closest('#ex-games') !== null)).toBe(true);
});

test('chess clock: Space on Pause pauses, and is a tap everywhere else', async ({ page }) => {
  await asGuest(page);
  await page.goto('/clock');
  const c = () => page.evaluate(() => ({ running: __clock.C.running, paused: __clock.C.paused }));
  await page.keyboard.press('Space');
  expect(await c()).toEqual({ running: 0, paused: false });
  await page.locator('#b-pause').focus();
  await page.keyboard.press('Space');
  expect(await c()).toEqual({ running: 0, paused: true });
  await page.keyboard.press('Space');
  expect(await c()).toEqual({ running: 0, paused: false });
  await page.locator('#b-pause').click(); await page.locator('#b-pause').click(); // with the mouse the button doesn't keep the keyboard
  await page.keyboard.press('Space');
  expect(await c()).toEqual({ running: 1, paused: false });
});
