// The ready-made messages in a game with a friend: seen next to the board, for guests too, not too many, in your own language, and off when you want.
import { devices } from '@playwright/test';
import { test, expect, newAccount, post } from './helpers.mjs';

async function start(page, friend) {
  const name = await newAccount(page), { id } = await post(page, '/api/online', { minutes: 5, increment: 0, variant: 'standard', color: 'white' });
  await page.goto('/play/' + id);
  await friend.goto('/play/' + id);
  await friend.locator('#b-join').click();
  await expect(page.locator('#name-top')).toHaveText('Guest');
  return { id, name };
}
const boardTop = p => p.locator('#board').evaluate(b => Math.round(b.getBoundingClientRect().top + scrollY));
const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('on a phone, players and guests send messages from under the board and see them by the name', async ({ page, friend }) => {
  for (const p of [page, friend]) await p.setViewportSize(devices['iPhone 15'].viewport);
  const { name } = await start(page, friend);
  await page.locator('#b-say').click();
  await expect(page.locator('#say-btns button')).toHaveCount(12);
  const board = await boardTop(page);
  await expect(page.locator('#say-btns button').last()).toBeInViewport();
  await page.locator('#say').getByRole('button', { name: 'Good luck!' }).click();
  await expect(page.locator('#say-bot')).toHaveText('Good luck! 🍀');
  await expect(page.locator('#say')).toBeHidden();
  await expect(page.locator('#name-top')).toBeInViewport(); // back at the board
  await expect(friend.locator('#say-top')).toHaveText('Good luck! 🍀');
  await expect(friend.locator('#say-top')).toBeInViewport();
  await expect(friend.locator('#say-aloud')).toHaveText(`${name}: Good luck! 🍀`);
  expect(await boardTop(page)).toBe(board); // the board doesn't jump
  expect(await wide(friend)).toBeLessThanOrEqual(0);
  await friend.locator('#b-say').click();
  await friend.locator('#say').getByRole('button', { name: 'Thanks!' }).click();
  await expect(page.locator('#say-top')).toHaveText('Thanks! 🙏');
  await expect(page.locator('#say-top')).toBeHidden(); // it goes by itself, and an old one doesn't come back
  await page.reload();
  await expect(page.locator('#chat-log')).toContainText('Thanks!');
  await expect(page.locator('#say-top')).toBeHidden();

  // "Good game!" is for after the game.
  page.on('dialog', d => d.accept());
  await page.locator('#b-resign').click();
  await expect(page.locator('#over')).toBeVisible();
  await expect(page.locator('#b-resign')).toBeHidden();
  await page.locator('#b-say').click();
  await page.locator('#say').getByRole('button', { name: 'Good game!' }).click();
  await expect(friend.locator('#say-top')).toHaveText('Good game! 🤝');
});

test('hiding the chat hides the messages, and showing it brings back only new ones', async ({ page, friend }) => {
  await start(page, friend);
  await expect(page.locator('#b-say')).toBeHidden(); // the chat itself is next to the board
  await page.locator('#chat-mute').click();
  await friend.locator('#chat-btns').getByRole('button', { name: 'Wow!' }).click();
  await expect(friend.locator('#say-bot')).toHaveText('Wow! 😮');
  await page.waitForResponse(async r => /\/api\/online\/.*ver=/.test(r.url()) && (await r.json()).chatN === 1);
  await expect(page.locator('#say-top')).toBeHidden();
  await page.reload();
  await expect(page.locator('#chat-mute')).toHaveText('🔈 Show chat'); // remembered
  await expect(page.locator('#chat-btns')).toBeHidden();
  await page.locator('#chat-mute').click();
  await expect(page.locator('#chat-log')).toContainText('Wow!');
  await expect(page.locator('#say-top')).toBeHidden();
});

test('each player reads the messages in their own language', async ({ page, friend }) => {
  await friend.addInitScript(() => localStorage.setItem('cb-lang', 'de'));
  await start(page, friend);
  await page.locator('#chat-btns').getByRole('button', { name: 'Nice move!' }).click();
  await expect(friend.locator('#say-top')).toHaveText('Schöner Zug! 👏');
  await friend.locator('#chat-btns').getByRole('button', { name: 'Danke!' }).click();
  await expect(page.locator('#say-top')).toHaveText('Thanks! 🙏');
});

test('only a few messages in half a minute, and only from the list', async ({ page, friend }) => {
  const { id } = await start(page, friend), say = m => page.request.post(`/api/online/${id}/chat`, { data: { m } });
  for (const m of [12, -1, 'rude words', null]) expect((await say(m)).status(), String(m)).toBe(400);
  expect((await say(0)).status()).toBe(200);
  expect((await say(1)).status(), 'straight after another').toBe(429);
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(1600); expect((await say(1)).status()).toBe(200); }
  await page.waitForTimeout(1600);
  const sixth = await say(1);
  expect(sixth.status()).toBe(429);
  expect((await sixth.json()).error).toContain('Wait a little');
  await expect(friend.locator('#chat-log .cmsg')).toHaveCount(5);
  await friend.locator('#chat-btns').getByRole('button', { name: 'Hi!' }).click(); // the other player can still answer
  await expect(friend.locator('#say-bot')).toHaveText('Hi!');
});
