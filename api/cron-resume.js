// Daily: winter pauses that reach their date restart by themselves. Paddle and Stripe restart on their own (resume_at);
// Mercado Pago has no resume date, so its paused subscriptions are switched back on here. Harmless to call: only due pauses act.
const L = require('./_lib');
const MP = require('./_mp');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const secret = String(process.env.CRON_SECRET || ''), byCron = !!secret && L.safeEq(String(req.headers.authorization || ''), 'Bearer ' + secret);
  if (!byCron && (L.auth(req) !== L.ADMIN || L.isImp(req))) return res.status(401).json({ error: 'auth' });   /* fail closed: with no CRON_SECRET set, only the founder can run it; constant-time compare */
  try {
    await L.init(); const sql = L.db(), now = Date.now(), out = { resumed: 0, failed: 0 };
    const due = await sql`select id from gs_subs where pause_until > 0 and pause_until <= ${now}`;
    for (const d of due) {
      try { if (!/^pdl:|^sub_/.test(d.id) && MP.ready()) await MP.resume(d.id); await sql`update gs_subs set pause_until = 0, status = case when status = 'paused' then 'authorized' else status end, upd = ${now} where id = ${d.id}`; out.resumed++; }
      catch (e) { out.failed++; }
    }
    return res.status(200).json(Object.assign({ ok: true }, out));
  } catch (e) { return L.fail(res, e); }
};
