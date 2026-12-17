// POST /api/log  — public, no sign-in needed (people must be able to use both before or without an account)
//   { kind:'error', msg, src, line, col, stack, url }  -> an error in someone's browser, grouped so the founder sees each problem once with a count
//   { kind:'ev', ev }                                  -> a step of the sign-up funnel, counted per day; no cookie, no address, nothing about the person
//   { kind:'withdraw', name, email, user, detail }     -> "Botón de arrepentimiento": a request to undo an online purchase (Argentina, Res. 424/2020)
const L = require('./_lib');
const crypto = require('crypto');
const cut = (v, n) => String(v == null ? '' : v).slice(0, n);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  try {
    await L.init();
    const sql = L.db();
    const b = L.body(req) || {};
    let user = null; try { user = L.auth(req) || null; } catch (e) {}

    if (b.kind === 'error') {
      const msg = cut(b.msg, 300); if (!msg) return res.status(200).json({ ok: true });
      const src = cut(b.src, 200), line = Number(b.line) || 0, stack = cut(b.stack, 1500), url = cut(b.url, 200), ua = cut(req.headers['user-agent'], 200);
      const key = crypto.createHash('sha1').update(msg + '|' + src.replace(/\?.*$/, '') + '|' + line).digest('hex').slice(0, 16);
      const now = Date.now();
      const today = await sql`select count(*)::int as n from gs_errors where last > ${now - 864e5}`;
      if (today[0].n > 500) return res.status(200).json({ ok: true, capped: true });   // a flood guard
      await sql`insert into gs_errors (key, msg, src, line, stack, url, ua, users, n, first, last, done)
        values (${key}, ${msg}, ${src}, ${line}, ${stack}, ${url}, ${ua}, ${user ? JSON.stringify([user]) : '[]'}::jsonb, 1, ${now}, ${now}, false)
        on conflict (key) do update set n = gs_errors.n + 1, last = ${now}, url = excluded.url, ua = excluded.ua, stack = excluded.stack, done = false,
          users = case when ${user || ''} = '' or gs_errors.users ? ${user || ''} then gs_errors.users else (gs_errors.users || ${JSON.stringify(user ? [user] : [])}::jsonb) end`;
      return res.status(200).json({ ok: true });
    }

    if (b.kind === 'ev') {
      const EV = ['land', 'fit_start', 'fit_g', 'fit_o', 'fit_n', 'fit_try', 'start', 'signin', 'access'];
      const ev = String(b.ev || ''); if (EV.indexOf(ev) < 0) return res.status(200).json({ ok: true });
      if (user === L.ADMIN || /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp/i.test(String(req.headers['user-agent'] || ''))) return res.status(200).json({ ok: true, skipped: true });   // the founder's own visits and robots do not count
      await sql`create table if not exists gs_events (day text not null, ev text not null, n int not null default 0, primary key (day, ev))`;
      const day = new Date().toISOString().slice(0, 10);
      await sql`insert into gs_events (day, ev, n) values (${day}, ${ev}, 1) on conflict (day, ev) do update set n = least(gs_events.n + 1, 1000000)`;
      return res.status(200).json({ ok: true });
    }

    if (b.kind === 'withdraw') {
      if (String(b.website || '')) return res.status(200).json({ ok: true, code: 'ARR-000000' });   // robots fill the hidden field
      const name = cut(b.name, 80).trim(), email = cut(b.email, 120).trim().toLowerCase(), detail = cut(b.detail, 600).trim(), uname = cut(user || b.user, 30).trim().toLowerCase();
      if (name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return res.status(400).json({ error: 'bad-request' });
      const recent = await sql`select count(*)::int as n from gs_withdrawals where created > ${Date.now() - 864e5}`;
      if (recent[0].n > 100) return res.status(429).json({ error: 'busy' });
      const code = 'ARR-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      /* signed in with an active subscription started in the last 10 days: stop the renewals right away; the refund is made by hand from Mercado Pago */
      let cancelled = false;
      if (user) {
        try {
          const s = await sql`select id, created from gs_subs where username = ${user} and status = 'authorized' order by upd desc limit 1`;
          if (s.length && Date.now() - Number(s[0].created) <= 10 * 864e5) {
            const MP = require('./_mp');
            if (MP.ready()) { await MP.cancel(s[0].id); await sql`update gs_subs set status = 'cancelled', paid_until = 0, upd = ${Date.now()} where id = ${s[0].id}`; cancelled = true; }
          }
        } catch (e) {}
      }
      await sql`insert into gs_withdrawals (code, username, name, email, detail, cancelled, status, created) values (${code}, ${uname || null}, ${name}, ${email}, ${detail}, ${cancelled}, 'new', ${Date.now()})`;
      return res.status(200).json({ ok: true, code, cancelled });
    }
    return res.status(400).json({ error: 'kind' });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
