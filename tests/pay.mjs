// Standing in for Razorpay: paying, refunding and telling the site about it. Its order server is in tests/server.mjs.
import { createHmac } from 'node:crypto';
import { post } from './helpers.mjs';

export const PRICE = { month: 9900, year: 79900 };
const sign = (secret, text) => createHmac('sha256', secret).update(text).digest('hex');
export const signed = (order, payment) => ({ razorpay_order_id: order, razorpay_payment_id: payment, razorpay_signature: sign('test-secret', order + '|' + payment) });
let n = 0;
export const newPayment = () => `pay_${Date.now().toString(36)}${process.pid}x${n++}`;
// Razorpay's server tells the site what happened to a payment.
export function report(page, event, order, payment, more = {}, secret = 'test-webhook') {
  const entity = { id: payment, order_id: order, amount: PRICE.month, amount_refunded: 0, ...more };
  const data = JSON.stringify({ entity: 'event', event, payload: { payment: { entity } } });
  return page.request.post('/api/pro/webhook', { data, headers: { 'content-type': 'application/json', 'x-razorpay-signature': sign(secret, data) } });
}
export const refund = (page, order, payment, amount = PRICE.month, back = amount) => report(page, 'refund.processed', order, payment, { amount, amount_refunded: back });
export const order = async (page, plan = 'month') => (await post(page, '/api/pro/order', { plan })).order_id;
export async function pay(page, plan = 'month') {
  const id = await order(page, plan), payment = newPayment();
  await post(page, '/api/pro/verify', signed(id, payment));
  return { id, payment };
}
