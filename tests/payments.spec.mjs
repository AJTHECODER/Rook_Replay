// Paying for Pro. The tests stand in for Razorpay: its order server is in tests/server.mjs, its payment window and its reports are here.
import { createHmac } from 'node:crypto';
import { test, expect, newAccount, post } from './helpers.mjs';

const DAY = 86400000, PRICE = { month: 9900, year: 79900 };
const sign = (secret, text) => createHmac('sha256', secret).update(text).digest('hex');
const signed = (order, payment) => ({ razorpay_order_id: order, razorpay_payment_id: payment, razorpay_signature: sign('test-secret', order + '|' + payment) });
let n = 0;
const newPayment = () => `pay_${Date.now().toString(36)}${process.pid}x${n++}`;
// Days of Pro left, to the nearest day (0 without Pro).
const daysLeft = async page => { const p = await (await page.request.get('/api/plan')).json(); return p.pro ? Math.round((p.pro_until - Date.now()) / DAY) : 0; };
// Razorpay's server tells the site what happened to a payment.
function report(page, event, order, payment, more = {}, secret = 'test-webhook') {
  const entity = { id: payment, order_id: order, amount: PRICE.month, amount_refunded: 0, ...more };
  const data = JSON.stringify({ entity: 'event', event, payload: { payment: { entity } } });
  return page.request.post('/api/pro/webhook', { data, headers: { 'content-type': 'application/json', 'x-razorpay-signature': sign(secret, data) } });
}
const refund = (page, order, payment, amount = PRICE.month, back = amount) => report(page, 'refund.processed', order, payment, { amount, amount_refunded: back });
const order = async (page, plan = 'month') => (await post(page, '/api/pro/order', { plan })).order_id;
async function pay(page, plan = 'month') {
  const id = await order(page, plan), payment = newPayment();
  await post(page, '/api/pro/verify', signed(id, payment));
  return { id, payment };
}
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
  test('the Terms and the refund page no longer say that paying is not open', async ({ page }) => {
    for (const path of ['/terms', '/refunds']) {
      await page.goto(path);
      await expect(page.locator('main')).not.toContainText('not open yet');
      expect(await page.content()).not.toContain('<!--pay');
    }
  });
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
