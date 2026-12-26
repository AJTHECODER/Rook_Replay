// Paying for Pro. The tests stand in for Razorpay: its order server is in tests/server.mjs, its reports in tests/pay.mjs and its payment window is here.
import { test, expect, newAccount } from './helpers.mjs';
import { PRICE, newPayment, order, pay, refund, report, signed } from './pay.mjs';

const DAY = 86400000;
// Days of Pro left, to the nearest day (0 without Pro).
const daysLeft = async page => { const p = await (await page.request.get('/api/plan')).json(); return p.pro ? Math.round((p.pro_until - Date.now()) / DAY) : 0; };
// Razorpay's payment window: it opens and does what the test says ('pay' or 'close').
async function paymentWindow(page, act, payment = newPayment()) {
  await page.route('https://checkout.razorpay.com/v1/checkout.js', route => route.fulfill({ contentType: 'text/javascript', body: `
    window.Razorpay = class { constructor(o) { window.asked = o; } open() { window.paymentWindow(window.asked.order_id).then(r => r ? window.asked.handler(r) : window.asked.modal.ondismiss()); } };` }));
  await page.exposeFunction('paymentWindow', id => (act === 'pay' ? signed(id, payment) : null));
  return payment;
}

test.describe('in the browser', () => {
  for (const [plan, name, days] of [['month', '1 month · ₹99', 30], ['year', '1 year · ₹799', 365]]) {
    test(`buying a ${plan}`, async ({ page }) => {
      await newAccount(page, { free: true });
      await paymentWindow(page, 'pay');
      await page.goto('/pro');
      await expect(page.locator('#me-status')).toContainText('Free');
      await expect(page.locator('#soon')).toBeHidden();
      await page.getByRole('button', { name }).click();
      await expect(page.locator('#buy-msg')).toContainText('Thank you! Pro is on until');
      await expect(page.locator('#me-status')).toContainText('Active until');
      expect(await page.evaluate(() => [window.asked.amount, window.asked.currency, window.asked.key])).toEqual([PRICE[plan], 'INR', 'rzp_test_key']);
      expect(await page.evaluate(() => window.asked.theme.color)).toMatch(/^#[0-9a-f]{6}$/i);
      expect(await daysLeft(page)).toBe(days);
    });
  }
  test('closing the payment window leaves everything as it was, and buying can be tried again', async ({ page }) => {
    await newAccount(page, { free: true });
    await paymentWindow(page, 'close');
    await page.goto('/pro');
    const button = page.getByRole('button', { name: '1 month · ₹99' });
    await button.click();
    await page.waitForFunction(() => window.asked);
    await expect(button).toBeEnabled();
    await expect(page.locator('#buy-msg')).toHaveText('');
    expect(await daysLeft(page)).toBe(0);
  });
  test('the internet drops right after paying: the page says so, and Razorpay’s report adds Pro', async ({ page }) => {
    await newAccount(page, { free: true });
    const payment = await paymentWindow(page, 'pay');
    await page.goto('/pro');
    await page.route('**/api/pro/verify', route => route.abort());
    await page.getByRole('button', { name: '1 month · ₹99' }).click();
    await expect(page.locator('#buy-msg')).toContainText('Pro will be added automatically');
    expect(await daysLeft(page)).toBe(0);
    expect((await report(page, 'payment.captured', await page.evaluate(() => window.asked.order_id), payment)).ok()).toBe(true);
    expect(await daysLeft(page)).toBe(30);
  });
  test('the words about buying: adults only, what Razorpay gets, and no unfinished part about the seller', async ({ page }) => {
    await newAccount(page, { free: true });
    await page.goto('/pro');
    await expect(page.locator('#buy-card')).toContainText('Only adults (18 or older) can buy Pro.');
    await page.goto('/terms');
    await expect(page.locator('main')).toContainText('Only adults (18 or older) may buy Pro.');
    // The names and the address aren't set in the tests, as on the live site for now.
    await expect(page.getByRole('heading', { name: 'Contact', exact: true })).toBeVisible();
    for (const path of ['/terms', '/terms.html']) expect(await (await page.request.get(path)).text()).not.toMatch(/Grievance|\{\{|seller:/);
    await page.goto('/privacy');
    await expect(page.locator('main')).toContainText('Payments go through Razorpay');
    await expect(page.locator('main')).not.toContainText("sell or share your data with anyone");
  });
  test('the Terms and the refund page no longer say that paying is not open', async ({ page }) => {
    for (const path of ['/terms', '/refunds', '/privacy', '/pro']) {
      await page.goto(path);
      await expect(page.locator('body')).not.toContainText(/not open yet|Payments open soon/);
      expect(await page.content()).not.toContain('<!--pay');
    }
  });
});

test('the Pro page shows the prices: to visitors in a card, to players on the buttons', async ({ page }) => {
  await page.goto('/pro');
  for (const price of [PRICE.month, PRICE.year]) await expect(page.locator('#price-card')).toContainText('₹' + price / 100);
  await expect(page.locator('#price-card')).toContainText('make a free account to buy it');
  await newAccount(page, { free: true });
  await page.reload();
  await expect(page.getByRole('button', { name: '1 month · ₹99' })).toBeVisible();
  await expect(page.locator('#price-card')).toBeHidden();
});

test.describe('on the server', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only about the server');

  test('one payment reported many times, also at the same moment, gives its days once', async ({ page }) => {
    await newAccount(page, { free: true });
    const id = await order(page), payment = newPayment();
    const all = await Promise.all([page.request.post('/api/pro/verify', { data: signed(id, payment) }), report(page, 'payment.captured', id, payment), report(page, 'order.paid', id, payment), report(page, 'payment.captured', id, payment)]);
    expect(all.map(r => r.status())).toEqual([200, 200, 200, 200]);
    expect(await daysLeft(page)).toBe(30);
  });
  test('the days come after the Pro time the player still has', async ({ page }) => {
    await newAccount(page); // with the free week
    await pay(page);
    expect(await daysLeft(page)).toBe(37);
    await pay(page, 'year');
    expect(await daysLeft(page)).toBe(402);
  });
  test('nothing for a failed payment, a wrong signature, a wrong amount or someone else’s payment', async ({ page, friend }) => {
    await newAccount(page, { free: true });
    await newAccount(friend, { free: true });
    const id = await order(page), payment = newPayment();
    expect((await report(page, 'payment.failed', id, payment)).ok()).toBe(true);
    expect((await report(page, 'payment.captured', id, payment, {}, 'guessed')).status()).toBe(400);
    await report(page, 'payment.captured', id, payment, { amount: 100 });
    expect((await page.request.post('/api/pro/verify', { data: { ...signed(id, payment), razorpay_signature: 'a'.repeat(64) } })).status()).toBe(400);
    expect((await friend.request.post('/api/pro/verify', { data: signed(id, payment) })).status()).toBe(400);
    expect((await page.request.post('/api/pro/order', { data: { plan: 'free' } })).status()).toBe(400);
    expect([await daysLeft(page), await daysLeft(friend)]).toEqual([0, 0]);
    // A failed try doesn't close the order: the next one, by another card, counts.
    await report(page, 'payment.captured', id, newPayment());
    expect(await daysLeft(page)).toBe(30);
  });
  test('a full refund takes away the days of that payment, once, and leaves other Pro time', async ({ page }) => {
    await newAccount(page); // with the free week
    const month = await pay(page), year = await pay(page, 'year');
    await refund(page, month.id, month.payment, PRICE.month, 5000); // only part of the money
    expect(await daysLeft(page)).toBe(402);
    expect((await refund(page, month.id, month.payment, PRICE.month, PRICE.month)).ok()).toBe(true);
    await refund(page, month.id, month.payment);
    expect(await daysLeft(page)).toBe(372);
    await refund(page, year.id, year.payment, PRICE.year);
    expect(await daysLeft(page)).toBe(7);
    // Late news of the payment, after its refund, gives nothing back.
    await report(page, 'payment.captured', month.id, month.payment);
    expect(await daysLeft(page)).toBe(7);
  });
  test('a player without other Pro time is back on Free after a refund', async ({ page }) => {
    await newAccount(page, { free: true });
    const { id, payment } = await pay(page);
    await refund(page, id, payment);
    expect(await daysLeft(page)).toBe(0);
  });
  test('paying twice for one order gives the days once, and refunding the extra payment keeps them', async ({ page }) => {
    await newAccount(page, { free: true });
    const { id, payment } = await pay(page), extra = newPayment();
    await report(page, 'payment.captured', id, extra);
    expect(await daysLeft(page)).toBe(30);
    await refund(page, id, extra);
    expect(await daysLeft(page)).toBe(30);
    await refund(page, id, payment);
    expect(await daysLeft(page)).toBe(0);
  });
  test('news of a refund before news of its payment', async ({ page }) => {
    await newAccount(page, { free: true });
    const id = await order(page), late = newPayment();
    await refund(page, id, late);
    await report(page, 'payment.captured', id, late);
    expect(await daysLeft(page)).toBe(0);
    await report(page, 'payment.captured', id, newPayment()); // paid again, this time kept
    expect(await daysLeft(page)).toBe(30);
  });
  test('the Pro page can load Razorpay’s window, and other pages keep their protection', async ({ page }) => {
    await newAccount(page, { free: true });
    expect((await page.request.get('/pro')).headers()['cross-origin-embedder-policy']).toBeUndefined();
    expect((await page.request.get('/analysis')).headers()['cross-origin-embedder-policy']).toBe('require-corp');
  });
});
