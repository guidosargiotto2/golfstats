// POST /api/pay   Authorization: Bearer <token>   body { action, ... }
//   info                         -> { ready, currency, prices, sub }   (prices: monthly amount per plan; annual = 10 months)
//   checkout { plan, period, email } -> { url }   (Mercado Pago's page to approve the subscription)
//   sync { id }                  -> re-reads a subscription after the golfer comes back from Mercado Pago
//   cancel                       -> stops the next renewal; the plan stays until the end of the period already paid
//   admin: prices { lite, plus, pro }, subs
// POST /api/pay?hook=1  (no auth) -> Mercado Pago notifications. The notification is never trusted: the subscription is re-read from Mercado Pago.
const L = require('./_lib');
const MP = require('./_mp');
const PLANS = ['lite', 'plus', 'pro'];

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
    const mySub = async () => { const r = await sql`select id, plan, period, status, amount, currency, next_date, paid_until from gs_subs where username = ${me} order by upd desc limit 1`; return r.length ? r[0] : null; };

    if (action === 'info') return ok({ ready: MP.ready(), currency: MP.currency(), prices: await prices(sql), sub: await mySub() });

    if (action === 'checkout') {
      if (L.isImp(req)) return bad(403, 'impersonating');
      if (!MP.ready()) return bad(503, 'not-ready');
      const plan = String(b.plan || ''), period = b.period === 'year' ? 'year' : 'month', email = String(b.email || '').trim().slice(0, 120);
      if (!PLANS.includes(plan)) return bad(400, 'bad-plan');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return bad(400, 'bad-email');
      const pr = await prices(sql); if (!pr[plan]) return bad(503, 'no-price');
      const cur = await mySub();
      if (cur && cur.status === 'authorized' && cur.plan === plan && cur.period === period) return bad(409, 'already');
      const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'golfimbul.vercel.app');
      const pa = await MP.subscribe({ user: me, email, plan, period, amount: period === 'year' ? pr[plan] * 10 : pr[plan], backUrl: base + '/?paid=1' });
      await store(sql, pa);
      return ok({ url: pa.init_point || pa.sandbox_init_point, id: pa.id });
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

    if (action === 'cancel') {
      if (L.isImp(req)) return bad(403, 'impersonating');
      if (!MP.ready()) return bad(503, 'not-ready');
      const s = await mySub(); if (!s || s.status !== 'authorized') return bad(404, 'no-active');
      await MP.cancel(s.id); const pa = await MP.get(s.id); await store(sql, pa);
      return ok({ sub: await mySub() });
    }

    if (action === 'prices' || action === 'subs') {
      if (me !== L.ADMIN || L.isImp(req)) return bad(403, 'admin');
      if (action === 'prices') {
        const p = {}; PLANS.forEach(k => { const n = Math.round(Number(b[k])); if (Number.isFinite(n) && n > 0 && n < 10000000) p[k] = n; });
        await sql`insert into gs_settings (k, v) values ('mp_prices', ${JSON.stringify(p)}) on conflict (k) do update set v = excluded.v`;
        return ok({ prices: await prices(sql) });
      }
      const r = await sql`select s.username, p.display, s.plan, s.period, s.status, s.amount, s.currency, s.next_date, s.paid_until, s.upd from gs_subs s left join gs_profiles p on p.username = s.username order by s.upd desc limit 200`;
      return ok({ ready: MP.ready(), signed: !!process.env.MP_WEBHOOK_SECRET, subs: r });
    }
    return bad(400, 'unknown-action');
  } catch (e) {
    return res.status(e.code && e.code >= 400 && e.code < 600 ? 502 : 500).json({ error: String(e.message || e), detail: e.detail || undefined });
  }
};
