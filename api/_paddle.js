// Paddle Billing (merchant of record) for golfers outside Argentina: Paddle charges, handles tax in every country and invoices; Golfimbul never sees a card.
// Needs PADDLE_API_KEY (server key) and PADDLE_CLIENT_TOKEN (public, used by Paddle.js in the browser). PADDLE_WEBHOOK_SECRET checks notifications.
// PADDLE_ENV = 'sandbox' to test without real money (default: live). Keys set in Vercel on 30 Nov 2026 (client token replaced).
const crypto = require('crypto');
const env = () => (process.env.PADDLE_ENV === 'sandbox' ? 'sandbox' : 'production');
const API = () => (env() === 'sandbox' ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com');
// the client token goes to the browser, so only a real client-side token (live_… / test_…) is ever sent; a secret key pasted there by mistake never leaves the server
const clientToken = () => { const t = String(process.env.PADDLE_CLIENT_TOKEN || '').trim(); return /^(live|test)_[A-Za-z0-9]+$/.test(t) ? t : ''; };
const ready = () => !!(process.env.PADDLE_API_KEY && clientToken());
const NAMES = { lite: 'Lite', plus: 'Plus', pro: 'Pro' };

async function call(method, path, body) {
  const r = await fetch(API() + path, { method, headers: { Authorization: 'Bearer ' + process.env.PADDLE_API_KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('paddle-' + r.status); e.code = r.status; e.detail = (j && j.error && (j.error.detail || j.error.code)) || ''; throw e; }
  return j.data;
}

// a transaction with a recurring price built from the amount set in Admin; Paddle.js opens it as an overlay checkout on our own page
function transaction({ user, email, plan, period, amount, currency }) {
  const annual = period === 'year';
  const body = {
    items: [{ quantity: 1, price: {
      description: 'Golfimbul ' + NAMES[plan] + (annual ? ' yearly' : ' monthly'),
      name: 'Golfimbul ' + NAMES[plan] + (annual ? ' (yearly)' : ' (monthly)'),
      unit_price: { amount: String(Math.round(Number(amount) * 100)), currency_code: String(currency || 'USD').toUpperCase() },
      billing_cycle: { interval: annual ? 'year' : 'month', frequency: 1 },
      product: { name: 'Golfimbul ' + NAMES[plan], tax_category: 'standard' }
    } }],
    custom_data: { user, plan, period: annual ? 'year' : 'month' },
    collection_mode: 'automatic'
  };
  return call('POST', '/transactions', body).then(t => Object.assign({ email }, t));
}
const txn = id => call('GET', '/transactions/' + encodeURIComponent(id));
const sub = id => call('GET', '/subscriptions/' + encodeURIComponent(id));
const pauseUntil = (id, iso) => call('POST', '/subscriptions/' + encodeURIComponent(id) + '/pause', { effective_from: 'next_billing_period', resume_at: iso });
const resumeNow = id => call('POST', '/subscriptions/' + encodeURIComponent(id) + '/resume', { effective_from: 'immediately' });
const cancelAtEnd = id => call('POST', '/subscriptions/' + encodeURIComponent(id) + '/cancel', { effective_from: 'next_billing_period' });

// Paddle-Signature: "ts=…;h1=…" = HMAC-SHA256 of "<ts>:<raw body>" with the notification destination's secret key
function verify(raw, header) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET; if (!secret) return false;
  const parts = {}; String(header || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) { const k = p.slice(0, i).trim(); (parts[k] = parts[k] || []).push(p.slice(i + 1).trim()); } });
  const ts = parts.ts && parts.ts[0]; if (!ts || !parts.h1) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const mac = crypto.createHmac('sha256', secret).update(ts + ':' + raw).digest('hex');
  return parts.h1.some(v => { try { return crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(v)); } catch (e) { return false; } });
}

// what Golfimbul keeps from a Paddle subscription, in the same shape as the other providers ('pdl:' keeps its ids apart from Stripe's)
function shape(s) {
  const m = s.custom_data || {}, item = s.items && s.items[0], price = item && item.price;
  const end = s.current_billing_period && s.current_billing_period.ends_at ? Date.parse(s.current_billing_period.ends_at) : null;
  const cancelling = s.scheduled_change && s.scheduled_change.action === 'cancel';
  const st = (s.status === 'active' || s.status === 'trialing') ? (cancelling ? 'cancelled' : 'authorized') : s.status === 'canceled' ? 'cancelled' : (s.status === 'past_due' || s.status === 'paused') ? 'paused' : 'pending';
  return { id: 'pdl:' + s.id, raw: s.id, user: m.user, plan: m.plan, period: m.period === 'year' ? 'year' : 'month', status: st, end,
    amount: price && price.unit_price ? Number(price.unit_price.amount) / 100 : null, currency: price && price.unit_price ? price.unit_price.currency_code : '' };
}

module.exports = { pauseUntil, resumeNow, ready, clientToken, env, transaction, txn, sub, cancelAtEnd, verify, shape, NAMES };
