import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createRazorpay } from '../src/razorpay.js';
import { createStore } from './test-store.js';
import { TEST_PAYMENT_DETAILS } from '../../shared/payment-validation.mjs';

test('Razorpay checkout verifies capture, fulfills once and refunds a conflicting payment', async t => {
  const store = await createStore();
  const secret = 'test-gateway-secret';
  const orders = new Map(), captures = new Map(), refunds = [];
  const gateway = createRazorpay({
    keyId: 'rzp_test_example', secret,
    request: async (url, options) => {
      if (url.endsWith('/orders')) {
        const order = { ...JSON.parse(options.body), id: `order_test${orders.size + 1}` };
        orders.set(order.id, order);
        return Response.json(order);
      }
      if (url.endsWith('/refund')) {
        refunds.push(JSON.parse(options.body));
        return Response.json({ status: 'processed' });
      }
      return Response.json(captures.get(url.split('/').at(-1)));
    }
  });
  const app = createApp(store, { secret: 'test-session-secret', gateway });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await store.close(); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  let driver;
  async function post(path, body, token = driver) {
    const response = await fetch(base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  }
  driver = (await post('/auth/demo', { role: 'DRIVER' })).data.token;
  const operator = (await post('/auth/demo', { role: 'OPERATOR' })).data.token;
  const start = Date.now() + 5 * 3600000;
  const body = { slotId: 'cp-central-1', startAt: new Date(start).toISOString(), endAt: new Date(start + 3600000).toISOString(), vehicle: 'DL 01 TEST 1234' };
  const prepare = (path, details, expectedAmount, token) => post(path, { ...details, payment: { stage: 'order', expectedAmount } }, token);
  function capture({ orderId, amount }) {
    const paymentId = `pay_test${captures.size + 1}`;
    captures.set(paymentId, { id: paymentId, order_id: orderId, amount, currency: 'INR', method: 'upi', status: 'captured' });
    const signature = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
    return { stage: 'verify', orderId, paymentId, signature };
  }
  assert.equal((await post('/bookings', { ...body, payment: { method: 'UPI', outcome: 'SUCCESS', details: TEST_PAYMENT_DETAILS.UPI } })).status, 400);
  assert.equal((await prepare('/bookings', body, 1)).status, 409);
  assert.equal(orders.size, 0);
  const first = await prepare('/bookings', body, 50);
  const second = await prepare('/bookings', body, 50);
  assert.equal(first.status, 200);
  assert.equal(first.data.amount, 5000);
  assert.equal((await store.all('bookings')).length, 0);
  const proof = capture(first.data);
  assert.equal((await post('/bookings', { ...body, vehicle: 'DL 01 TEST 9999', payment: proof })).status, 403);
  assert.equal((await post('/bookings', { ...body, payment: { ...proof, signature: '0'.repeat(64) } })).status, 400);
  const payment = captures.get(proof.paymentId);
  payment.status = 'authorized';
  assert.equal((await post('/bookings', { ...body, payment: proof })).status, 409);
  payment.status = 'captured';
  const [a, b] = await Promise.all([post('/bookings', { ...body, payment: proof }), post('/bookings', { ...body, payment: proof })]);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.equal(a.data.id, b.data.id);
  assert.equal((await store.all('payments')).length, 1);
  const loser = await post('/bookings', { ...body, payment: capture(second.data) });
  assert.equal(loser.status, 409);
  assert.equal(loser.data.paymentStatus, 'REFUNDED');
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].amount, 5000);

  const extensionPath = `/bookings/${a.data.id}/extend`;
  const extension = { hours: 0.5, expectedEndAt: a.data.endAt };
  const extensionOrder = await prepare(extensionPath, extension, 20);
  const extended = await post(extensionPath, { ...extension, payment: capture(extensionOrder.data) });
  assert.equal(extended.status, 200);
  assert.equal(Number(extended.data.total), 70);
  const cancelled = await post(`/bookings/${a.data.id}/cancel`, {});
  assert.equal(cancelled.status, 200);
  assert.ok(cancelled.data.payments.every(receipt => receipt.status === 'REFUNDED'));
  assert.equal(refunds.length, 3);

  for (const [path, amount, token] of [['/membership/activate', 999, driver], ['/operator/pro/activate', 1499, operator]]) {
    const order = await prepare(path, {}, amount, token);
    const payment = capture(order.data);
    const activated = await post(path, { payment }, token);
    assert.equal(activated.status, 200);
    assert.equal(activated.data.payment, 'RAZORPAY');
    assert.equal(activated.data.price, amount);
    assert.equal((await post(path, { payment }, token)).status, 200);
  }
  assert.equal((await store.all('payments')).length, 4);
});
