import { test, expect, newAccount } from './helpers.mjs';
import { contactReply } from '../src/report-replies.js';

// The automatic answers after a report or a contact message (src/report-replies.js).
const get = async (p, url) => (await p.request.get(url)).json();

// The site takes 5 messages a day from one network and other tests need them, so here the answer comes from the same
// function the server uses. That the server sends it is tested with a real message in safety.spec.mjs.
test('a contact message is answered at once, to fit what it is about and how we can write back', async ({ page }) => {
  await page.route('**/api/contact', r => { const b = r.request().postDataJSON(); return r.fulfill({ json: { ok: true, reply: contactReply(b.topic, null, b.email, 'CB-7K4Q2M') } }); });
  await page.goto('/contact?topic=bug');
  await page.locator('#cf-msg').fill('The clock stops');
  await page.locator('#cf-send').click();
  const box = page.locator('#cf .ok');
  await expect(box).toContainText('Thank you for telling us about this problem!');
  await expect(box).toContainText('Your ticket number is CB-7K4Q2M.');
  await expect(box).toContainText('we can’t write back');
  await expect(box).toContainText('This is an automatic reply.');
  await expect(box).toBeFocused();
  await page.getByRole('link', { name: 'Send another message' }).click();
  await expect(page.locator('#cf-msg')).toHaveValue('');

  // The address is shown as text, so a typing mistake can be seen.
  await page.locator('#cf-topic').selectOption('refund');
  await page.locator('#cf-msg').fill('Please refund me');
  await page.locator('#cf-email').fill('<b>pat</b>@example.com');
  await page.locator('#cf-send').click();
  await expect(box).toContainText('Your refund request has arrived.');
  await expect(box).toContainText('<b>pat</b>@example.com');
});

test('a report about a player is answered, and only the person who sent it knows', async ({ page, friend }) => {
  const bad = await newAccount(page), name = await newAccount(friend);
  await friend.goto('/profile?u=' + bad);
  const report = async (why, block) => {
    await friend.locator('#pp-report').click();
    await friend.locator('#rp-why').selectOption(why);
    if (block) await friend.locator('#rp-block').check();
    await friend.getByRole('button', { name: 'Send report' }).click();
    await expect(friend.locator('#pp-msg')).toContainText('Your report was sent.');
    return friend.locator('#pp-msg').textContent();
  };
  expect(await report('cheating')).toContain('Winning a lot doesn’t always mean cheating');
  expect(await report('behaviour')).toContain('you can block them');
  const blocked = await report('pretending', true);
  expect(blocked).toContain('Never give anyone your password');
  expect(blocked).toContain(`You also blocked ${bad}.`);
  expect((await get(page, '/api/me')).user.notice, 'no notice for the reported player').toBeNull();
  expect(JSON.stringify(await get(page, '/api/friends')), 'nothing about it on their lists').not.toContain(name);
});
