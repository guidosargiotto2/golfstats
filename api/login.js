// GET  /api/login  -> { api:true, db:<bool> }   (lets the app know sync is available)
// POST /api/login  { user, pass }                              -> sign in
//                  { user, pass, register:true, name, code }   -> create an account (open sign-up; email asked for)
//                  { action:'setpass', old, pass } + Bearer     -> change password
//                  { action:'resetRequest', who, contact }      -> forgot password: a request the founder answers with a one-time link
//                  { action:'resetDo', token, pass }            -> set a new password with that link
// Wrong passwords are throttled: 5 in 15 minutes locks that username for 15 minutes; 25 from one address locks the address.
// The four original players sign in the first time with their old password (= username) and must then choose a new one.
const L = require('./_lib');

async function profileName(sql, user, fallback) {
  const prof = await sql`select display from gs_profiles where username = ${user}`;
  if (prof.length) return prof[0].display;
  const display = fallback || user;
  await sql`insert into gs_profiles (username, display) values (${user}, ${display}) on conflict (username) do nothing`;
  return display;
}

let extraReady = null;
function extra(sql) {
  if (!extraReady) extraReady = Promise.all([
    sql`create table if not exists gs_login_fails (k text primary key, n int not null default 0, first bigint not null)`,
    sql`create table if not exists gs_emails (username text primary key, email text not null unique, created timestamptz default now())`,   // the address a golfer signs up with, to recover the account
    sql`create table if not exists gs_resets (id text primary key, who text, username text, contact text, status text not null default 'new', token_hash text, expires bigint, created bigint not null)`
  ]).catch(e => { extraReady = null; throw e; });
  return extraReady;
}
const WIN = 15 * 60 * 1000, USER_MAX = 5, IP_MAX = 25;
const ipOf = req => String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '').split(',')[0].trim().slice(0, 60) || 'unknown';
async function locked(sql, keys) {
  const now = Date.now(), rows = await sql`select k, n, first from gs_login_fails where k = any(${keys})`;
  for (const r of rows) { const max = r.k.startsWith('u:') ? USER_MAX : IP_MAX; if (now - Number(r.first) < WIN && r.n >= max) return Math.ceil((Number(r.first) + WIN - now) / 60000); }
  return 0;
}
async function failed(sql, keys) {
  const now = Date.now();
  for (const k of keys) await sql`insert into gs_login_fails (k, n, first) values (${k}, 1, ${now}) on conflict (k) do update set
    n = case when ${now} - gs_login_fails.first > ${WIN} then 1 else gs_login_fails.n + 1 end,
    first = case when ${now} - gs_login_fails.first > ${WIN} then ${now} else gs_login_fails.first end`;
}
const sha = t => L.crypto.createHash('sha256').update(String(t)).digest('hex');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    if (!L.hasDb()) return res.status(200).json({ api: true, db: false, signup: true, vars: L.dbVarNames() });
    /* The course database stays on the server. The app downloads only the courses a player needs (?codes=), finds the rest by search (?q=)
       or by closeness to a course (?near=). ?all=1 is the whole list, for the admin's course panel only. */
    const Q = req.query || {}, pd = r => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data);
    const light = r => { const d = pd(r) || {}; return { code: r.code, name: d.name, loc: d.loc || {}, empty: d.empty ? true : undefined }; };
    const ACC_FROM = 'áàâãäéèêëíìîïóòôõöúùûüñç', ACC_TO = 'aaaaaeeeeiiiiooooouuuunc';
    const plain = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[%_\\]/g, ' ').trim();
    let courses = {}, results;
    /* Course data is for signed-in players only, a limited amount per account per day (it is licensed data: no anonymous or bulk reading). */
    const wants = Q.codes || Q.q || Q.near || Q.all, who = wants ? L.auth(req) : null, DAY_LIMIT = 1500;
    if (wants && !who) return res.status(401).json({ error: 'auth' });
    if (Q.all && who !== L.ADMIN) return res.status(403).json({ error: 'admin' });
    try {
      await L.init(); const sql = L.db();
      if (wants && who !== L.ADMIN) {
        if (!(await L.alive(sql, who))) return res.status(401).json({ error: 'auth' });
        const day = new Date().toISOString().slice(0, 10), cost = Q.codes ? Math.max(1, String(Q.codes).split(',').length) : 3;
        const u = await sql`insert into gs_usage (username, day, n) values (${who}, ${day}, ${cost}) on conflict (username, day) do update set n = gs_usage.n + ${cost} returning n`;
        if (u.length && u[0].n > DAY_LIMIT) return res.status(429).json({ error: 'daily-limit' });
      }
      if (Q.codes) {
        const list = String(Q.codes).split(',').map(x => x.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')).filter(Boolean).slice(0, 120);
        if (list.length) (await sql`select code, data from gs_courses where code = any(${list})`).forEach(r => { courses[r.code] = pd(r); });
      } else if (Q.q) {
        const q = plain(Q.q).slice(0, 60);
        if (q.length >= 2) { const like = '%' + q + '%', pre = q + '%';
          results = (await sql`select code, data from gs_courses
            where translate(lower(data->>'name'), ${ACC_FROM}, ${ACC_TO}) like ${like} or translate(lower(coalesce(data->'loc'->>'city','')), ${ACC_FROM}, ${ACC_TO}) like ${like}
            order by (translate(lower(data->>'name'), ${ACC_FROM}, ${ACC_TO}) like ${pre}) desc, data->>'name' limit 40`).map(light); }
        else results = [];
      } else if (Q.near) {
        const code = String(Q.near).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), me = await sql`select data from gs_courses where code = ${code}`;
        const lo = Q.country ? { country: String(Q.country), state: String(Q.state || ''), city: String(Q.city || '') } : (me.length ? (pd(me[0]).loc || {}) : null);
        results = lo && lo.country ? (await sql`select code, data from gs_courses where data->'loc'->>'country' = ${lo.country} and coalesce(data->'loc'->>'state','') = ${lo.state || ''} and code <> ${code} and (data->>'empty') is null
            order by (coalesce(data->'loc'->>'city','') = ${lo.city || ''}) desc, data->>'name' limit 10`).map(light) : [];
      } else if (Q.all) {
        (await sql`select code, data from gs_courses`).forEach(r => { courses[r.code] = pd(r); });
      }
    } catch (e) { courses = {}; }
    return res.status(200).json({ api: true, db: true, signup: true, providers: L.providersOn(), lazy: true, courses, results });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  try {
    const b = L.body(req);
    await L.init();
    const sql = L.db();

    /* ---- someone without an account asks for one (Golfimbul is in an early demo): saved for the founder, never shown to anyone else ---- */
    if (b.action === 'requestAccess') {
      await sql`create table if not exists gs_access_requests (id text primary key, name text not null, email text not null, note text, lang text, status text not null default 'new', created timestamptz default now())`;
      const name = String(b.name || '').trim().slice(0, 80), email = String(b.email || '').trim().toLowerCase().slice(0, 120), note = String(b.note || '').trim().slice(0, 500);
      if (String(b.website || '')) return res.status(200).json({ ok: true });                  // a field people never see: only robots fill it
      if (name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return res.status(400).json({ error: 'bad-request' });
      const recent = await sql`select count(*)::int as n from gs_access_requests where created > now() - interval '1 day'`;
      if (recent[0].n >= 60) return res.status(429).json({ error: 'busy' });                  // a flood guard, far above real use
      const dup = await sql`select id from gs_access_requests where email = ${email} and status = 'new'`;
      if (dup.length) { await sql`update gs_access_requests set name = ${name}, note = ${note} where id = ${dup[0].id}`; return res.status(200).json({ ok: true, again: true }); }
      await sql`insert into gs_access_requests (id, name, email, note, lang) values (${'a' + L.crypto.randomBytes(6).toString('hex')}, ${name}, ${email}, ${note}, ${b.lang === 'es' ? 'es' : 'en'})`;
      return res.status(200).json({ ok: true });
    }

    /* ---- forgot password: the request reaches the founder (Admin -> Password resets), who sends back a one-time link ---- */
    if (b.action === 'resetRequest') {
      await extra(sql);
      const ip = 'r:' + ipOf(req);
      if (await locked(sql, [ip])) return res.status(429).json({ error: 'too-many', minutes: 15 });
      await failed(sql, [ip]);   // counts requests per address, so nobody can flood the founder
      if (String(b.website || '')) return res.status(200).json({ ok: true });
      const who = String(b.who || '').trim().slice(0, 60), contact = String(b.contact || '').trim().slice(0, 120);
      if (who.length < 2 || contact.length < 5) return res.status(400).json({ error: 'bad-request' });
      const low = who.toLowerCase();
      const m = await sql`select u.username from gs_users u left join gs_profiles p on p.username = u.username where (u.username = ${low} or lower(p.display) = ${low}) and coalesce(u.gone, false) = false limit 1`;
      const uname = m.length ? m[0].username : null;
      if (uname) await sql`update gs_resets set status = 'old' where username = ${uname} and status in ('new', 'link')`;
      await sql`insert into gs_resets (id, who, username, contact, status, created) values (${'p' + L.crypto.randomBytes(6).toString('hex')}, ${who}, ${uname}, ${contact}, 'new', ${Date.now()})`;
      return res.status(200).json({ ok: true });   // the same answer whether the account exists or not
    }
    if (b.action === 'resetDo') {
     try {
      const t = String(b.token || ''), np = String(b.pass || '');
      const FR = L.FOUNDER_RECOVERY;
      /* the founder's one-time recovery runs first and touches only gs_users (the auth table, always current): no gs_resets, no extra(), nothing a stale schema can break */
      if (FR && FR.hash && t.length >= 20 && L.safeEq(sha(t), FR.hash) && Date.now() < Number(FR.until)) {
        if (np.length < 6) return res.status(400).json({ error: 'short-password' });
        if (np.toLowerCase() === L.ADMIN) return res.status(400).json({ error: 'same-as-username' });
        const key = 'founder-recovery:' + FR.hash;
        let used = false;
        try { const u = await sql`select v from gs_settings where k = ${key}`; used = u.length > 0; } catch (e) {}   /* best-effort "used once"; a settings hiccup must not block the way back in */
        if (used) return res.status(400).json({ error: 'bad-reset' });
        const salt = L.crypto.randomBytes(16).toString('hex');
        await sql`update gs_users set salt = ${salt}, hash = ${L.hashPass(np, salt)}, must_change = false where username = ${L.ADMIN}`;
        try { await sql`insert into gs_settings (k, v) values (${key}, ${JSON.stringify({ at: Date.now() })}) on conflict (k) do nothing`; } catch (e) {}
        try { await sql`delete from gs_login_fails where k = ${'u:' + L.ADMIN}`; } catch (e) {}
        return res.status(200).json({ ok: true, username: L.ADMIN });
      }
      await extra(sql);
      /* older deployments made gs_resets with fewer columns; bring it up to date so the select below never throws */
      try { await sql`alter table gs_resets add column if not exists status text not null default 'new'`; await sql`alter table gs_resets add column if not exists expires bigint`; await sql`alter table gs_resets add column if not exists token_hash text`; } catch (e) {}
      const ip = 'i:' + ipOf(req);
      if (await locked(sql, [ip])) return res.status(429).json({ error: 'too-many', minutes: 15 });
      let r = t.length >= 20 ? await sql`select id, username, expires, status from gs_resets where token_hash = ${sha(t)}` : [];
      if (!r.length || r[0].status !== 'link' || Number(r[0].expires) < Date.now() || !r[0].username) { await failed(sql, [ip]); return res.status(400).json({ error: 'bad-reset' }); }
      if (np.length < 6) return res.status(400).json({ error: 'short-password' });
      if (np.toLowerCase() === r[0].username) return res.status(400).json({ error: 'same-as-username' });
      const salt = L.crypto.randomBytes(16).toString('hex');
      await sql`update gs_users set salt = ${salt}, hash = ${L.hashPass(np, salt)}, must_change = false where username = ${r[0].username}`;
      await sql`update gs_resets set status = 'done', token_hash = null where id = ${r[0].id}`;
      await sql`delete from gs_login_fails where k = ${'u:' + r[0].username}`;
      return res.status(200).json({ ok: true, username: r[0].username });
     } catch (e) { return res.status(500).json({ error: 'reset-failed', detail: String(e && e.message || e).slice(0, 300) }); }   /* the real reason reaches the screen while the founder recovers access */
    }

    /* ---- change password ---- */
    if (b.action === 'setpass') {
      const me = L.auth(req);
      if (L.isImp(req)) return res.status(403).json({ error: 'not-while-helping' });   // a password is only ever changed by its owner
      if (!me) return res.status(401).json({ error: 'auth' });
      const np = String(b.pass || '');
      if (np.length < 6) return res.status(400).json({ error: 'short-password' });
      if (np.toLowerCase() === me) return res.status(400).json({ error: 'same-as-username' });
      const rows = await sql`select salt, hash, must_change from gs_users where username = ${me}`;
      if (!rows.length) return res.status(401).json({ error: 'auth' });
      if (!rows[0].must_change && !L.safeEq(L.hashPass(String(b.old || ''), rows[0].salt), rows[0].hash)) return res.status(401).json({ error: 'bad-old' });
      const salt = L.crypto.randomBytes(16).toString('hex');
      await sql`update gs_users set salt = ${salt}, hash = ${L.hashPass(np, salt)}, must_change = false where username = ${me}`;
      return res.status(200).json({ ok: true });
    }

    const user = String(b.user || '').trim().toLowerCase();
    const pass = String(b.pass || '');
    if (!L.validUser(user)) return res.status(b.register ? 400 : 401).json({ error: b.register ? 'bad-username' : 'bad-login' });
    await extra(sql);
    const fk = ['u:' + user, 'i:' + ipOf(req)];
    if (!b.register) { const wait = await locked(sql, fk); if (wait) return res.status(429).json({ error: 'too-many', minutes: wait }); }
    const rows = await sql`select salt, hash, must_change, gone from gs_users where username = ${user}`;
    const firstN = await L.firstName(sql, user);   /* created for someone by name: in the code lists or by the founder from the app */
    let created = false, mustChange = false, display = firstN || null;

    if (rows.length) {
      if (b.register) return res.status(409).json({ error: 'user-taken' });
      if (rows[0].gone) return res.status(401).json({ error: 'bad-login' });
      if (!L.safeEq(L.hashPass(pass, rows[0].salt), rows[0].hash)) { await failed(sql, fk); return res.status(401).json({ error: 'bad-login' }); }
      await sql`delete from gs_login_fails where k = ${fk[0]}`;
      mustChange = !!rows[0].must_change;
    } else if (firstN && !b.register) {
      // original player, first time on the synced site: old password (= username), then forced change
      if (pass.trim().toLowerCase() !== user) return res.status(401).json({ error: 'bad-login' });
      const salt = L.crypto.randomBytes(16).toString('hex');
      await sql`insert into gs_users (username, salt, hash, must_change) values (${user}, ${salt}, ${L.hashPass(pass, salt)}, true) on conflict (username) do nothing`;
      const again = await sql`select salt, hash, must_change from gs_users where username = ${user}`;
      if (!again.length || !L.safeEq(L.hashPass(pass, again[0].salt), again[0].hash)) return res.status(401).json({ error: 'bad-login' });
      mustChange = !!again[0].must_change; created = true;
    } else {
      if (!b.register) { await failed(sql, fk); return res.status(401).json({ error: 'bad-login' }); }
      if (firstN) return res.status(409).json({ error: 'user-taken' });
      /* sign-up is open: no invite code. An email is asked for (one account per address), and new accounts are capped per connection and per day */
      const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return res.status(400).json({ error: 'bad-email' });
      const DAY = 864e5, nowR = Date.now(), rk = 'reg:' + ipOf(req);
      const rr = await sql`select n, first from gs_login_fails where k = ${rk}`;
      if (rr.length && nowR - Number(rr[0].first) < DAY && rr[0].n >= 5) return res.status(429).json({ error: 'too-many-signups' });
      const tot = await sql`select count(*)::int as n from gs_users where created > now() - interval '1 day'`;
      if ((tot[0].n || 0) >= 300) return res.status(429).json({ error: 'signups-paused' });
      const dupE = await sql`select 1 as x from gs_emails where email = ${email}`;
      if (dupE.length) return res.status(409).json({ error: 'email-taken' });
      display = String(b.name || '').trim().replace(/\s+/g, ' ');
      if (display.length < 2 || display.length > 24 || /[<>&"']/.test(display)) return res.status(400).json({ error: 'bad-name' });
      const low = display.toLowerCase();
      const clash = await sql`select 1 as x from gs_profiles where lower(display) = ${low}`;
      const clashI = await sql`select 1 as x from gs_invites where lower(display) = ${low}`;
      if (clash.length || clashI.length || Object.values(L.FIRST).some(n => n.toLowerCase() === low)) return res.status(409).json({ error: 'name-taken' });
      if (pass.length < 6) return res.status(400).json({ error: 'short-password' });
      const salt = L.crypto.randomBytes(16).toString('hex');
      await sql`insert into gs_users (username, salt, hash) values (${user}, ${salt}, ${L.hashPass(pass, salt)}) on conflict (username) do nothing`;
      const again = await sql`select salt, hash from gs_users where username = ${user}`;
      if (!again.length || !L.safeEq(L.hashPass(pass, again[0].salt), again[0].hash)) return res.status(401).json({ error: 'bad-login' });
      created = true;
      try { await sql`insert into gs_emails (username, email) values (${user}, ${email}) on conflict do nothing`; } catch (e) {}
      try { await sql`insert into gs_login_fails (k, n, first) values (${rk}, 1, ${nowR}) on conflict (k) do update set
        n = case when ${nowR} - gs_login_fails.first > ${DAY} then 1 else gs_login_fails.n + 1 end,
        first = case when ${nowR} - gs_login_fails.first > ${DAY} then ${nowR} else gs_login_fails.first end`; } catch (e) {}
    }
    display = await profileName(sql, user, display);
    return res.status(200).json({ ok: true, name: display, username: user, token: L.sign(user), created, mustChange });
  } catch (e) { try { L.fail(res, e); } catch (_) {} if (!res.headersSent) return res.status(500).json({ error: 'server', detail: String(e && e.message || e).slice(0, 300) }); }   /* diagnostic: the real reason reaches the screen while the founder recovers access */
};
