// The Payments card on /admin: the owner sees what happened to a payment, and nobody else can.
import { test, expect, newAccount, post } from './helpers.mjs';
import { pay, order, refund, report, newPayment, PRICE } from './pay.mjs';

const find = async (admin, q) => (await admin.request.get('/api/admin/payments?q=' + encodeURIComponent(q))).json();
async function look(admin, q) {
  await admin.locator('#pay-q').fill(q);
  await admin.getByRole('button', { name: 'Look up' }).click();
}

test('the owner finds a payment by name and by payment ID, and sees whether Pro was used', async ({ page, friend }) => {
  await newAccount(page, { admin: true });
  const name = await newAccount(friend, { free: true }), out = page.locator('#pay-out');
  await page.goto('/admin');
  await look(page, name);
  await expect(out).toContainText('never opened the payment window');
  const { payment } = await pay(friend);
  await look(page, name.toUpperCase());
  await expect(out).toContainText('₹99 · 1 month Paid');
  await expect(out).toContainText('has Pro until');
  await expect(out).toContainText('nothing saved shows it');
  await post(friend, '/api/mates', { ids: ['bishop-knight'] });
  await look(page, payment);
  await expect(out).toContainText(name);
  await expect(out).toContainText('Pro used after paying: yes');
  await expect(out).toContainText('1 Pro checkmate pattern learned');
  await look(page, 'pay_nobody');
  await expect(out).toContainText('gave nobody Pro here');
  await look(page, 'nobody-with-this-name');
  await expect(out).toContainText('No player has that name');
  await page.setViewportSize({ width: 360, height: 700 });
  await look(page, name);
  await expect(out).toContainText(payment);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('unpaid, refunded and double payments, Pro time from elsewhere, and what was done before paying', async ({ page, friend, browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the server');
  await newAccount(page, { admin: true });
  const name = await newAccount(friend); // with the free week
  await post(friend, '/api/mates', { ids: ['bishop-knight'] }); // in the free week, before paying
  const unpaid = await order(friend, 'year'), { id, payment } = await pay(friend), extra = newPayment();
  let d = await find(page, name);
  const of = o => d.payments.find(p => p.order_id === o);
  expect(of(unpaid)).toMatchObject({ status: 'created', paid_at: null, amount: PRICE.year });
  expect(of(id).used).toEqual([]);
  expect(Math.round((of(id).from_at - of(id).paid_at) / 86400000)).toBe(7);
  await report(friend, 'payment.captured', id, extra);
  await refund(friend, id, extra);
  await refund(friend, id, payment);
  d = await find(page, payment);
  expect(of(id).refunded_at).toBeGreaterThan(0);
  expect(d.extra.map(x => x.payment_id)).toEqual([extra]);
  // Not for players, also not about themselves.
  expect((await friend.request.get('/api/admin/payments?q=' + payment)).status()).toBe(403);
  // The record of the payment stays when the account goes.
  const { users } = await (await page.request.get('/api/admin/users')).json();
  expect((await page.request.delete('/api/admin/users/' + users.find(u => u.username === name).id)).ok()).toBe(true);
  d = await find(page, payment);
  expect(d).toMatchObject({ found: true, user: null });
  expect(d.payments.map(p => p.order_id)).toEqual([id]);
});

test('more puzzles in a day than Free allows counts as using Pro', async ({ page, friend, browserName }) => {
  test.skip(browserName !== 'chromium', 'only about the server');
  await newAccount(page, { admin: true });
  const name = await newAccount(friend, { free: true });
  await pay(friend);
  const ids = await puzzleIds(friend, 16);
  for (const [i, p] of ids.entries()) {
    if (i === 15) expect((await find(page, name)).payments[0].used).toEqual([]);
    await post(friend, '/api/puzzles/result', { id: p.id, band: p.band, ok: true });
  }
  expect((await find(page, name)).payments[0].used).toMatchObject([{ what: 'puzzle-days', n: 1 }]);
});
async function puzzleIds(page, n) {
  const list = await (await page.request.get('/data/puzzles/r0600.json')).json();
  return list.slice(0, n).map(p => ({ id: p[0], band: 600 }));
}
