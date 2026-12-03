// POST /api/pay   Authorization: Bearer <token>   body { action, ... }
//   info                         -> { ready, currency, prices, sub }   (prices: monthly amount per plan; annual = 10 months)
//   checkout { plan, period, email } -> { url }   (Mercado Pago's page to approve the subscription)
//   sync { id }                  -> re-reads a subscription after the golfer comes back from Mercado Pago
//   cancel                       -> stops the next renewal; the plan stays until the end of the period already paid
//   admin: prices { lite, plus, pro }, subs
// POST /api/pay?hook=1  (no auth) -> Mercado Pago notifications. The notification is never trusted: the subscription is re-read from Mercado Pago.
const L = require('./_lib');
const MP = require('./_mp');
const ST = require('./_stripe');
const PD = require('./_paddle');
const PLANS = ['lite', 'plus', 'pro'];

async function stPrices(sql) {   // USD (or STRIPE_CURRENCY) monthly prices for golfers outside Argentina; defaults = the golf-ball prices
  const r = await sql`select v from gs_settings where k = 'st_prices'`;
  let p = {}; try { p = r.length ? JSON.parse(r[0].v) : {}; } catch (e) {}
  const D = { lite: 4.92, plus: 14.75, pro: 29.5 }, out = {};
  PLANS.forEach(k => { const n = Number(p[k]); out[k] = Number.isFinite(n) && n > 0 ? n : D[k]; });
  return out;
}
async function storeStripe(sql, x) {   // the same table as Mercado Pago, so plans, cancel and Admin work the same
  if (!x || !L.validUser(x.user || '') || !PLANS.includes(x.plan)) return null;
  const now = Date.now(), paidUntil = (x.status === 'authorized' || x.status === 'cancelled') ? (x.end || 0) : 0;
  await sql`insert into gs_subs (id, username, plan, period, status, amount, currency, next_date, paid_until, created, upd)
    values (${x.id}, ${x.user}, ${x.plan}, ${x.period}, ${x.status}, ${x.amount}, ${x.currency}, ${x.status === 'authorized' ? x.end : null}, ${paidUntil}, ${now}, ${now})
    on conflict (id) do update set status = excluded.status, amount = excluded.amount, currency = excluded.currency, next_date = excluded.next_date, paid_until = excluded.paid_until, upd = excluded.upd`;
  return x;
}
const readRaw = req => new Promise((ok, no) => { let d = ''; req.setEncoding('utf8'); req.on('data', c => { d += c; if (d.length > 1e6) req.destroy(); }); req.on('end', () => ok(d)); req.on('error', no); });

async function prices(sql) {
  const r = await sql`select v from gs_settings where k = 'mp_prices'`;
  let p = {}; try { p = r.length ? JSON.parse(r[0].v) : {}; } catch (e) {}
  const out = {}; PLANS.forEach(k => { const n = Number(p[k]); out[k] = Number.isFinite(n) && n > 0 ? n : null; });
  return out;
}

// store what Mercado Pago says about one subscription
async function store(sql, pa) {
  const ref = String(pa.external_reference || '').split('|'), user = ref[0], plan = ref[1], period = ref[2] === 'year' ? 'year' : 'month';
  if (!L.validUser(user || '') || !PLANS.includes(plan)) return null;
  const st = String(pa.status || 'pending'), next = pa.next_payment_date ? new Date(pa.next_payment_date).getTime() : null, now = Date.now();
  const old = await sql`select paid_until, next_date from gs_subs where id = ${String(pa.id)}`;
  const prevNext = old.length ? Number(old[0].next_date) || null : null;
  /* paid until: while active, the next charge date; once cancelled, the last date that was already paid for */
  const paidUntil = st === 'authorized' ? (next || now + 31 * 864e5) : (st === 'cancelled' || st === 'paused') ? (prevNext || (old.length ? Number(old[0].paid_until) || 0 : 0)) : 0;
  const amount = pa.auto_recurring ? Number(pa.auto_recurring.transaction_amount) || null : null, cur = pa.auto_recurring ? String(pa.auto_recurring.currency_id || '') : '';
  await sql`insert into gs_subs (id, username, plan, period, status, amount, currency, next_date, paid_until, created, upd)
    values (${String(pa.id)}, ${user}, ${plan}, ${period}, ${st}, ${amount}, ${cur}, ${next}, ${paidUntil}, ${now}, ${now})
    on conflict (id) do update set status = excluded.status, amount = excluded.amount, currency = excluded.currency, next_date = coalesce(excluded.next_date, gs_subs.next_date), paid_until = excluded.paid_until, upd = excluded.upd`;
  return { user, plan, status: st };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  try {
    await L.init();
    const sql = L.db();
    const Q = req.query || {};
    if (Q.paddle) {   // Paddle → us: signed with the destination's secret; the subscription is re-read from Paddle before anything changes
      if (!PD.ready()) return res.status(200).json({ ok: true, ignored: true });
      const raw = await readRaw(req);
      if (!PD.verify(raw, req.headers['paddle-signature'])) return res.status(400).json({ error: 'signature' });
      let ev = {}; try { ev = JSON.parse(raw); } catch (e) {}
      const o = ev.data || {}, type = String(ev.event_type || '');
      const sid = /^subscription\./.test(type) ? o.id : o.subscription_id;
      if (sid) { const x = PD.shape(await PD.sub(sid)); const m = o.custom_data || {}; if (!x.user && m.user) { x.user = m.user; x.plan = m.plan; x.period = m.period === 'year' ? 'year' : 'month'; } await storeStripe(sql, x); }
      return res.status(200).json({ ok: true });
    }
    if (Q.stripe) {   // Stripe → us: signed with the endpoint secret; the subscription is re-read from Stripe before anything changes
      if (!ST.ready()) return res.status(200).json({ ok: true, ignored: true });
      const raw = await readRaw(req);   /* the exact bytes Stripe signed: read the stream before anything parses req.body */
      if (!ST.verify(raw, req.headers['stripe-signature'])) return res.status(400).json({ error: 'signature' });
      let ev = {}; try { ev = JSON.parse(raw); } catch (e) {}
      const o = (ev.data && ev.data.object) || {};
      const sid = /^customer\.subscription\./.test(ev.type || '') ? o.id : (o.subscription && (o.subscription.id || o.subscription));
      if (sid) await storeStripe(sql, ST.shape(await ST.sub(sid)));
      return res.status(200).json({ ok: true });
    }
    if (Q.hook) {   // Mercado Pago → us
      const b = L.body(req) || {};
      const type = String(b.type || b.topic || Q.type || Q.topic || '');
      const id = String((b.data && b.data.id) || Q['data.id'] || Q.id || '');
      if (!MP.ready() || !id || !/preapproval/.test(type)) return res.status(200).json({ ok: true, ignored: true });
      if (!MP.signed(req, id)) return res.status(401).json({ error: 'signature' });
      const pa = await MP.get(id);
      const s = await store(sql, pa);
      return res.status(200).json({ ok: true, stored: !!s });
    }
    const me = L.auth(req);
    if (!me) return res.status(401).json({ error: 'auth' });
    if (!(await L.alive(sql, me))) return res.status(401).json({ error: 'auth' });
    const b = L.body(req), action = String(b.action || '');
    const ok = x => res.status(200).json(Object.assign({ ok: true }, x || {}));
    const bad = (c, e) => res.status(c).json({ error: e });
    const mySub = async () => { const r = await sql`select id, plan, period, status, amount, currency, next_date, paid_until, pause_until, last_pause from gs_subs where username = ${me} order by upd desc limit 1`; return r.length ? r[0] : null; };

    if (action === 'info') {
      const country = String(req.headers['x-vercel-ip-country'] || '').toUpperCase();
      return ok({ coachOff: await L.coachDiscount(sql, me), ready: MP.ready(), currency: MP.currency(), prices: await prices(sql), sub: await mySub(), country,
        stripe: { ready: ST.ready() || PD.ready(), via: PD.ready() ? 'paddle' : 'stripe', currency: PD.ready() ? 'USD' : ST.currency().toUpperCase(), prices: await stPrices(sql) },
        paddle: PD.ready() ? { token: PD.clientToken(), env: PD.env() } : null });
    }

    if (action === 'checkout' && b.provider === 'stripe' && PD.ready()) {   /* international golfers go through Paddle when it is connected */
      if (L.isImp(req)) return bad(403, 'impersonating');
      const plan = String(b.plan || ''), period = b.period === 'year' ? 'year' : 'month';
      if (!PLANS.includes(plan)) return bad(400, 'bad-plan');
      const pr = await stPrices(sql);
      const t = await PD.transaction({ user: me, plan, period, amount: Math.round((period === 'year' ? pr[plan] * 10 : pr[plan]) * (1 - ((await L.coachDiscount(sql, me)) || { off: 0 }).off) * 100) / 100, currency: 'USD' });
      return ok({ paddle: { txn: t.id, token: PD.clientToken(), env: PD.env() } });
    }
    if (action === 'checkout' && b.provider === 'stripe') {
      if (L.isImp(req)) return bad(403, 'impersonating');
      if (!ST.ready()) return bad(503, 'not-ready');
      const plan = String(b.plan || ''), period = b.period === 'year' ? 'year' : 'month', email = String(b.email || '').trim().slice(0, 120);
      if (!PLANS.includes(plan)) return bad(400, 'bad-plan');
      const pr = await stPrices(sql), base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'golfimbul.com');
      const cs = await ST.checkout({ user: me, email: /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email) ? email : '', plan, period, amount: Math.round((period === 'year' ? pr[plan] * 10 : pr[plan]) * (1 - ((await L.coachDiscount(sql, me)) || { off: 0 }).off) * 100) / 100,
        successUrl: base + '/?paid=1&provider=stripe&session_id={CHECKOUT_SESSION_ID}', cancelUrl: base + '/?paidcancel=1' });
      return ok({ url: cs.url, id: cs.id });
    }
    if (action === 'checkout') {
      if (L.isImp(req)) return bad(403, 'impersonating');
      if (!MP.ready()) return bad(503, 'not-ready');
      const plan = String(b.plan || ''), period = b.period === 'year' ? 'year' : 'month', email = String(b.email || '').trim().slice(0, 120);
      if (!PLANS.includes(plan)) return bad(400, 'bad-plan');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return bad(400, 'bad-email');
      const pr = await prices(sql); if (!pr[plan]) return bad(503, 'no-price');
      const cur = await mySub();
      if (cur && cur.status === 'authorized' && cur.plan === plan && cur.period === period) return bad(409, 'already');
      const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'golfimbul.com');
      const pa = await MP.subscribe({ user: me, email, plan, period, amount: Math.round((period === 'year' ? pr[plan] * 10 : pr[plan]) * (1 - ((await L.coachDiscount(sql, me)) || { off: 0 }).off) * 100) / 100, backUrl: base + '/?paid=1' });
      await store(sql, pa);
      return ok({ url: pa.init_point || pa.sandbox_init_point, id: pa.id });
    }

    if (action === 'sync' && b.paddleTxn) {   // Paddle checkout finished: the subscription can take a few seconds to exist
      if (!PD.ready()) return bad(503, 'not-ready');
      const t = await PD.txn(String(b.paddleTxn).replace(/[^A-Za-z0-9_]/g, '').slice(0, 80));
      if ((t.custom_data || {}).user !== me) return bad(403, 'not-yours');
      if (t.subscription_id) { const x = PD.shape(await PD.sub(t.subscription_id)); if (!x.user) { x.user = me; x.plan = t.custom_data.plan; x.period = t.custom_data.period === 'year' ? 'year' : 'month'; } await storeStripe(sql, x); }
      return ok({ sub: await mySub(), pending: !t.subscription_id });
    }
    if (action === 'sync' && b.session) {   // back from Stripe Checkout
      if (!ST.ready()) return bad(503, 'not-ready');
      const cs = await ST.session(String(b.session).replace(/[^A-Za-z0-9_]/g, '').slice(0, 100));
      if ((cs.client_reference_id || (cs.metadata || {}).user) !== me) return bad(403, 'not-yours');
      const sid = cs.subscription && (cs.subscription.id || cs.subscription);
      if (sid) await storeStripe(sql, ST.shape(await ST.sub(sid)));
      return ok({ sub: await mySub() });
    }
    if (action === 'sync') {   // back from Mercado Pago: read it now instead of waiting for the notification
      if (!MP.ready()) return bad(503, 'not-ready');
      const id = String(b.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
      if (!id) { const s = await mySub(); if (!s) return ok({ sub: null }); const pa = await MP.get(s.id); await store(sql, pa); return ok({ sub: await mySub() }); }
      const pa = await MP.get(id);
      if (String(pa.external_reference || '').split('|')[0] !== me) return bad(403, 'not-yours');
      await store(sql, pa);
      return ok({ sub: await mySub() });
    }

    if (action === 'pause') {   // winter pause: up to 4 months, once a year; billing stops after the period already paid, then restarts by itself
      if (L.isImp(req)) return bad(403, 'impersonating');
      const s = await mySub(); if (!s || s.status !== 'authorized') return bad(404, 'no-active');
      if (Number(s.pause_until) > Date.now()) return bad(409, 'already-paused');
      if (Number(s.last_pause) > Date.now() - 365 * 864e5) return bad(409, 'once-a-year');
      const months = Math.max(1, Math.min(4, parseInt(b.months, 10) || 0)); if (!months) return bad(400, 'months');
      const from = Math.max(Date.now(), Number(s.paid_until) || Number(s.next_date) || Date.now()), until = from + Math.round(months * 30.44 * 864e5);
      if (/^pdl:/.test(s.id)) await PD.pauseUntil(s.id.slice(4), new Date(until).toISOString());
      else if (/^sub_/.test(s.id)) await ST.pauseUntil(s.id, Math.floor(until / 1000));
      else { if (!MP.ready()) return bad(503, 'not-ready'); await MP.pause(s.id); try { await store(sql, await MP.get(s.id)); } catch (e) {} }
      await sql`update gs_subs set pause_until = ${until}, last_pause = ${Date.now()}, upd = ${Date.now()} where id = ${s.id}`;
      return ok({ sub: await mySub(), from, until });
    }
    if (action === 'resume') {   // back early from a winter pause
      if (L.isImp(req)) return bad(403, 'impersonating');
      const s = await mySub(); if (!s || !(Number(s.pause_until) > Date.now())) return bad(404, 'not-paused');
      if (/^pdl:/.test(s.id)) await PD.resumeNow(s.id.slice(4));
      else if (/^sub_/.test(s.id)) await ST.resumeNow(s.id);
      else { if (!MP.ready()) return bad(503, 'not-ready'); await MP.resume(s.id); try { await store(sql, await MP.get(s.id)); } catch (e) {} }
      await sql`update gs_subs set pause_until = 0, upd = ${Date.now()} where id = ${s.id}`;
      return ok({ sub: await mySub() });
    }
    if (action === 'cancel') {
      if (L.isImp(req)) return bad(403, 'impersonating');
      const s = await mySub(); if (!s || s.status !== 'authorized') return bad(404, 'no-active');   /* any provider: a golfer can always stop paying */
      if (/^pdl:/.test(s.id)) { const raw = s.id.slice(4); await PD.cancelAtEnd(raw); const x = PD.shape(await PD.sub(raw)); x.user = x.user || me; x.plan = x.plan || s.plan; await storeStripe(sql, x); return ok({ sub: await mySub() }); }   /* Paddle: stops renewing at the end of the paid period */
      if (/^sub_/.test(s.id)) { await ST.cancelAtEnd(s.id); await storeStripe(sql, ST.shape(await ST.sub(s.id))); return ok({ sub: await mySub() }); }   /* Stripe: stops renewing, keeps the plan to the end of the paid period */
      if (!MP.ready()) return bad(503, 'not-ready');
      await MP.cancel(s.id); const pa = await MP.get(s.id); await store(sql, pa);
      return ok({ sub: await mySub() });
    }

    if (action === 'stPrices') {
      if (me !== L.ADMIN || L.isImp(req)) return bad(403, 'admin');
      const p = {}; PLANS.forEach(k => { const n = Math.round(Number(b[k]) * 100) / 100; if (Number.isFinite(n) && n > 0 && n < 100000) p[k] = n; });
      await sql`insert into gs_settings (k, v) values ('st_prices', ${JSON.stringify(p)}) on conflict (k) do update set v = excluded.v`;
      return ok({ prices: await stPrices(sql) });
    }
    if (action === 'prices' || action === 'subs') {
      if (me !== L.ADMIN || L.isImp(req)) return bad(403, 'admin');
      if (action === 'prices') {
        const p = {}; PLANS.forEach(k => { const n = Math.round(Number(b[k])); if (Number.isFinite(n) && n > 0 && n < 10000000) p[k] = n; });
        await sql`insert into gs_settings (k, v) values ('mp_prices', ${JSON.stringify(p)}) on conflict (k) do update set v = excluded.v`;
        return ok({ prices: await prices(sql) });
      }
      const r = await sql`select s.username, p.display, s.plan, s.period, s.status, s.amount, s.currency, s.next_date, s.paid_until, s.upd from gs_subs s left join gs_profiles p on p.username = s.username order by s.upd desc limit 200`;
      return ok({ ready: MP.ready(), signed: !!process.env.MP_WEBHOOK_SECRET, stripe: { ready: ST.ready(), signed: !!process.env.STRIPE_WEBHOOK_SECRET, prices: await stPrices(sql) }, paddle: { ready: PD.ready(), env: PD.env(), signed: !!process.env.PADDLE_WEBHOOK_SECRET }, subs: r });
    }
    return bad(400, 'unknown-action');
  } catch (e) {
    return res.status(e.code && e.code >= 400 && e.code < 600 ? 502 : 500).json({ error: String(e.message || e), detail: e.detail || undefined });
  }
};
