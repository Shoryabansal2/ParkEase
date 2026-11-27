'use client';

import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { ArrowRight, LoaderCircle, ShieldCheck } from 'lucide-react';

export default function RazorpayCheckout({ api, endpoint, payload = {}, userId, amount, title = 'Complete your payment', description, embedded, onPay, onCancel }) {
  const storageKey = `parkease:payment:${userId}:${endpoint}:${JSON.stringify(payload)}`;
  const [scriptReady, setScriptReady] = useState(false);
  const [restored, setRestored] = useState(false);
  const [proof, setProof] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const received = useRef(false);
  const formatted = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);

  useEffect(() => {
    try { setProof(JSON.parse(sessionStorage.getItem(storageKey))); } catch { setProof(null); }
    setRestored(true);
  }, [storageKey]);

  async function verify(payment) {
    setBusy(true);
    setError('');
    try {
      await onPay(payment);
      try { sessionStorage.removeItem(storageKey); } catch {}
      setProof(null);
    } catch (err) {
      setError(err.message);
      if (err.paymentStatus?.startsWith('REFUND')) {
        try { sessionStorage.removeItem(storageKey); } catch {}
        setProof(null);
      }
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (proof) return verify(proof);
    setBusy(true);
    setError('');
    received.current = false;
    try {
      const order = await api(endpoint, {
        method: 'POST',
        body: { ...payload, payment: { stage: 'order', expectedAmount: amount } }
      });
      const checkout = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: 'ParkEase',
        description: title,
        theme: { color: '#254b36' },
        modal: { ondismiss: () => { if (!received.current) setBusy(false); } },
        handler: response => {
          received.current = true;
          const payment = {
            stage: 'verify',
            orderId: response.razorpay_order_id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature
          };
          setProof(payment);
          try { sessionStorage.setItem(storageKey, JSON.stringify(payment)); } catch {}
          verify(payment);
        }
      });
      checkout.on('payment.failed', () => setError('Payment attempt failed. You can retry inside Razorpay.'));
      checkout.open();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return <section className={`payment-checkout ${embedded ? 'embedded-checkout' : ''}`} aria-label="Razorpay checkout">
    <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" onReady={() => setScriptReady(true)} onError={() => setError('Razorpay could not load. Check your connection and reload.')} />
    <div className="eyebrow"><ShieldCheck size={14} /> Razorpay Test Mode</div>
    <h2 id={embedded ? undefined : 'dialog-title'}>{title}</h2>
    <p className="dialog-description">{description}</p>
    <div className="checkout-amount"><span>Amount to pay</span><strong>{formatted}</strong><small>Test payment · no real charge</small></div>
    {error && <p className="checkout-error" role="alert">{error}</p>}
    <button type="button" className="btn primary full checkout-pay" disabled={busy || !restored || (!scriptReady && !proof)} onClick={pay}>
      {busy ? <LoaderCircle className="spin" size={17} /> : <ShieldCheck size={17} />}
      {proof ? 'Retry payment verification' : `Pay ${formatted} with Razorpay`}<ArrowRight size={17} />
    </button>
    <div className="checkout-secondary"><button type="button" disabled={busy} onClick={onCancel}>Back to review</button></div>
  </section>;
}
