// Mercado Pago credentials and webhook secret configured in Vercel (2026-11-30).
// Mercado Pago subscriptions (preapproval): the golfer pays on Mercado Pago's own page; Golfimbul never sees a card.
// Needs MP_ACCESS_TOKEN in the project's environment. Until it is there, ready() is false and nothing is sent.
// Optional: MP_WEBHOOK_SECRET (to check that notifications really come from Mercado Pago), MP_CURRENCY (default ARS).
const crypto = require('crypto');
const API = 'https://api.mercadopago.com';
const ready = () => !!process.env.MP_ACCESS_TOKEN;
const currency = () => process.env.MP_CURRENCY || 'ARS';
const PLAN_NAMES = { lite: 'Lite', plus: 'Plus', pro: 'Pro' };

async function call(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.MP_ACCESS_TOKEN, 'X-Idempotency-Key': crypto.randomUUID() },
    body: body ? JSON.stringify(body) : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('mp-' + r.status); e.code = r.status; e.detail = (j && (j.message || j.error)) || ''; throw e; }
  return j;
}

// a monthly or annual subscription; the golfer is sent to init_point to approve it with their Mercado Pago account or card
async function subscribe({ user, email, plan, period, amount, backUrl }) {
  const annual = period === 'year';
  return call('POST', '/preapproval', {
    reason: 'Golfimbul ' + PLAN_NAMES[plan] + (annual ? ' (anual)' : ' (mensual)'),
    external_reference: [user, plan, annual ? 'year' : 'month'].join('|'),
    payer_email: email,
    back_url: backUrl,
    status: 'pending',
    auto_recurring: { frequency: annual ? 12 : 1, frequency_type: 'months', transaction_amount: Number(amount), currency_id: currency() }
  });
}
const get = id => call('GET', '/preapproval/' + encodeURIComponent(id));
const cancel = id => call('PUT', '/preapproval/' + encodeURIComponent(id), { status: 'cancelled' });
const pause = id => call('PUT', '/preapproval/' + encodeURIComponent(id), { status: 'paused' });
const resume = id => call('PUT', '/preapproval/' + encodeURIComponent(id), { status: 'authorized' });

// Mercado Pago signs each notification: x-signature "ts=…,v1=…" = HMAC-SHA256 of "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
function signed(req, dataId) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return true;   // not configured: we still never trust the notification itself — the subscription is always re-read from Mercado Pago
  const sig = String(req.headers['x-signature'] || ''), rid = String(req.headers['x-request-id'] || '');
  const parts = Object.fromEntries(sig.split(',').map(p => p.trim().split('=')));
  if (!parts.ts || !parts.v1) return false;
  const manifest = 'id:' + String(dataId || '').toLowerCase() + ';request-id:' + rid + ';ts:' + parts.ts + ';';
  const mac = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(parts.v1)); } catch (e) { return false; }
}

module.exports = { ready, currency, subscribe, get, cancel, pause, resume, signed, PLAN_NAMES };
