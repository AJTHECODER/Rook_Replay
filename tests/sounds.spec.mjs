// The sets of move sounds (src/sound-sets.js): picking one in the menu, hearing it, and hearing it on the boards.
import { test, expect, asGuest, tap } from './helpers.mjs';
import { onlineGame, boards } from './boards.mjs';
import { loadSrc } from './load-src.mjs';

const { SOUND_SETS, SOUND_KINDS, renderSound } = await loadSrc('sound-sets.js');
const print = samples => { let sum = 0; for (let i = 0; i < 2000; i++) sum += Math.abs(samples[i]); return samples.length + ':' + sum.toFixed(3); };
const known = new Map();
// Notes every sound a page starts, by comparing its samples with those of every sound in every set.
async function listen(page) {
  await page.addInitScript(() => {
    window.heard = [];
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...a) {
      const d = this.buffer.getChannelData(0); let sum = 0; for (let i = 0; i < 2000; i++) sum += Math.abs(d[i]);
      if (!this.loop) heard.push([this.buffer.sampleRate, d.length + ':' + sum.toFixed(3)]); // the music loops
      return start.apply(this, a);
    };
  });
  return async () => (await page.evaluate(() => window.heard.splice(0))).map(([rate, p]) => {
    if (!known.has(rate)) known.set(rate, new Map(Object.keys(SOUND_SETS).flatMap(s => SOUND_KINDS.map(k => [print(renderSound(s, k, rate)), `${s} ${k}`]))));
    return known.get(rate).get(p) || 'unknown';
  });
}
const all = set => SOUND_KINDS.map(k => `${set} ${k}`);
const use = (page, set, more = {}) => page.addInitScript(s => { if (!localStorage.getItem('rook-replay-settings')) localStorage.setItem('rook-replay-settings', s); }, JSON.stringify({ soundSet: set, ...more }));
const openMenu = async page => { await page.locator('#nv-user').click(); await page.locator('#nv-colors-btn').click(); };
const row = page => page.getByRole('group', { name: 'Move sounds' });

test('every sound starts and ends in silence, is never too loud, and is different from the others', () => {
  const seen = new Set();
  for (const set of Object.keys(SOUND_SETS)) for (const kind of SOUND_KINDS) for (const rate of [44100, 48000]) {
    const s = renderSound(set, kind, rate), top = Math.max(...s.map(Math.abs)), name = `${set} ${kind} at ${rate}`;
    expect(s.every(Number.isFinite), name).toBe(true);
    expect(top, name).toBeGreaterThan(.08); expect(top, name).toBeLessThan(.5);
    expect(Math.abs(s[0]), name).toBeLessThan(.02); expect(Math.abs(s[s.length - 1]), name).toBe(0);
    expect(Math.max(...s.slice(-Math.round(rate * .025)).map(Math.abs)) / top, name + ': cut off').toBeLessThan(.02);
    seen.add(print(s));
  }
  expect(seen.size).toBe(32);
});

test('a set picked in the account menu is heard at once, stays, and is used on the board', async ({ page }) => {
  await asGuest(page);
  const heard = await listen(page);
  await page.goto('/playing');
  await openMenu(page);
  await expect(row(page).getByRole('button', { name: 'Classic' })).toHaveAttribute('aria-pressed', 'true');
  await row(page).getByRole('button', { name: 'Marble' }).click();
  await expect.poll(heard).toEqual(all('marble'));
  await row(page).getByRole('button', { name: 'Wood' }).press('Enter');
  await expect.poll(heard).toEqual(all('wood'));
  await expect(row(page).getByRole('button', { name: 'Wood' })).toBeFocused();
  await page.goto('/board?side=white');
  await tap(page, 'e2', 'e4');
  await expect.poll(async () => (await heard())[0]).toBe('wood move');
});

test('the menu and the board settings show the same choice, and Off is silent', async ({ page }) => {
  await asGuest(page); await use(page, 'soft', { volume: 0 });
  const heard = await listen(page);
  await page.goto('/board?side=white');
  await openMenu(page);
  await expect(row(page).getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
  await row(page).getByRole('button', { name: 'Soft' }).click(); // also brings the volume back
  await expect.poll(heard).toEqual(all('soft'));
  await expect(page.locator('#volume')).toHaveValue('100');
  await row(page).getByRole('button', { name: 'Off' }).click();
  await expect(page.locator('#sound')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await tap(page, 'e2', 'e4');
  await expect(page.locator('#moves')).toContainText('e4');
  expect(await heard()).toEqual([]);
  await page.locator('#fold-board summary').click();
  await page.locator('#sound-set').selectOption('wood');
  await expect.poll(heard).toEqual(expect.arrayContaining(all('wood')));
  await expect(page.locator('#sound')).toBeChecked();
  // Another setting changed afterwards keeps the sounds.
  await page.locator('#anim').selectOption('off');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rook-replay-settings')))).toMatchObject({ sound: true, soundSet: 'wood', anim: 'off' });
});

test('two players hear a move, a capture, a check and the end', async ({ page }) => {
  await asGuest(page); await use(page, 'wood');
  const heard = await listen(page);
  await page.goto('/two-players');
  await page.getByRole('button', { name: 'Start the game' }).click();
  for (const [m, sound] of [['e2e4', 'move'], ['f7f5', 'move'], ['e4f5', 'capture'], ['a7a6', 'move'], ['d1h5', 'check'], ['g7g6', 'move'], ['f5g6', 'capture'], ['a6a5', 'move'], ['g6g7', 'end']]) {
    await page.waitForTimeout(550); // the board may still be turning
    await tap(page, m.slice(0, 2), m.slice(2));
    await expect.poll(heard, m).toEqual(['wood ' + sound]);
  }
});

test('friends hear the moves and the end in their own sounds', async ({ page, friend }) => {
  await use(page, 'wood'); await use(friend, 'marble');
  const one = await listen(page), two = await listen(friend);
  const { id } = await onlineGame(page, friend, ['f2f3', 'e7e5']);
  await friend.goto('/play/' + id);
  await expect(friend.locator('#board')).toBeVisible();
  await friend.mouse.click(3, 300);
  await one(); await two();
  await tap(page, 'g2', 'g4');
  await expect.poll(one).toEqual(['wood move']);
  await expect.poll(two).toEqual(['marble move']);
  await tap(friend, 'd8', 'h4');
  await expect.poll(one).toEqual(['wood end']);
  await friend.waitForTimeout(1500);
  expect(await two()).toEqual(['marble move', 'marble end']);
});

for (const [name, from, to, sounds] of [['lesson', 'e1', 'g1', ['soft move']], ['puzzles page', 'e1', 'g1', ['soft move']]]) test(`the ${name} uses the picked sounds`, async ({ page, friend }) => {
  await use(page, 'soft');
  const heard = await listen(page);
  await boards[name](page, friend);
  await heard();
  await tap(page, from, to);
  await expect.poll(async () => (await heard())[0]).toBe(sounds[0]);
});
