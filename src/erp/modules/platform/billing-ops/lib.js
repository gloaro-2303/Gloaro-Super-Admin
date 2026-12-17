import { api, errorMessage } from '../../../api';
import { downloadExport } from '../../../components/ui';

/*
 * C2 billing-ops helpers shared by the Super Admin billing/finance pages, the School Admin
 * billing page and the public pay-link page.
 */

export const CYCLES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Half-yearly' },
  { value: 'annual', label: 'Annual' },
];

export const REQUEST_KINDS = {
  upgrade: 'Upgrade',
  downgrade: 'Downgrade',
  renewal: 'Renewal',
  cycle_change: 'Change billing cycle',
  change: 'Plan change',
};

/** Download a server file (PDF / CSV / XLSX) through the authenticated API client. */
export function download(url, { params, format, filename } = {}) {
  return downloadExport(url, { params, format, filename });
}

/** Month key YYYY-MM for a Date. */
export const monthKeyOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const pct = (v) => (v == null ? '—' : `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`);

/** Balance still due on a presented invoice (server already returns `balance`). */
export const balanceOf = (inv) => Number(inv?.balance ?? (Number(inv?.totalAmount ?? inv?.total ?? 0) - Number(inv?.amountPaid ?? 0)));

let razorpayPromise = null;
/** Loads https://checkout.razorpay.com/v1/checkout.js once. */
export function loadRazorpay() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser'));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (!razorpayPromise) {
    razorpayPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.async = true;
      s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay did not load')));
      s.onerror = () => { razorpayPromise = null; reject(new Error('Could not load the payment window. Check your connection.')); };
      document.body.appendChild(s);
    });
  }
  return razorpayPromise;
}

/**
 * Create an order, open Razorpay Checkout and verify the signature on the server.
 * `createOrder()` and `verify(body)` are the endpoint calls (portal or pay-link variants).
 * In mock mode (keyId rzp_test_mock) there is no real checkout: the caller is told so.
 * Resolves with the verify response, or null when the payer closed the window.
 */
export async function payWithRazorpay({ createOrder, verify, name, description, prefill }) {
  const order = (await createOrder()).data.data;
  if (order.keyId === 'rzp_test_mock') {
    throw new Error('The payment gateway is in test-mock mode; online checkout is unavailable. Configure live Razorpay keys.');
  }
  const Razorpay = await loadRazorpay();
  return new Promise((resolve, reject) => {
    const rzp = new Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: name || 'Subscription payment',
      description,
      prefill,
      handler: async (resp) => {
        try {
          const res = await verify({ orderId: resp.razorpay_order_id, paymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature });
          resolve(res.data.data);
        } catch (e) {
          reject(new Error(errorMessage(e)));
        }
      },
      modal: { ondismiss: () => resolve(null) },
    });
    rzp.on?.('payment.failed', (r) => reject(new Error(r?.error?.description || 'Payment failed')));
    rzp.open();
  });
}

export const portalApi = {
  order: (invoiceId) => () => api.post(`/school/billing/invoices/${invoiceId}/pay-order`),
  verify: (body) => api.post('/school/billing/payments/verify', body),
};

export const payLinkApi = {
  order: (token) => () => api.post(`/public/billing/pay/${token}/order`),
  verify: (token) => (body) => api.post(`/public/billing/pay/${token}/verify`, body),
};
