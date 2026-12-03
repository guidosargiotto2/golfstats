// Stripe subscriptions for golfers outside Argentina: they pay on Stripe's own Checkout page; Golfimbul never sees a card.
// Needs STRIPE_SECRET_KEY (sk_live_… or sk_test_…) and STRIPE_WEBHOOK_SECRET (whsec_…). Until the key is there, ready() is false.
// Optional: STRIPE_CURRENCY (default usd).
const crypto = require('crypto');
const API = 'https://api.stripe.com/v1';
const ready = () => !!process.env.STRIPE_SECRET_KEY;
const currency = () => (process.env.STRIPE_CURRENCY || 'usd').toLowerCase();
const NAMES = { lite: 'Lite', plus: 'Plus', pro: 'Pro' };

// Stripe takes form-encoded bodies with bracketed keys: a[b][c]=v
function form(obj, pre, out) {
  out = out || [];
  Object.keys(obj).forEach(k => {
    const v = obj[k], key = pre ? pre + '[' + k + ']' : k;
    if (v == null) return;
    if (typeof v === 'object') form(v, key, out); else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  });
  return out.join('&');
}
async function call(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: Object.assign({ Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' }, method === 'POST' ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
    body: body ? form(body) : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('stripe-' + r.status); e.code = r.status; e.detail = (j && j.error && j.error.message) || ''; throw e; }
  return j;
}

// a Checkout page for a monthly or yearly subscription; the price is built on the fly from the amount set in Admin
function checkout({ user, email, plan, period, amount, successUrl, cancelUrl }) {
  const annual = period === 'year';
  const meta = { user, plan, period: annual ? 'year' : 'month' };
  return call('POST', '/checkout/sessions', {
    mode: 'subscription',
    client_reference_id: user,
    customer_email: email || undefined,
    success_url: successUrl,
    cancel_url: cancelUrl,
    allow_promotion_codes: 'true',
    line_items: { 0: { quantity: 1, price_data: { currency: currency(), unit_amount: Math.round(Number(amount) * 100), recurring: { interval: annual ? 'year' : 'month' }, product_data: { name: 'Golfimbul ' + NAMES[plan] + (annual ? ' (yearly)' : ' (monthly)') } } } },
    metadata: meta,
    subscription_data: { metadata: meta }
  });
}
const session = id => call('GET', '/checkout/sessions/' + encodeURIComponent(id));
const sub = id => call('GET', '/subscriptions/' + encodeURIComponent(id));
const pauseUntil = (id, unix) => call('POST', '/subscriptions/' + encodeURIComponent(id), { pause_collection: { behavior: 'void', resumes_at: String(unix) } });
const resumeNow = id => call('POST', '/subscriptions/' + encodeURIComponent(id), { pause_collection: '' });
const cancelAtEnd = id => call('POST', '/subscriptions/' + encodeURIComponent(id), { cancel_at_period_end: 'true' });

// Stripe-Signature: "t=…,v1=…" = HMAC-SHA256 of "<t>.<raw body>" with the endpoint's signing secret; reject anything older than 5 minutes
function verify(raw, header) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET; if (!secret) return false;
  const parts = {}; String(header || '').split(',').forEach(p => { const i = p.indexOf('='); if (i > 0) { const k = p.slice(0, i).trim(); (parts[k] = parts[k] || []).push(p.slice(i + 1).trim()); } });
  const t = parts.t && parts.t[0]; if (!t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const mac = crypto.createHmac('sha256', secret).update(t + '.' + raw).digest('hex');
  return parts.v1.some(v => { try { return crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(v)); } catch (e) { return false; } });
}

// what Golfimbul keeps from a Stripe subscription, in the same shape as Mercado Pago's
function shape(s) {
  const m = s.metadata || {}, item = s.items && s.items.data && s.items.data[0];
  const end = Number(s.current_period_end || (item && item.current_period_end) || 0) * 1000;
  const st = s.status === 'active' || s.status === 'trialing' ? (s.cancel_at_period_end ? 'cancelled' : 'authorized') : s.status === 'canceled' ? 'cancelled' : (s.status === 'past_due' || s.status === 'unpaid' || s.status === 'paused') ? 'paused' : 'pending';
  const price = item && item.price;
  return { id: s.id, user: m.user, plan: m.plan, period: m.period === 'year' ? 'year' : 'month', status: st, end: end || null,
    amount: price && price.unit_amount != null ? price.unit_amount / 100 : null, currency: price ? String(price.currency || '').toUpperCase() : '' };
}

module.exports = { pauseUntil, resumeNow, ready, currency, checkout, session, sub, cancelAtEnd, verify, shape, NAMES };
