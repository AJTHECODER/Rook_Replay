// The notification a player sees on their phone or computer (src/sw.js), delivered to a real service worker.
import { test, expect } from './helpers.mjs';

// The channel: only the full Chrome shows notifications, not its small test version. The flag: a service worker isn't fetched from the private copy's own certificate otherwise.
test.use({ serviceWorkers: 'allow', permissions: ['notifications'], channel: 'chromium', launchOptions: { args: ['--ignore-certificate-errors'] } });
test.skip(({ browserName }) => browserName !== 'chromium', 'only Chrome lets a test deliver one');

test('it says it’s your move, and nothing more', async ({ page, context, baseURL }) => {
  await page.goto('/login');
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
  const cdp = await context.newCDPSession(page);
  const found = new Promise(ok => cdp.on('ServiceWorker.workerRegistrationUpdated', e => { if (e.registrations[0]) ok(e.registrations[0].registrationId); }));
  await cdp.send('ServiceWorker.enable');
  const registrationId = await found;
  const push = data => cdp.send('ServiceWorker.deliverPushMessage', { origin: baseURL, registrationId, data });
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => [n.title, n.body, n.tag, n.data.url]));
  await push(JSON.stringify({ kind: 'turn', game: 'abcdefghij', start: false }));
  await expect.poll(shown).toEqual([['♟️ It’s your move', 'Your opponent has moved. Tap to open the game.', 'turn-abcdefghij', '/play/abcdefghij']]);
  await push('');
  await expect.poll(async () => (await shown()).map(n => n[2]).sort()).toEqual(['daily-puzzle', 'turn-abcdefghij']);
});
