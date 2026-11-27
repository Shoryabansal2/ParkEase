import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const paymentError = (status, message) => Object.assign(new Error(message), { status });
const orderId = z.string().regex(/^order_[a-zA-Z0-9]{1,58}$/);
const proofSchema = z.object({
  stage: z.literal('verify'),
  orderId,
  paymentId: z.string().regex(/^pay_[a-zA-Z0-9]{1,60}$/),
  signature: z.string().regex(/^[a-f0-9]{64}$/)
}).strict();
const orderSchema = z.object({ stage: z.literal('order'), expectedAmount: z.number().nonnegative() }).strict();
export const gatewayPaymentSchema = z.discriminatedUnion('stage', [orderSchema, proofSchema]);

// Each paid order is tied to the original endpoint and checkout details.
function contextHash(req) {
  const { payment, ...details } = req.body;
  const entries = Object.entries(details).sort(([a], [b]) => a.localeCompare(b));
  return createHash('sha256').update(JSON.stringify([req.path, entries])).digest('hex');
}

export class OrderQuote extends Error {
  constructor(purpose, amount) {
    super('Razorpay order quote');
    this.purpose = purpose;
    this.amount = amount;
  }
}

export function createRazorpay({ keyId, secret, request = fetch }) {
  const ready = /^rzp_test_[a-zA-Z0-9]+$/.test(keyId || '') && Boolean(secret);
  async function call(path, body) {
    try {
      const response = await request(`https://api.razorpay.com/v1${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10000)
      });
      if (response.ok) return await response.json();
    } catch { /* Report a generic error without exposing credentials or provider payloads. */ }
    throw paymentError(502, 'Razorpay could not complete the request. Check the payment status before paying again.');
  }
  return {
    ready, keyId,
    createOrder: amount => call('/orders', { amount, currency: 'INR', partial_payment: false, receipt: randomUUID() }),
    async verify(order, proof) {
      const expected = createHmac('sha256', secret).update(`${order.id}|${proof.paymentId}`).digest();
      if (!timingSafeEqual(expected, Buffer.from(proof.signature, 'hex'))) throw paymentError(400, 'Invalid Razorpay signature.');
      const payment = await call(`/payments/${proof.paymentId}`);
      if (payment.id !== proof.paymentId || payment.order_id !== order.id || payment.currency !== 'INR' || payment.amount !== Number(order.amount)) {
        throw paymentError(400, 'Razorpay payment does not match the order.');
      }
      return payment;
    },
    refund: (id, amount, receipt) => call(`/payments/${id}/refund`, { amount, receipt })
  };
}

export function checkoutRoutes(store, gateway, { hydrate, membershipResult }) {
  async function respondToReplay(order, res) {
    if (order.status !== 'FULFILLED') return false;
    if (order.bookingId) {
      const booking = await store.get('bookings', order.bookingId);
      res.status(order.purpose === 'BOOKING' ? 201 : 200).json((await hydrate([booking]))[0]);
    } else {
      res.json(membershipResult(await store.get('users', order.userId), order.purpose));
    }
    return true;
  }

  async function guard(req, res, next) {
    if (!gateway) {
      if (req.body?.payment?.stage) throw paymentError(400, 'Razorpay checkout is disabled.');
      return next();
    }
    if (!gateway.ready) throw paymentError(503, 'Razorpay Test Mode keys are missing or invalid.');
    const payment = gatewayPaymentSchema.parse(req.body?.payment);
    req.gatewayPayment = payment;
    if (payment.stage === 'order') return next();
    const order = await store.get('paymentOrders', payment.orderId);
    if (!order || order.userId !== req.user.id || order.contextHash !== contextHash(req)) {
      throw paymentError(403, 'This order does not belong to this checkout.');
    }
    const captured = await gateway.verify(order, payment);
    if (order.paymentId && order.paymentId !== captured.id) throw paymentError(409, 'This order already has a different payment.');
    if (await respondToReplay(order, res)) return;
    if (order.status !== 'OPEN') throw paymentError(409, `Payment requires review. Reference ${order.id}.`);
    if (captured.status !== 'captured' || captured.amount_refunded > 0) {
      throw paymentError(409, 'Payment capture is pending or the payment was refunded. Verify the existing payment before trying again.');
    }
    req.verifiedPayment = { order, captured };
    next();
  }

  async function refund(pending) {
    if (!gateway?.ready) return;
    try {
      const result = await gateway.refund(pending.paymentId, Number(pending.amount), pending.id);
      const status = result.status === 'processed' ? 'REFUNDED' : result.status === 'pending' ? 'REFUND_REQUESTED' : 'REFUND_REVIEW';
      await store.transaction({ table: 'paymentOrders', id: pending.id }, async tx => {
        await tx.update('paymentOrders', pending.id, { status });
        if (await tx.get('payments', pending.paymentId)) await tx.update('payments', pending.paymentId, { status });
      });
    } catch {
      // Keep the reference for Dashboard review if the provider response was lost.
    }
  }

  async function handleError(error, req, res) {
    if (error instanceof OrderQuote) {
      const amount = Math.round(error.amount * 100);
      if (amount < 100) throw paymentError(400, 'Choose a parking duration with a total of at least ₹1.');
      const order = await gateway.createOrder(amount);
      if (!orderId.safeParse(order.id).success || order.amount !== amount || order.currency !== 'INR') {
        throw paymentError(502, 'Razorpay returned an unexpected order.');
      }
      await store.transaction(null, tx => tx.insert('paymentOrders', {
        id: order.id, amount, userId: req.user.id, purpose: error.purpose, contextHash: contextHash(req),
        status: 'OPEN', createdAt: new Date().toISOString()
      }));
      res.json({ orderId: order.id, keyId: gateway.keyId, amount, currency: 'INR' });
      return true;
    }
    if (!req.verifiedPayment) return false;
    const { order, captured } = req.verifiedPayment;
    // Only a business conflict can claim a refund. Transient storage errors remain retryable.
    const result = await store.transaction({ table: 'paymentOrders', id: order.id }, async tx => {
      const current = await tx.get('paymentOrders', order.id);
      if (current.status !== 'OPEN' || ![400, 403, 404, 409].includes(error.status)) return { current };
      const pending = await tx.update('paymentOrders', order.id, { status: 'REFUND_REVIEW', paymentId: captured.id });
      return { current: pending, pending };
    });
    if (await respondToReplay(result.current, res)) return true;
    if (result.pending) await refund(result.pending);
    if (result.current.status === 'OPEN') return false;
    const latest = await store.get('paymentOrders', order.id);
    res.status(409).json({ error: `Checkout could not be completed. Refund status: ${latest.status}. Reference ${order.id}.`, paymentStatus: latest.status });
    return true;
  }
  return { guard, handleError, refund };
}
