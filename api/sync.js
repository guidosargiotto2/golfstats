// POST /api/sync   Authorization: Bearer <token>
// body { rounds:[{id, upd, ...}], deleted:[id] }  ->  { ok, rounds:[...], deleted:[id] }
// Per round the newest "upd" wins; deletions are kept as tombstones so they reach every device.
const L = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  try {
    const user = L.auth(req);
    if (!user) return res.status(401).json({ error: 'auth' });
    await L.init();
    const sql = L.db();
    if (!(await L.alive(sql, user))) return res.status(401).json({ error: 'auth' });
    const b = L.body(req);
    /* identity: the page says who it believes it is (b.as). If another tab signed in as someone else, the token and the page disagree: refuse, so one player's rounds are never stored under another */
    const prof = await sql`select display from gs_profiles where username = ${user}`;
    const display = (prof.length && prof[0].display) || L.FIRST[user] || user;
    const isMe = n => { const k = String(n || '').trim().toLowerCase(); return !!k && (k === user || k === String(display).toLowerCase() || k === String(L.FIRST[user] || '').toLowerCase()); };
    if (b.as != null && !isMe(b.as)) return res.status(409).json({ error: 'identity' });
    const rounds = (Array.isArray(b.rounds) ? b.rounds : []).filter(r => r && typeof r === 'object' && r.id && (!r.owner || isMe(r.owner))).slice(0, 2000);
    rounds.forEach(r => { if (!r.owner) r.owner = display; });
    const deleted = (Array.isArray(b.deleted) ? b.deleted : []).map(String).slice(0, 2000);
    const now = Date.now();
    const q = [];
    for (const r of rounds) {
      const id = String(r.id).slice(0, 80), upd = Math.max(1, Math.floor(+r.upd || 1));
      q.push(sql`insert into gs_rounds (username, id, data, upd, deleted) values (${user}, ${id}, ${JSON.stringify(r)}::jsonb, ${upd}, false)
                 on conflict (username, id) do update set data = excluded.data, upd = excluded.upd, deleted = false
                 where gs_rounds.upd < excluded.upd`);
    }
    for (const id of deleted) {
      q.push(sql`insert into gs_rounds (username, id, data, upd, deleted) values (${user}, ${id.slice(0, 80)}, '{}'::jsonb, ${now}, true)
                 on conflict (username, id) do update set deleted = true, upd = ${now}`);
    }
    if (q.length) await sql.transaction(q);
    /* repair: one of my OWN rows stamped with someone else's name is dropped, because it is not mine; the row's username column is the only authority on ownership.
       The former cross-account de-dup was removed on purpose: it decided deletions from a client-supplied owner string plus account age, so a crafted row carrying a
       victim's round id (round ids were discoverable through the friends feed) would soft-delete the victim's real round on their next sync. A row keyed to another
       account is never touched here now. */
    const lost = [];
    const own = await sql`select id, data->>'owner' as owner from gs_rounds where username = ${user} and not deleted`;
    own.forEach(x => { if (x.owner && !isMe(x.owner)) lost.push(x.id); });
    if (lost.length) await sql`update gs_rounds set deleted = true, data = '{}'::jsonb, upd = ${now} where username = ${user} and id = any(${Array.from(new Set(lost))})`;
    const rows = await sql`select id, data, deleted from gs_rounds where username = ${user}`;
    /* a password reset from Members reaches a device that is already signed in at its next sync; the founder looking at the account is not asked */
    let mustChange = false;
    if (!L.isImp(req)) { try { const mc = await sql`select must_change from gs_users where username = ${user}`; mustChange = !!(mc.length && mc[0].must_change); } catch (e) {} }
    return res.status(200).json({
      ok: true,
      mustChange,
      rounds: rows.filter(x => !x.deleted).map(x => x.data),
      deleted: rows.filter(x => x.deleted).map(x => x.id)
    });
  } catch (e) { return L.fail(res, e); }
};
