// "Start new game" plays the same opponent again, also one from a page of its own, and the choices above it still count.
import { test, expect, asGuest } from './helpers.mjs';

const game = page => page.evaluate(() => { const s = window.__chessApp.state; return { legend: s.legend, story: s.story, ladder: s.ladder, school: s.school, find: !!s.find, bot: s.bot, preset: s.preset, player: s.player, tc: s.tc, mode: s.mode, variant: s.variant, odds: s.odds }; });
// Starts a new game, and waits until it is there (Echo first looks up your earlier games).
const restart = async page => {
  await page.evaluate(() => { window.__chessApp.state.saved = 'old'; });
  await page.locator('#new-game').click();
  await expect.poll(() => page.evaluate(() => window.__chessApp.state.saved)).toBe(false);
};
const note = page => page.locator('#ladder-note');

test('a new game against a legend keeps the legend, with another colour, clock and level', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?legend=tal&level=600');
  await expect(note(page)).toContainText('Tal bot · level 600');
  await expect(page.locator('#bot')).toHaveValue('legend:tal');
  await restart(page);
  expect(await game(page)).toMatchObject({ legend: 'tal', preset: 'e600' });
  await expect(page.locator('#variant')).toBeDisabled();
  await expect(page.locator('#difficulty option')).toHaveCount(10);
  await page.locator('#difficulty').selectOption('e800');
  await expect(note(page), 'the game that is on keeps its level').toContainText('Tal bot · level 600');
  await page.locator('#color').selectOption('black');
  await page.locator('#tc').selectOption('3+0');
  await restart(page);
  expect(await game(page)).toMatchObject({ legend: 'tal', preset: 'e800', player: 'black', tc: '3+0' });
  await expect(note(page)).toContainText('Tal bot · level 800');
  // Also after a refresh.
  await page.reload();
  await expect(page.locator('#bot')).toHaveValue('legend:tal');
  await restart(page);
  expect(await game(page)).toMatchObject({ legend: 'tal', preset: 'e800' });
});

test('another legend, a bot or the ordinary Stockfish can be picked, and back', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?strength=e1300');
  await page.locator('#bot').selectOption('legend:morphy');
  await expect(page.locator('#bot-card')).toContainText('Morphy bot');
  await restart(page);
  expect(await game(page)).toMatchObject({ legend: 'morphy', preset: 'e1400' });
  await page.locator('#bot').selectOption('rio');
  await restart(page);
  expect(await game(page)).toMatchObject({ legend: null, bot: 'rio', preset: 'e400' });
  await page.locator('#bot').selectOption('');
  await page.locator('#difficulty').selectOption('e1700');
  await page.locator('#variant').selectOption('chess960');
  await restart(page);
  expect(await game(page)).toMatchObject({ legend: null, bot: null, preset: 'e1700', variant: 'chess960' });
  await expect(note(page)).toBeHidden();
  // Practising an opening is against Stockfish, so that choice is not there with a legend.
  await page.locator('#bot').selectOption('legend:tal');
  await expect(page.locator('#variant')).toHaveValue('standard');
  await page.locator('#more-opts summary').click();
  await expect(page.locator('#opening-row')).toBeHidden();
  await page.locator('#odds').selectOption({ index: 1 });
  await restart(page);
  expect(await game(page)).toMatchObject({ legend: 'tal', variant: 'standard' });
  expect((await game(page)).odds).not.toBe('none');
});

for (const [name, url, want, label] of [
  ['a boss of story mode', '/board?story=2&easier=1', { story: 1, preset: 'e400' }, 'Captain Gallop'],
  ['a ladder bot', '/board?ladder=0', { ladder: 0, preset: 'e200' }, 'Wiggly Worm'],
  ['a ladder bot that is also in the list', '/board?ladder=1', { ladder: 1, bot: 'rio', preset: 'e400' }, 'Rookie Rio'],
  ['the bot of the chess school', '/board?school=1', { school: true }, 'Chess school'],
  ['Echo', '/board?findelo=800', { find: true, preset: 'e800', tc: 'none' }, 'Echo'],
]) test(`a new game against ${name} is the same kind of game`, async ({ page }) => {
  await asGuest(page);
  await page.goto(url);
  await expect(page.locator('#bot')).toHaveValue('same');
  await expect(page.locator('#bot option:checked')).toContainText(label);
  await expect(page.locator('#difficulty')).toBeDisabled();
  await page.locator('#color').selectOption('black');
  await restart(page);
  expect(await game(page)).toMatchObject({ ...want, player: 'black' });
  await expect(note(page)).toBeVisible();
  // After a game for two on this device, the ordinary choices are back.
  await page.locator('#mode').selectOption('human');
  await restart(page);
  await page.locator('#mode').selectOption('engine');
  await expect(page.locator('#bot')).toHaveValue('');
  await expect(page.locator('#difficulty')).toBeEnabled();
});

test('after opening a game to look at, a boss is no longer picked', async ({ page }) => {
  await asGuest(page);
  await page.goto('/board?story=1');
  await expect(page.locator('#bot')).toHaveValue('same');
  await page.locator('#open-explorer').click();
  await page.locator('#ex-text').fill('1. e4 e5 2. Nf3');
  await page.locator('#ex-open').click();
  await expect(page.locator('#bot')).toHaveValue('');
  await expect(page.locator('#difficulty')).toBeEnabled();
});
