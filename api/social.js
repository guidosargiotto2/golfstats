// POST /api/social   Authorization: Bearer <token>   body { action, ... }
// Friends (follow freely if the other player is findable), professor/student link, invite code.
// Friends see a per-round summary only; an accepted professor sees the student's full rounds.
const L = require('./_lib');
const CI = require('./_courseimp');
const COACH = require('../coach-core.js');

const SUM = ['id', 'date', 'course', 'score', 'par', 'stp', 'sgtot', 'ott', 'app', 'atg', 'putt', 'mtot', 'p3', 'db', 'bp5', 'f150', 'fx', 'fw', 'gir', 'putts', 'pen', 'holesPlayed'];
const summary = d => { const o = {}; for (const k of SUM) if (d && d[k] != null) o[k] = d[k]; return o; };
const byDateDesc = (a, b) => String(b.date || '').localeCompare(String(a.date || ''));

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  try {
    const me = L.auth(req);
    if (!me) return res.status(401).json({ error: 'auth' });
    const t0 = Date.now();
    await L.init();
    const t1 = Date.now();
    const sql = L.db();
    if (!(await L.alive(sql, me))) return res.status(401).json({ error: 'auth' });
    try { res.setHeader('Server-Timing', 'init;dur=' + (t1 - t0) + ', q1;dur=' + (Date.now() - t1) + ', db;desc="' + L.dbRegion() + '", fn;desc="' + (process.env.VERCEL_REGION || '') + '"'); } catch (e) {}   /* one query's cost and where things run: read in the browser to find slow hops */
    const b = L.body(req);
    const action = String(b.action || '');
    const target = String(b.user || '').trim().toLowerCase();
    const ok = extra => res.status(200).json(Object.assign({ ok: true }, extra || {}));
    const bad = (code, err) => res.status(code).json({ error: err });

    await sql`insert into gs_profiles (username, display) values (${me}, ${L.LEGACY[me] || me}) on conflict (username) do nothing`;
    const myRow = (await sql`select plan, coach from gs_profiles where username = ${me}`)[0] || {};
    const myPlan = await L.effectivePlan(sql, me, myRow.plan), isCoach = !!myRow.coach;
    const needLite = () => L.rank(myPlan) < 1 && !isCoach;   // friends and Statistics are Lite and up; a coach account has the social side free

    if (action === 'me') {
      const p = (await sql`select username, display, findable, professor, prof_status, plan, avatar from gs_profiles where username = ${me}`)[0];
      const following = await sql`select p.username, p.display, p.avatar from gs_follows f join gs_profiles p on p.username = f.followee where f.follower = ${me}`;
      const followers = await sql`select p.username, p.display, p.avatar from gs_follows f join gs_profiles p on p.username = f.follower where f.followee = ${me}`;
      const students = await sql`select username, display, prof_status from gs_profiles where professor = ${me}`;
      let profName = null;
      if (p.professor) { const r = await sql`select display from gs_profiles where username = ${p.professor}`; profName = r.length ? r[0].display : p.professor; }
      const ids = await sql`select provider, email from gs_identities where username = ${me}`;
      const out = { identities: ids, providers: L.providersOn(), username: me, name: p.display, findable: p.findable, professor: p.professor, professorName: profName, profStatus: p.prof_status, following, followers, students, admin: me === L.ADMIN, plan: myPlan };
      // every account starts with a free month: upgrades open 30 days after the account was created
      const cu = await sql`select created from gs_users where username = ${me}`;
      const created = cu.length && cu[0].created ? new Date(cu[0].created) : new Date();
      out.created = created.toISOString();
      out.avatar = p.avatar || '';
      const tm = await sql`select m.code, t.owner, t.paid, t.seats, t.plan from gs_team_members m join gs_teams t on t.code = m.code where m.username = ${me}`;
      if (tm.length) {
        const mem = await sql`select m.username, p.display from gs_team_members m join gs_profiles p on p.username = m.username where m.code = ${tm[0].code} order by m.joined`;
        out.team = { code: tm[0].code, owner: tm[0].owner, paid: tm[0].paid, plan: tm[0].plan || 'lite', seats: tm[0].seats, members: mem, isOwner: tm[0].owner === me };
      }
      {   /* free Pro until the 8th shot-by-shot round (30 to 60 days) */
        const ts = await L.trialState(sql, me, p.plan);
        out.trial = ts.on; out.coach = isCoach; out.coachOff = await L.coachDiscount(sql, me); out.trialRounds = ts.rounds; out.trialNeed = ts.need; out.early = !!ts.early;
        out.upgradeFrom = new Date(ts.end || (created.getTime() + L.TRIAL_DAYS * 864e5)).toISOString();
      }
      const rc = await sql`select count(*)::int as n from gs_rounds where username = ${me} and deleted = false`;
      out.roundsLogged = rc[0].n || 0;
      const rv = await sql`select status, recommendation, requested, done from gs_reviews where username = ${me}`;
      if (rv.length) out.review = rv[0];
      if (me === L.ADMIN) { const inv = await sql`select v from gs_settings where k = 'invite'`; out.invite = inv.length ? inv[0].v : ''; }
      return ok(out);
    }

    if (action === 'setAvatar') {   // profile photo: a small square image the app shrinks before sending; '' removes it
      const a = String(b.avatar || '');
      if (a && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a)) return bad(400, 'bad-image');
      if (a.length > 80000) return bad(413, 'too-big');
      await sql`update gs_profiles set avatar = ${a || null} where username = ${me}`;
      return ok();
    }

    if (action === 'setFindable') {
      await sql`update gs_profiles set findable = ${!!b.findable} where username = ${me}`;
      return ok();
    }

    if (action === 'search') {
      const q = String(b.q || '').trim().toLowerCase().replace(/[%_\\]/g, '');
      if (q.length < 2) return ok({ results: [] });
      const like = '%' + q + '%';
      const rows = await sql`select username, display, avatar from gs_profiles where findable = true and username <> ${me} and (lower(username) like ${like} or lower(display) like ${like}) order by display limit 12`;
      return ok({ results: rows });
    }

    if (action === 'follow') {
      if (needLite()) return bad(402, 'plan');
      if (!L.validUser(target) || target === me) return bad(400, 'bad-user');
      const t = await sql`select findable from gs_profiles where username = ${target}`;
      if (!t.length || !t[0].findable) return bad(404, 'not-findable');
      await sql`insert into gs_follows (follower, followee) values (${me}, ${target}) on conflict (follower, followee) do nothing`;
      return ok();
    }
    if (action === 'unfollow') {
      await sql`delete from gs_follows where follower = ${me} and followee = ${target}`;
      return ok();
    }
    if (action === 'removeFollower') {
      await sql`delete from gs_follows where follower = ${target} and followee = ${me}`;
      return ok();
    }

    if (action === 'feed') {
      if (needLite()) return ok({ friends: [] });
      // per-round summaries of everyone I follow (logged rounds that reached the server)
      const rows = await sql`select r.username, p.display, p.avatar, r.data from gs_rounds r join gs_follows f on f.followee = r.username and f.follower = ${me} join gs_profiles p on p.username = r.username where r.deleted = false`;
      const by = {};
      for (const r of rows) { (by[r.username] = by[r.username] || { username: r.username, name: r.display, avatar: r.avatar || '', rounds: [] }).rounds.push(summary(r.data)); }
      /* their imported history too (club history, earlier spreadsheets): the same summary, never the shots */
      const hist = await sql`select h.username, p.display, p.avatar, h.rounds from gs_history h join gs_follows f on f.followee = h.username and f.follower = ${me} join gs_profiles p on p.username = h.username`;
      for (const h of hist) { const L0 = typeof h.rounds === 'string' ? JSON.parse(h.rounds) : (h.rounds || []); const o = (by[h.username] = by[h.username] || { username: h.username, name: h.display, avatar: h.avatar || '', rounds: [] });
        const have = new Set(o.rounds.map(x => x.date + '|' + x.score)); L0.forEach(x => { if (x && x.date && !have.has(x.date + '|' + x.score)) o.rounds.push(summary(x)); }); }
      const friends = Object.values(by);
      friends.forEach(f => { f.rounds.sort(byDateDesc); f.rounds = f.rounds.slice(0, 60); });
      return ok({ friends });
    }

    if (action === 'setCoach') {   // 'I teach golf': a free coach account that sees the students who link to it
      await sql`update gs_profiles set coach = ${!!b.on} where username = ${me}`; return ok({ coach: !!b.on });
    }
    if (action === 'setProfessor') {   /* linking a coach is free on every plan: coaches bring their students */
      if (!target) { await sql`update gs_profiles set professor = null, prof_status = null where username = ${me}`; return ok(); }
      if (!L.validUser(target) || target === me) return bad(400, 'bad-user');
      const t = await sql`select 1 as x from gs_profiles where username = ${target}`;
      if (!t.length) return bad(404, 'no-user');
      await sql`update gs_profiles set professor = ${target}, prof_status = 'pending' where username = ${me}`;
      return ok();
    }
    if (action === 'profRespond') {
      // I am the professor answering a student's request (or dropping a student)
      const s = await sql`select prof_status from gs_profiles where username = ${target} and professor = ${me}`;
      if (!s.length) return bad(404, 'no-request');
      if (b.accept) await sql`update gs_profiles set prof_status = 'accepted' where username = ${target} and professor = ${me}`;
      else await sql`update gs_profiles set professor = null, prof_status = null where username = ${target} and professor = ${me}`;
      return ok();
    }
    if (action === 'student') {
      // full rounds of one accepted student
      // full rounds of one accepted student — or of anyone, for the admin (Guido prepares Pro calls)
      const s = me === L.ADMIN
        ? await sql`select display, about, prefs from gs_profiles where username = ${target}`
        : await sql`select display, about, prefs from gs_profiles where username = ${target} and professor = ${me} and prof_status = 'accepted'`;
      if (!s.length) return bad(403, 'not-your-student');
      const rows = await sql`select data from gs_rounds where username = ${target} and deleted = false`;
      const hs = await sql`select rounds from gs_history where username = ${target}`;
      const read = (x, d) => { if (typeof x === 'string') try { x = JSON.parse(x); } catch (e) { return d; } return x && typeof x === 'object' && Array.isArray(x) === Array.isArray(d) ? x : d; };   /* one badly stored value must not hide the student */
      const hist = read(hs.length ? hs[0].rounds : [], []), logged = rows.map(r => r.data).filter(x => x && typeof x === 'object'), have = new Set(logged.map(x => x.date + '|' + x.score));
      const pf = read(s[0].prefs, {}), prefs = {};
      for (const k of ['atgYd', 'goalHI', 'hiManual', 'hiMode']) if (pf[k] != null && pf[k] !== '') prefs[k] = pf[k];   /* the settings their Statistics read, and nothing else of their profile */
      return ok({ username: target, name: s[0].display, about: s[0].about || null, prefs, project: (pf.project && typeof pf.project === 'object') ? pf.project : null, rounds: logged.concat(hist.filter(x => x && x.date && !have.has(x.date + '|' + x.score))).sort(byDateDesc).slice(0, 400) });
    }

    /* the Coach menu: every accepted student with what the list needs. Only the numbers of the last 40 rounds leave the database, never the shots, notes or lessons */
    if (action === 'coachHome') {
      const KEYS = ['date', 'score', 'holesPlayed', 'stp', 'sgtot', 'ott', 'app', 'atg', 'putt', 'putts', 'mtot', 't5part', 'p3', 'dbl'];
      const st = await sql`select username, display, avatar, about, prefs->>'atgYd' as atg, prefs->'project' as project from gs_profiles where professor = ${me} and prof_status = 'accepted' order by display`;   /* the project: the golfer's own improvement project, for the coach to follow */
      if (!st.length && !isCoach && me !== L.ADMIN) return bad(403, 'not-a-coach');   /* whoever accepted a student sees them, with or without the coach box ticked */
      const logged = await sql`select p.username, r.d from gs_profiles p cross join lateral (
          select (select jsonb_object_agg(e.key, e.value) from jsonb_each(case when jsonb_typeof(g.data) = 'object' then g.data else '{}'::jsonb end) e where e.key = any(${KEYS})) as d from gs_rounds g
          where g.username = p.username and g.deleted = false and g.data->>'date' > '' and coalesce(g.data->>'holesPlayed', '18') !~ '^(1[0-7]|[0-9])$' order by g.data->>'date' desc limit 40) r where p.professor = ${me} and p.prof_status = 'accepted'`;
      const old = await sql`select p.username, r.d from gs_profiles p join gs_history h on h.username = p.username cross join lateral (
          select (select jsonb_object_agg(e.key, e.value) from jsonb_each(case when jsonb_typeof(x) = 'object' then x else '{}'::jsonb end) e where e.key = any(${KEYS})) as d from jsonb_array_elements(case when jsonb_typeof(h.rounds) = 'array' then h.rounds else '[]'::jsonb end) x
          where x->>'date' > '' and coalesce(x->>'holesPlayed', '18') !~ '^(1[0-7]|[0-9])$' order by x->>'date' desc limit 40) r where p.professor = ${me} and p.prof_status = 'accepted'`;
      const lasts = await sql`select g.username, max(g.data->>'date') as d from gs_rounds g join gs_profiles p on p.username = g.username where p.professor = ${me} and p.prof_status = 'accepted' and g.deleted = false group by g.username`;   /* the decisions read full rounds only; a 9-hole round still counts as having played */
      /* the shots of the last 20 rounds, packed in the database to a few letters each (lie, distance, penalties, process) so little leaves it. They are added up by kind here and go no further */
      const shots = await sql`select p.username, r.date, r.score, r.sh, r.hl from gs_profiles p cross join lateral (
          select g.data->>'date' as date, g.data->>'score' as score, case when x.sh is null then g.data->'hl' end as hl, x.sh from gs_rounds g cross join lateral (
            select string_agg(coalesce(h.v->>'par', '4') || ':' || s.t, '|' order by h.n) as sh from jsonb_array_elements(case when jsonb_typeof(g.data->'holes') = 'array' then g.data->'holes' else '[]'::jsonb end) with ordinality h(v, n) cross join lateral (
              select string_agg(coalesce(left(k.v->>'lie', 2), '') || ',' || coalesce(k.v->>'dist', '') || ',' || coalesce(k.v->>'pen', '0') || ',' || (case k.v->>'comp' when 'true' then 'y' when 'false' then 'n' else '' end), ';' order by k.n) as t
              from jsonb_array_elements(case when jsonb_typeof(h.v->'shots') = 'array' then h.v->'shots' else '[]'::jsonb end) with ordinality k(v, n) where coalesce(k.v->>'conf', '') <> 'false') s where s.t is not null and coalesce(h.v->>'done', '') <> 'false') x
          where g.username = p.username and g.deleted = false and g.data->>'date' > '' and coalesce(g.data->>'holesPlayed', '18') !~ '^(1[0-7]|[0-9])$' and (x.sh is not null or jsonb_typeof(g.data->'hl') = 'array') order by g.data->>'date' desc limit 20) r where p.professor = ${me} and p.prof_status = 'accepted'`;
      const oldShots = await sql`select p.username, r.date, r.score, r.hl from gs_profiles p join gs_history h on h.username = p.username cross join lateral (
          select x->>'date' as date, x->>'score' as score, x->'hl' as hl from jsonb_array_elements(case when jsonb_typeof(h.rounds) = 'array' then h.rounds else '[]'::jsonb end) x
          where x->>'date' > '' and coalesce(x->>'holesPlayed', '18') !~ '^(1[0-7]|[0-9])$' and jsonb_typeof(x->'hl') = 'array' order by x->>'date' desc limit 20) r where p.professor = ${me} and p.prof_status = 'accepted'`;
      const tasks = await sql`select t.username, t.kind, t.title, t.target, t.log, t.status, t.created from gs_tasks t join gs_profiles p on p.username = t.username where p.professor = ${me} and p.prof_status = 'accepted' and t.coach = ${me} and (t.status = 'open' or (t.status = 'done' and t.created > now() - interval '370 days'))`;   /* finished homework still counts while its change settles; the rules apply the exact year */
      const J = (x, d) => { if (typeof x !== 'string') return x || d; try { return JSON.parse(x) || d; } catch (e) { return d; } };
      return ok({ students: st.map(s => {
        const of = list => list.filter(r => r.username === s.username).map(r => J(r.d, null)).filter(r => r && r.date), mine = of(logged), have = new Set(mine.map(r => r.date + '|' + r.score)), ab = J(s.about, {});
        const sh = shots.filter(r => r.username === s.username).map(r => Object.assign({}, r, { hl: J(r.hl, null) })), hs = new Set(sh.map(r => r.date + '|' + r.score));
        const priced = sh.concat(oldShots.filter(r => r.username === s.username && !hs.has(r.date + '|' + r.score)).map(r => Object.assign({}, r, { hl: J(r.hl, null) }))).sort(byDateDesc).slice(0, 20);
        const rs = mine.concat(of(old).filter(r => !have.has(r.date + '|' + r.score))).sort(byDateDesc).slice(0, 40), ld = (lasts.find(r => r.username === s.username) || {}).d || '';
        return { username: s.username, name: s.display, avatar: s.avatar || '', last: [ld, (rs[0] || {}).date || ''].sort().pop() || null, about: { goal: ab.goal || null, hi: ab.hi == null ? null : ab.hi },
          rounds: rs, project: J(s.project, null) || null,
          tally: COACH.tally(priced, Number(s.atg)), tasks: tasks.filter(t => t.username === s.username).map(t => ({ kind: t.kind, title: t.title, target: J(t.target, {}), log: J(t.log, []), status: t.status, created: t.created })) };
      }) });
    }

    /* ---- teams (4×3 offer): the owner buys, shares a code, up to 4 players join ---- */
    /* ---- free review call after the first month ---- */
    if (action === 'reviewRequest') {
      const cu = await sql`select created from gs_users where username = ${me}`;
      const created = cu.length && cu[0].created ? new Date(cu[0].created) : new Date();
      void created;   /* the meeting opens at the 6th shot-by-shot round, so it lands around the 8th, when the free Pro ends */
      if ((await L.shotRounds(sql, me)) < 6 && !L.LEGACY[me]) return bad(409, 'few-rounds');
      const contact = String(b.contact || '').trim().slice(0, 120), note = String(b.note || '').trim().slice(0, 500);
      if (contact.length < 5) return bad(400, 'contact');
      await sql`insert into gs_reviews (username, contact, note) values (${me}, ${contact}, ${note}) on conflict (username) do update set contact = excluded.contact, note = excluded.note, status = 'requested', requested = now()`;
      return ok();
    }
    /* ---- profile settings follow the player to every device ---- */
    if (action === 'prefsGet') {
      const r = await sql`select prefs, prefs_upd from gs_profiles where username = ${me}`;
      const pr = r.length ? (typeof r[0].prefs === 'string' ? JSON.parse(r[0].prefs) : r[0].prefs) : null;
      return ok({ prefs: pr || null, upd: r.length ? Number(r[0].prefs_upd) : 0 });
    }
    if (action === 'prefsSet') {
      const pr = b.prefs && typeof b.prefs === 'object' ? b.prefs : null;
      if (!pr) return bad(400, 'bad-prefs');
      const js = JSON.stringify(pr);
      if (js.length > 30000) return bad(413, 'too-big');
      const upd = Number(b.upd) || Date.now();
      /* setting by setting: each one carries when it was last changed (_t). An incoming setting replaces the stored one only if it is newer, so a device with an old copy cannot bring old settings back */
      const r0 = await sql`select prefs from gs_profiles where username = ${me}`;
      const cur = r0.length && r0[0].prefs ? (typeof r0[0].prefs === 'string' ? JSON.parse(r0[0].prefs) : r0[0].prefs) : null;
      let out = pr;
      if (cur && typeof cur === 'object') {
        const ct = cur._t || {}, it = pr._t || {}, ot = Object.assign({}, ct); out = Object.assign({}, cur);
        for (const k of Object.keys(pr)) { if (k.charAt(0) === '_') continue; const a = Number(it[k]) || 0, c = Number(ct[k]) || 0; if (!(k in cur) || a > c) { out[k] = pr[k]; if (a) ot[k] = a; } }
        out._t = ot; out._upd = Math.max(Number(cur._upd) || 0, upd); delete out._first; delete out._diff;
      }
      const js2 = JSON.stringify(out); if (js2.length > 40000) return bad(413, 'too-big');
      await sql`update gs_profiles set prefs = ${js2}, prefs_upd = ${upd} where username = ${me}`;
      return ok({ upd, prefs: out });
    }
    if (action === 'setAbout') {   // first-login answers: why they play, experience, practice habits, course, index, distances
      const a = b.about && typeof b.about === 'object' ? b.about : null;
      if (!a) return bad(400, 'bad-about');
      const s = JSON.stringify(a);
      if (s.length > 4000) return bad(413, 'too-big');
      await sql`update gs_profiles set about = ${s} where username = ${me}`;
      return ok();
    }
    if (action === 'hiSet') {   // the current handicap index, for the coach's view of a handicap goal; touches nothing else in 'about'
      const hi = typeof b.hi === 'number' && b.hi >= -15 && b.hi <= 54 ? Math.round(b.hi * 10) / 10 : null;
      if (hi == null) return bad(400, 'bad-hi');
      await sql`update gs_profiles set about = jsonb_set(case when jsonb_typeof(about) = 'object' then about else '{}'::jsonb end, '{hi}', to_jsonb(${hi}::numeric)) where username = ${me}`;
      return ok();
    }
    if (action === 'reviewList') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const rows = await sql`select r.username, p.display, p.about, r.contact, r.note, r.status, r.recommendation, r.requested from gs_reviews r join gs_profiles p on p.username = r.username order by r.requested desc`;
      return ok({ reviews: rows });
    }
    if (action === 'reviewDone') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const rec = ['free', 'lite', 'plus', 'pro'].includes(b.recommendation) ? b.recommendation : null;
      await sql`update gs_reviews set status = 'done', recommendation = ${rec}, done = now() where username = ${target}`;
      if (rec) await sql`update gs_profiles set plan = ${rec} where username = ${target}`;
      return ok();
    }
    if (action === 'teamCreate') {
      const inT = await sql`select 1 as x from gs_team_members where username = ${me}`;
      if (inT.length) return bad(409, 'in-team');
      let code = '';
      for (let i = 0; i < 20 && !code; i++) {
        const c = 'GOLF-' + L.crypto.randomBytes(3).toString('hex').toUpperCase();
        const ex = await sql`select 1 as x from gs_teams where code = ${c}`;
        if (!ex.length) code = c;
      }
      await sql`insert into gs_teams (code, owner) values (${code}, ${me})`;
      await sql`insert into gs_team_members (username, code) values (${me}, ${code})`;
      return ok({ code });
    }
    if (action === 'teamJoin') {
      const code = String(b.code || '').trim().toUpperCase();
      const t = await sql`select code, seats from gs_teams where code = ${code}`;
      if (!t.length) return bad(404, 'no-team');
      const inT = await sql`select code from gs_team_members where username = ${me}`;
      if (inT.length) return bad(409, inT[0].code === code ? 'already' : 'in-team');
      const n = await sql`select count(*)::int as n from gs_team_members where code = ${code}`;
      if ((n[0].n || 0) >= t[0].seats) return bad(409, 'full');
      await sql`insert into gs_team_members (username, code) values (${me}, ${code})`;
      return ok({ code });
    }
    if (action === 'teamLeave') {
      const tm = await sql`select m.code, t.owner from gs_team_members m join gs_teams t on t.code = m.code where m.username = ${me}`;
      if (!tm.length) return ok();
      if (tm[0].owner === me) { await sql`delete from gs_team_members where code = ${tm[0].code}`; await sql`delete from gs_teams where code = ${tm[0].code}`; }
      else await sql`delete from gs_team_members where username = ${me}`;
      return ok();
    }
    if (action === 'teamSetPaid') {   // until payments are connected, the admin confirms a team was paid
      if (me !== L.ADMIN) return bad(403, 'admin');
      await sql`update gs_teams set paid = ${!!b.paid} where code = ${String(b.code || '').toUpperCase()}`;
      if (b.plan === 'lite' || b.plan === 'plus' || b.plan === 'pro') await sql`update gs_teams set plan = ${b.plan} where code = ${String(b.code || '').toUpperCase()}`;
      return ok();
    }
    if (action === 'shareRound') {   // the golfer makes a public link for one round: only what is on the card, nothing else from the account
      const d = b.round || {};
      const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 100) / 100 : null; };
      const str = (v, n) => (v == null ? '' : String(v).slice(0, n));
      const holes = (Array.isArray(d.holes) ? d.holes : []).slice(0, 18).map(h => [num(h && h[0], 3, 6), num(h && h[1], 1, 15)]);
      const data = { name: str(d.name, 40), g: d.g === 'f' ? 'f' : d.g === 'm' ? 'm' : '', lang: d.lang === 'es' ? 'es' : 'en', course: str(d.course, 80), date: str(d.date, 10), tee: str(d.tee, 30), holes };
      const NUMK = { score: [18, 200], par: [27, 80], stp: [-40, 120], stpNet: [-60, 120], ph: [-10, 60], cr: [25, 90], slope: [55, 160], sgtot: [-80, 40], sg: [-80, 40], ott: [-40, 40], app: [-40, 40], atg: [-40, 40], putt: [-40, 40],
        putts: [9, 80], gir: [0, 18], fw: [0, 18], fwAtt: [0, 18], mtot: [0, 60], t5: [0, 60], bir: [0, 18], pars: [0, 18], bog: [0, 18], dbl: [0, 18], db: [0, 18], bp5: [0, 18], p3: [0, 18], f150: [0, 30], fx: [0, 30], pen: [0, 30], holesPlayed: [1, 18], dist: [0, 450], scrmb: [0, 100], pptgir: [0, 5] };
      Object.keys(NUMK).forEach(k => { const v = num(d[k], NUMK[k][0], NUMK[k][1]); if (v != null) data[k] = v; });
      if (d.t5part) data.t5part = true;
      if (/^(tour|scratch0|s80|s85|s90|s95|s100)$/.test(String(d.bench || ''))) data.bench = String(d.bench);   /* the golfer's own benchmark level, so the public page compares like the golfer sees it */
      if (Array.isArray(d.hl)) data.hl = d.hl.slice(0, 18).map(h => [num(h && h[0], 3, 6) || 4, num(h && h[1], 0, 15) || 0, /^[tfrsxp0-9*]{0,240}$/.test(String(h && h[2] || '')) ? String(h[2] || '') : '', /^[A-Za-z0-9.~;]{0,500}$/.test(String(h && h[3] || '')) ? String(h[3] || '') : '']);   /* 4th: club~miss~distance~read~compliance per shot */
      if (Array.isArray(d.hs)) data.hs = d.hs.slice(0, 18).map(v => num(v, 1, 15));
      if (Array.isArray(d.hp)) data.hp = d.hp.slice(0, 18).map(v => num(v, 3, 6));
      if (d._rv && Array.isArray(d._rv.rows)) {   /* the round against the golfer's normal: numbers and two short texts only */
        const V = ['b3', 'b2', 'b1', 'avg', 'w1', 'w2', 'w3', 'sigB', 'sigW', ''];
        data._rv = { enough: !!d._rv.enough, n: num(d._rv.n, 0, 500), head: str(d._rv.head, 300).replace(/<(?!\/?b>)[^>]*>/g, ''), lead: str(d._rv.lead, 900).replace(/<(?!\/?b>)[^>]*>/g, ''),
          rows: d._rv.rows.slice(0, 20).map(x => { const o = { k: str(x && x.k, 10), v: V.includes(x && x.v) ? x.v : '', floor: !!(x && x.floor) }; ['today', 'typ', 'avg', 'sd', 'lo', 'hi', 'n', 'z'].forEach(q => { const v = num(x && x[q], -1000, 1000); if (v != null) o[q] = v; }); return o; }) };
      }
      { const les = str(d.lesson, 600).trim(); if (les) data.lesson = les; }   /* the golfer's own line about the round */
      if (Array.isArray(d.tx)) data.tx = d.tx.slice(0, 12).map(x => [str(x && x[0], 40), x && x[1] ? 1 : 0]).filter(x => x[0]);   /* round inputs: label and yes/no */
      if (d._hist && Array.isArray(d._hist.rows)) {   /* the round in the golfer's history: numbers only */
        const H = d._hist, ST = ['og', 'ob', 'cg', 'cb', 's'];
        const rows = H.rows.slice(0, 7).map(x => { const o = { k: num(x && x.k, 0, 6) }; if (o.k == null) return null;
          ['m', 'l', 'u', 'pm'].forEach(q2 => { const v = num(x && x[q2], -1000, 1000); if (v != null) o[q2] = v; });
          const nd = num(x && x.need, 1, 50); if (nd != null) { o.need = nd; return o; }
          o.v = (Array.isArray(x.v) ? x.v : []).slice(0, 24).map(v => num(v, -1000, 1000)).filter(v => v != null);
          o.segs = (Array.isArray(x.segs) ? x.segs : []).slice(0, 12).map(g => (Array.isArray(g) ? g : []).slice(0, 5).map(v => num(v, -1000, 1000))).filter(g => g.length === 5 && g.every(v => v != null));
          o.hi = num(x.hi, -1, 23); if (o.hi == null) o.hi = -1;
          o.st = ST.includes(x.st) ? x.st : 's'; o.len = num(x.len, 0, 1000) || 0;
          if (/^\d{4}-\d{2}-\d{2}$/.test(String(x.since || ''))) o.since = String(x.since);
          return o.v.length ? o : null; }).filter(Boolean);
        if (rows.length) data._hist = { rows, early: !!H.early, shiftN: num(H.shiftN, 0, 7) || 0, stripN: num(H.stripN, 0, 20) || 0, rank: (Array.isArray(H.rank) && num(H.rank[0], 1, 20) != null && num(H.rank[1], 1, 21) != null) ? [num(H.rank[0], 1, 20), num(H.rank[1], 1, 21)] : null };
      }
      if (data.sgtot == null && data.sg != null) data.sgtot = data.sg;
      if (!data.course || data.score == null) return bad(400, 'bad-round');
      const recent = await sql`select count(*)::int as n from gs_shares where username = ${me} and created > ${Date.now() - 864e5}`;
      if (recent[0].n >= 30) return bad(429, 'limit');
      const id = L.crypto.randomBytes(6).toString('base64url');
      await sql`insert into gs_shares (id, username, data, created) values (${id}, ${me}, ${JSON.stringify(data)}::jsonb, ${Date.now()})`;
      return ok({ id, url: L.SITE + '/r/' + id });
    }
    if (action === 'draftGet' || action === 'draftSet' || action === 'draftClear' || action === 'draftBak' || action === 'draftRestore') {   // the player's own round in progress
      const ridOf = x => x ? String(x._rid || ('L' + (x.date || '') + '|' + (x.course || '') + '|' + (x.tee || ''))).slice(0, 80) : '';   // a cancelled round stays cancelled on every device
      if (action === 'draftGet') { const r = await sql`select data, upd from gs_drafts where username = ${me}`; const dd = (await sql`select rid from gs_draft_dead where username = ${me} order by at desc limit 50`).map(x => x.rid); let draft = r.length ? r[0].data : null; if (draft && dd.includes(ridOf(draft))) { await sql`delete from gs_drafts where username = ${me}`; draft = null; } return ok({ draft, upd: draft ? Number(r[0].upd) : 0, dead: dd }); }
      const doneN = x => (x && Array.isArray(x.holes) ? x.holes : []).filter(h => h && h.done).length, shotN = x => (x && Array.isArray(x.holes) ? x.holes : []).reduce((t, h) => t + ((h && Array.isArray(h.shots)) ? h.shots.length : 0), 0);
      const keep = async (old) => { try { if (old && shotN(old) > 1) { await sql`insert into gs_draft_bak (username, at, data) values (${me}, ${Date.now()}, ${JSON.stringify(old)}::jsonb)`; await sql`delete from gs_draft_bak where username = ${me} and (at < ${Date.now() - 30 * 864e5} or at not in (select at from gs_draft_bak where username = ${me} order by at desc limit 20))`; } } catch (e) {} };   // 30 days, 20 copies at most   // whatever is about to be replaced or cancelled is kept for 30 days
      if (action === 'draftBak') { const r = await sql`select at, data from gs_draft_bak where username = ${me} order by at desc limit 20`; return ok({ list: r.map(x => ({ at: Number(x.at), date: x.data.date, course: x.data.course, done: doneN(x.data), shots: shotN(x.data) })) }); }
      if (action === 'draftRestore') { const r = await sql`select data from gs_draft_bak where username = ${me} and at = ${Number(b.at) || 0}`; if (!r.length) return bad(404, 'not-found'); const cur0 = await sql`select data from gs_drafts where username = ${me}`; if (cur0.length) await keep(cur0[0].data); const dd0 = r[0].data, now0 = Date.now(); dd0._upd = now0; await sql`delete from gs_draft_dead where username = ${me} and rid = ${ridOf(dd0)}`; await sql`insert into gs_drafts (username, data, upd) values (${me}, ${JSON.stringify(dd0)}::jsonb, ${now0}) on conflict (username) do update set data = excluded.data, upd = excluded.upd`; return ok({ upd: now0 }); }
      if (action === 'draftClear') { const rid = String(b.rid || '').slice(0, 80);
        if (rid && b.dead) { await sql`insert into gs_draft_dead (username, rid, at) values (${me}, ${rid}, ${Date.now()}) on conflict do nothing`; await sql`delete from gs_draft_dead where username = ${me} and at < ${Date.now() - 120 * 864e5}`; }
        const c0 = await sql`select data from gs_drafts where username = ${me}`;
        if (c0.length && (!rid || ridOf(c0[0].data) === rid)) { if (!b.keep) await keep(c0[0].data); await sql`delete from gs_drafts where username = ${me}`; }   // only the round named: another round pushed by another device stays
        return ok({}); }
      const d = b.data, upd = Number(b.upd) || Date.now();
      if (!d || typeof d !== 'object' || !Array.isArray(d.holes)) return bad(400, 'bad-draft');
      if ((await sql`select 1 from gs_draft_dead where username = ${me} and rid = ${ridOf(d)}`).length) return ok({ dead: true });
      const js = JSON.stringify(d); if (js.length > 400000) return bad(413, 'too-big');
      const cur1 = await sql`select data from gs_drafts where username = ${me}`;
      if (cur1.length) { const old = cur1[0].data, same = ridOf(old) === ridOf(d);
        if (same && !b.force && doneN(d) < doneN(old) - 1) return ok({ stale: true });   // an older copy of the same round, two or more finished holes short: never let it replace the fuller one
        if (!same || shotN(d) < shotN(old)) await keep(old); }
      const other = cur1.length && ridOf(cur1[0].data) !== ridOf(d);   // a different round: it takes the row (the other device keeps its own copy); the same round: only a newer copy does
      const w = other ? await sql`update gs_drafts set data = ${js}::jsonb, upd = ${upd} where username = ${me} returning upd` : await sql`insert into gs_drafts (username, data, upd) values (${me}, ${js}::jsonb, ${upd}) on conflict (username) do update set data = excluded.data, upd = excluded.upd where gs_drafts.upd <= excluded.upd returning upd`;
      if (!w.length) return ok({ stale: true });   // the account already holds a newer copy: the device takes it
      return ok({ upd });
    }
    if (action === 'impersonate' || action === 'impLog') {   // the founder opens a golfer's account to help them set it up: two hours, recorded every time
      if (me !== L.ADMIN || L.isImp(req)) return bad(403, 'admin');
      if (action === 'impLog') return ok({ log: await sql`select at, admin, target, what from gs_audit order by at desc limit 40` });
      if (!L.validUser(target) || target === L.ADMIN) return bad(400, 'bad-user');
      if (!(await L.alive(sql, target))) return bad(404, 'no-account');
      const pr = await sql`select display from gs_profiles where username = ${target}`;
      const mins = b.extend ? 60 : 120, until = Date.now() + mins * 6e4;
      await sql`insert into gs_audit (at, admin, target, what) values (${Date.now()}, ${me}, ${target}, ${b.extend ? 'extend-1h' : 'open-account'})`;
      return ok({ token: L.signFor(target, mins), name: pr.length ? pr[0].display : (L.FIRST[target] || target), username: target, until });
    }
    if (action === 'accessList' || action === 'accessMark') {   // the founder's list of people asking for an account
      if (me !== L.ADMIN || L.isImp(req)) return bad(403, 'admin');
      await sql`create table if not exists gs_access_requests (id text primary key, name text not null, email text not null, note text, lang text, status text not null default 'new', created timestamptz default now())`;
      if (action === 'accessMark') { const st = ['new', 'done', 'no'].includes(b.status) ? b.status : 'done'; await sql`update gs_access_requests set status = ${st} where id = ${String(b.id || '')}`; return ok(); }
      return ok({ requests: await sql`select id, name, email, note, lang, status, created from gs_access_requests order by (status = 'new') desc, created desc limit 200` });
    }
    if (action === 'invite' || action === 'inviteDel') {   /* the founder creates an account by name: username + display name; the golfer signs in with the username as password and sets their own */
      if (me !== L.ADMIN || L.isImp(req)) return bad(403, 'admin');
      const u = String(b.user || '').trim().toLowerCase();
      if (!L.validUser(u)) return bad(400, 'bad-username');
      if (action === 'inviteDel') {   /* only while nobody has signed in with it */
        const used = await sql`select 1 as x from gs_users where username = ${u}`;
        if (used.length) return bad(409, 'signed-in');
        await sql`delete from gs_invites where username = ${u}`;
        return ok();
      }
      const display = String(b.name || '').trim().replace(/\s+/g, ' ');
      if (display.length < 2 || display.length > 24 || /[<>&"']/.test(display)) return bad(400, 'bad-name');
      if (L.FIRST[u] || (await sql`select 1 as x from gs_users where username = ${u}`).length || (await sql`select 1 as x from gs_invites where username = ${u}`).length) return bad(409, 'user-taken');
      const low = display.toLowerCase();
      const clash = await sql`select 1 as x from gs_profiles where lower(display) = ${low}`, clashI = await sql`select 1 as x from gs_invites where lower(display) = ${low}`;
      if (clash.length || clashI.length || Object.values(L.FIRST).some(n => n.toLowerCase() === low)) return bad(409, 'name-taken');
      await sql`insert into gs_invites (username, display, by) values (${u}, ${display}, ${me})`;
      return ok({ username: u, name: display });
    }
    if (action === 'members') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const rows = await sql`select p.username, p.display, p.plan, m.code, u.created from gs_profiles p left join gs_team_members m on m.username = p.username left join gs_users u on u.username = p.username order by p.display`;
      const teams = await sql`select t.code, t.owner, t.paid, t.plan, count(m.username)::int as n from gs_teams t left join gs_team_members m on m.code = t.code group by t.code, t.owner, t.paid, t.plan, t.created order by t.created`;
      const SR = {}; (await sql`select username, count(*)::int as n from gs_rounds where deleted = false and coalesce(data->>'ott', '') <> '' and coalesce(data->>'src', '') <> 'template' group by username`).forEach(x => { SR[x.username] = x.n; });
      const out = [];
      for (const r of rows) {   /* where each one stands: founder, in the free month (days left), month over with no plan chosen, or a plan set by hand */
        const decided = ['free', 'lite', 'plus', 'pro'].includes(r.plan), founder = r.username === L.ADMIN;   /* only the founder; the early group shows its plan like everyone else */
        const sr = SR[r.username] || 0, c0 = r.created ? new Date(r.created).getTime() : 0;
        const end = c0 ? c0 + (sr >= L.TRIAL_ROUNDS ? L.TRIAL_DAYS : L.TRIAL_MAX) * 864e5 : 0, left = Math.ceil((end - Date.now()) / 864e5);
        const status = founder ? 'founder' : (decided || L.LEGACY[r.username]) ? 'set' : (end && left > 0) ? 'trial' : 'ended';
        out.push({ username: r.username, display: r.display, plan: L.planOf(r.username, r.plan), team: r.code || null, status, daysLeft: status === 'trial' ? left : null, trialRounds: sr, since: r.created || null });
      }
      {   /* accounts created for someone who has not signed in yet (no profile) still show, as invited */
        const have = new Set(out.map(x => x.username));
        const us = await sql`select username, created from gs_users`;
        const names = Object.assign({}, L.INVITED || {});
        (await sql`select username, display from gs_invites`).forEach(i => { names[i.username] = i.display; });
        us.forEach(u => { if (!names[u.username]) names[u.username] = u.username; });
        const cr = {}; us.forEach(u => { cr[u.username] = u.created; });
        Object.keys(names).forEach(u => { if (have.has(u)) return; out.push({ username: u, display: names[u] || u, byApp: !(L.INVITED || {})[u] && names[u] !== u, plan: L.planOf(u, null), team: null, status: 'invited', daysLeft: null, since: cr[u] || null, signedUp: !!cr[u] }); });
        out.sort((x, y) => String(x.display).localeCompare(String(y.display)));
      }
      return ok({ members: out, teams });
    }
    if (action === 'setPlan') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const plan = String(b.plan || '');
      if (!['free', 'lite', 'plus', 'pro'].includes(plan) || !L.validUser(target)) return bad(400, 'bad-plan');
      await sql`update gs_profiles set plan = ${plan} where username = ${target}`;
      return ok();
    }

    /* ---- AI assistant over MCP: personal read-only keys (Lite and Pro) ---- */
    if (action === 'mcpKeys') {
      const k = await sql`select id, label, created, last_used from gs_keys where username = ${me} order by created`;
      return ok({ keys: k });
    }
    if (action === 'mcpCreate') {
      if (needLite()) return bad(403, 'plan');
      const n = await sql`select count(*)::int as n from gs_keys where username = ${me}`;
      if (n[0].n >= 5) return bad(400, 'too-many-keys');
      const key = 'gk_' + L.crypto.randomBytes(16).toString('hex'), id = L.crypto.randomBytes(6).toString('hex');
      const label = String(b.label || 'AI assistant').replace(/[<>&"']/g, '').slice(0, 40);
      await sql`insert into gs_keys (id, username, hash, label) values (${id}, ${me}, ${L.crypto.createHash('sha256').update(key).digest('hex')}, ${label})`;
      return ok({ id, key, label });
    }
    if (action === 'mcpRevoke') {
      await sql`delete from gs_keys where username = ${me} and id = ${String(b.id || '')}`;
      return ok();
    }

    /* ---- homework & challenges: a coach (admin, or the player's accepted professor) assigns; the player logs progress ---- */
    const isCoachOf = async (u) => {
      if (!L.validUser(u)) return false;
      if (me === L.ADMIN) return true;
      const r = await sql`select 1 as x from gs_profiles where username = ${u} and professor = ${me} and prof_status = 'accepted'`;
      return r.length > 0;
    };
    const cleanTask = t => ({ id: t.id, username: t.username, coach: t.coach, coachName: t.coach_name || t.coach, kind: t.kind, title: t.title, detail: t.detail || '', due: t.due || '', target: typeof t.target === 'string' ? JSON.parse(t.target) : (t.target || null), log: typeof t.log === 'string' ? JSON.parse(t.log) : (t.log || []), status: t.status, created: t.created, upd: Number(t.upd) });
    /* the library of drills and ideas: the founder's edits (removed, changed, added) sit over the built-in list */
    if (action === 'drillList' || action === 'drillSave' || action === 'drillHide' || action === 'drillDelete') {
      const r0 = await sql`select v from gs_settings where k = 'drills'`; let S = {}; try { S = r0.length ? JSON.parse(r0[0].v) : {}; } catch (e) { S = {}; }
      const hidden = Array.isArray(S.hidden) ? S.hidden : [], custom = S.custom && typeof S.custom === 'object' ? S.custom : {};
      if (action === 'drillList') return ok({ hidden, custom, admin: me === L.ADMIN });
      if (me !== L.ADMIN) return bad(403, 'admin');
      const idOk = x => /^[a-z0-9_-]{2,40}$/i.test(String(x || ''));
      const put = async () => { await sql`insert into gs_settings (k, v) values ('drills', ${JSON.stringify({ hidden, custom })}) on conflict (k) do update set v = excluded.v`; return ok({ hidden, custom, admin: true }); };
      if (action === 'drillHide') { const id = String(b.id || ''); if (!idOk(id)) return bad(400, 'bad-id'); const i = hidden.indexOf(id); if (b.hidden && i < 0) hidden.push(id); if (!b.hidden && i >= 0) hidden.splice(i, 1); return put(); }
      if (action === 'drillDelete') { const id = String(b.id || ''); if (!idOk(id)) return bad(400, 'bad-id'); delete custom[id]; const i = hidden.indexOf(id); if (i >= 0) hidden.splice(i, 1); return put(); }
      const d = b.drill || {}, two = (x, n) => Array.isArray(x) && x.length === 2 && x.every(y => typeof y === 'string' && y.length <= n);
      if (!idOk(d.id)) return bad(400, 'bad-id');
      if (!['putt', 'short', 'app', 'tee', 'score', 'mind'].includes(d.a) || !['green', 'chip', 'range', 'course', 'home'].includes(d.pl) || !['drill', 'target', 'strat', 'mind'].includes(d.k)) return bad(400, 'bad-drill');
      if (!two(d.t, 120) || !two(d.h, 1500) || !two(d.g, 300) || d.t[0].length < 3 || d.h[0].length < 10) return bad(400, 'bad-text');
      const c = Array.isArray(d.c) ? d.c.filter(x => /^[a-z]\.[a-zA-Z0-9]{1,12}$/.test(String(x))).slice(0, 12) : []; if (!c.length) return bad(400, 'bad-cond');
      const gv = Array.isArray(d.gv) && d.gv.length === 3 && d.gv.every(x => typeof x === 'number' && isFinite(x)) ? d.gv : null;
      const o = { id: d.id, k: d.k, a: d.a, pl: d.pl, mn: Math.max(0, Math.min(600, parseInt(d.mn, 10) || 0)), lv: Math.max(0, Math.min(3, parseInt(d.lv, 10) || 0)), p: Number(d.p) || 0, c, t: d.t, h: d.h, g: d.g, gv };
      for (const k of ['im', 'oc', 'mt']) if (two(d[k], 300) && d[k][0]) o[k] = d[k];
      if (Object.keys(custom).length >= 2000 && !custom[d.id]) return bad(400, 'too-many');
      custom[d.id] = o; return put();
    }
    if (action === 'taskList') {
      const u = target || me;
      if (u !== me && !(await isCoachOf(u))) return bad(403, 'not-your-student');
      const rows = await sql`select t.*, p.display as coach_name from gs_tasks t left join gs_profiles p on p.username = t.coach where t.username = ${u} order by t.created desc`;
      return ok({ tasks: rows.map(cleanTask) });
    }
    if (action === 'taskSave') {   // create or edit (coach)
      const u = target || me, self = u === me;   // a player can add homework for themselves (from the drill library)
      if (!self && !(await isCoachOf(u))) return bad(403, 'not-your-student');
      const kind = b.kind === 'challenge' ? 'challenge' : 'practice';
      const drill = /^[a-z0-9_.-]{1,40}$/i.test(String((b.target || {}).drill || '')) ? String(b.target.drill) : '';
      const title = String(b.title || '').trim().slice(0, 120);
      if (title.length < 3) return bad(400, 'title');
      const detail = String(b.detail || '').trim().slice(0, 1000);
      const due = /^\d{4}-\d{2}-\d{2}$/.test(String(b.due || '')) ? String(b.due) : '';
      let tg = null;
      if (kind === 'challenge') {
        const t = b.target || {};
        const metrics = ['p3', 'pen', 'db', 'mtot', 'putts', 'stp', 'sgtot', 'ott', 'app', 'atg', 'putt', 'gir', 'fw'];
        if (!metrics.includes(t.metric) || isNaN(+t.value)) return bad(400, 'target');
        tg = { metric: t.metric, op: t.op === 'ge' ? 'ge' : 'le', value: +t.value, rounds: Math.min(20, Math.max(1, parseInt(t.rounds, 10) || 5)), from: /^\d{4}-\d{2}-\d{2}$/.test(String(t.from || '')) ? t.from : new Date().toISOString().slice(0, 10) };
      } else {
        const pw = parseInt((b.target || {}).perWeek, 10);
        tg = { perWeek: isNaN(pw) ? 0 : Math.min(14, Math.max(0, pw)) }; if (drill) tg.drill = drill;
      }
      if (COACH.PARTS.concat('none').includes((b.target || {}).part)) tg.part = b.target.part;   /* the part of the game it should change, and how many rounds the coach gives it to settle */
      const settle = parseInt((b.target || {}).settle, 10); if (settle > 0) tg.settle = Math.min(40, settle);
      const upd = Date.now();
      if (b.id) {
        const r = await sql`select username from gs_tasks where id = ${String(b.id)}`;
        if (!r.length || r[0].username !== u) return bad(404, 'no-task');
        await sql`update gs_tasks set kind = ${kind}, title = ${title}, detail = ${detail}, due = ${due}, target = ${JSON.stringify(tg)}, upd = ${upd} where id = ${String(b.id)}`;
        return ok({ id: String(b.id) });
      }
      const id = 'k' + L.crypto.randomBytes(6).toString('hex');
      await sql`insert into gs_tasks (id, username, coach, kind, title, detail, due, target, upd) values (${id}, ${u}, ${me}, ${kind}, ${title}, ${detail}, ${due}, ${JSON.stringify(tg)}, ${upd})`;
      return ok({ id });
    }
    if (action === 'taskStatus' || action === 'taskLog') {
      const r = await sql`select username, coach, log from gs_tasks where id = ${String(b.id || '')}`;
      if (!r.length) return bad(404, 'no-task');
      const owner = r[0].username, coach = (await isCoachOf(owner)) || (owner === me && r[0].coach === me);   // homework you gave yourself is yours to drop or delete
      if (owner !== me && !coach) return bad(403, 'forbidden');
      if (action === 'taskStatus') {
        const st = String(b.status || '');
        if (!['open', 'done', 'dropped', 'deleted'].includes(st)) return bad(400, 'status');
        if ((st === 'dropped' || st === 'deleted') && !coach) return bad(403, 'coach-only');
        if (st === 'deleted') { await sql`delete from gs_tasks where id = ${String(b.id)}`; return ok(); }
        await sql`update gs_tasks set status = ${st}, upd = ${Date.now()} where id = ${String(b.id)}`;
        return ok();
      }
      if (owner !== me) return bad(403, 'player-only');   // only the player logs practice sessions
      let log = typeof r[0].log === 'string' ? JSON.parse(r[0].log) : (Array.isArray(r[0].log) ? r[0].log : []);
      const day = /^\d{4}-\d{2}-\d{2}$/.test(String(b.day || '')) ? String(b.day) : new Date().toISOString().slice(0, 10);
      if (b.undo) { const i = log.lastIndexOf(day); if (i >= 0) log.splice(i, 1); } else log.push(day);
      log = log.slice(-400);
      await sql`update gs_tasks set log = ${JSON.stringify(log)}, upd = ${Date.now()} where id = ${String(b.id)}`;
      return ok({ log });
    }

    /* ---- club history (Digigolf, with their permission): admin finds a player, reads the cards, saves the rounds to a player's account ---- */
    if (action === 'dgName') {   // admin: the player's name as Digigolf prints it, remembered for the next update
      if (me !== L.ADMIN) return bad(403, 'admin');
      const u = String(b.user || '').toLowerCase(), n = String(b.name || '').trim().toUpperCase().slice(0, 80); if (!L.validUser(u)) return bad(400, 'bad-user');
      const r = await sql`select v from gs_settings where k = 'dg_names'`, NM = r.length ? JSON.parse(r[0].v) : {}; if (n) NM[u] = n; else delete NM[u];
      await sql`insert into gs_settings (k, v) values ('dg_names', ${JSON.stringify(NM)}) on conflict (k) do update set v = excluded.v`; return ok({ name: n });
    }
    if (action === 'dgPlayers') {   // admin: everyone who already has Digigolf rounds, with what an update needs (their name on the cards, last date, course and tee)
      if (me !== L.ADMIN) return bad(403, 'admin');
      const H = await sql`select username, rounds from gs_history where rounds::text like '%"src": "digigolf"%' or rounds::text like '%"src":"digigolf"%'`, out = [];
      const nm = await sql`select v from gs_settings where k = 'dg_names'`, NM = nm.length ? JSON.parse(nm[0].v) : {};
      const pr = await sql`select username, display from gs_profiles where username = any(${H.map(h => h.username)}::text[])`, DS = {}; pr.forEach(p => { DS[p.username] = p.display; });
      for (const h of H) {
        const a = (typeof h.rounds === 'string' ? JSON.parse(h.rounds) : h.rounds || []).filter(x => x && x.src === 'digigolf' && x.date);
        if (!a.length) continue;
        const cnt = {}; a.forEach(x => { const p = String(x.player || '').trim().toUpperCase(); if (p && !/\b[A-ZÑ]-[A-ZÑ]/.test(p)) cnt[p] = (cnt[p] || 0) + 1; });
        const player = Object.keys(cnt).sort((p, q) => cnt[q] - cnt[p])[0] || '';
        a.sort((x, y) => x.date < y.date ? -1 : 1); const last = a[a.length - 1];
        out.push({ user: h.username, player: NM[h.username] || player || String(DS[h.username] || '').toUpperCase(), saved: !!(NM[h.username] || player), n: a.length, last: last.date, lastScores: a.filter(x => x.date === last.date).map(x => Number(x.score)), course: last.course || '', tee: last.tee || '' });
      }
      /* golfers with their federation license in the profile can be imported too, even before their first Digigolf round */
      try {
        const LP = await sql`select username, display, about from gs_profiles where about::text like '%golfId%'`;
        for (const r of LP) { let ab = r.about; try { if (typeof ab === 'string') ab = JSON.parse(ab); } catch (e) { ab = null; }
          const lic = ab && String(ab.golfId || '').replace(/[^0-9A-Za-z-]/g, '').slice(0, 20); if (!lic) continue;
          const have = out.find(x => x.user === r.username); if (have) { have.lic = lic; continue; }
          out.push({ user: r.username, player: String(r.display || '').toUpperCase(), saved: false, n: 0, last: '', lastScores: [], course: '', tee: '', lic }); }
      } catch (e) {}
      /* the home club from each profile: the import looks it up on Digigolf's club list and searches there */
      try {
        const HP = await sql`select username, about from gs_profiles where username = any(${out.map(x => x.user)}::text[])`;
        for (const r of HP) { let ab = r.about; try { if (typeof ab === 'string') ab = JSON.parse(ab); } catch (e) { ab = null; }
          const home = ab && String(ab.homeClub || '').trim().slice(0, 80); const p = out.find(x => x.user === r.username); if (p && home) p.home = home; }
      } catch (e) {}
      return ok({ players: out.sort((p, q) => p.user < q.user ? -1 : 1) });
    }
    if (action === 'dgSearch' || action === 'dgCards' || action === 'dgSave') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const DG = require('./_digigolf');
      if (action === 'dgSearch') {
        const q = String(b.q || '').trim().slice(0, 60), club = String(b.club || '4').replace(/\D/g, '').slice(0, 5) || '4';
        if (q.length < 3) return bad(400, 'short-query');
        return ok({ rows: await DG.search(club, q, String(b.from || '2018-01-01'), String(b.to || new Date().toISOString().slice(0, 10))) });
      }
      if (action === 'dgCards') {
        const hrefs = (Array.isArray(b.hrefs) ? b.hrefs : []).slice(0, 15), out = [];
        for (const h of hrefs) { try { out.push(Object.assign({ href: h }, await DG.card(String(h)))); } catch (e) { out.push({ href: h, err: String(e.message || e) }); } await new Promise(z => setTimeout(z, 250)); }
        return ok({ cards: out });
      }
      const target = String(b.user || '').trim().toLowerCase(), rounds = Array.isArray(b.rounds) ? b.rounds.slice(0, 400) : [];
      if (!L.validUser(target)) return bad(400, 'bad-user');
      const ex = await sql`select 1 as x from gs_users where username = ${target}`;
      if (!ex.length && !(await L.firstName(sql, target))) return bad(404, 'no-such-user');
      const cur = await sql`select rounds from gs_history where username = ${target}`;
      const old = cur.length ? (typeof cur[0].rounds === 'string' ? JSON.parse(cur[0].rounds) : cur[0].rounds) : [];
      const key = r => (r.date || '') + '|' + (r.name || '') + '|' + (r.score || '');
      {   /* a pair's card (four-ball, scramble) shows handicap 0: it is not the golfer's own round, so it is never saved */
        const all0 = old.concat(rounds), phs = all0.map(r => Number(r && r.ph)).filter(Number.isFinite).sort((p, q) => p - q), med = phs.length ? phs[Math.floor(phs.length / 2)] : 0;
        const scs = all0.map(r => Number(r && r.score)).filter(Number.isFinite), av = scs.length ? scs.reduce((p, q) => p + q, 0) / scs.length : 0, sdv = scs.length > 2 ? Math.sqrt(scs.reduce((p, q) => p + (q - av) * (q - av), 0) / (scs.length - 1)) : 0;
        const isTeam = r => (med >= 3 && Number(r.ph) === 0 && (av - Number(r.score) >= 14 || (sdv > 0 && (Number(r.score) - av) / sdv <= -3))) || /four ?ball|laguneada|scramble|parejas|foursome|greensome|choclo|\bFBC\b/i.test(String(r.name || '')) || /\b[A-ZÑ]-[A-ZÑ]/.test(String(r.player || ''));
        for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i] && isTeam(rounds[i])) rounds.splice(i, 1);
      }
      /* never drop what is already there (founders' sheets, other imports); the same card listed under two events (e.g. 'Sábado' and 'Sábado socios') counts once */
      const kk = r => Array.isArray(r.hs) ? 'dg|' + r.date + '|' + r.score + '|' + r.hs.join(',') : 'x|' + key(r) + '|' + (r.src || '');
      const map = {}; old.forEach(r => { if (r && r.date) map[kk(r)] = r; }); rounds.forEach(r => { if (r && r.date && Array.isArray(r.hs) && !map[kk(r)]) map[kk(r)] = r; });
      const all = Object.values(map).sort((x, y) => x.date < y.date ? -1 : 1);
      await sql`insert into gs_history (username, rounds, src, upd) values (${target}, ${JSON.stringify(all)}, 'digigolf', ${Date.now()}) on conflict (username) do update set rounds = excluded.rounds, src = excluded.src, upd = excluded.upd`;
      return ok({ saved: all.length, added: all.length - old.length });
    }
    if (action === 'scanStatus' || action === 'scanCard') {   // read a photo of the printed scorecard: a few per day, and only once the reader is switched on
      const SC = require('./_scan'), day = new Date().toISOString().slice(0, 10);
      const u = await sql`select n from gs_scans where username = ${me} and day = ${day}`, used = u.length ? Number(u[0].n) : 0;
      if (action === 'scanStatus') return ok({ ready: SC.ready(), used, limit: SC.LIMIT });
      if (!SC.ready()) return res.status(200).json({ error: 'scan-not-ready', used, limit: SC.LIMIT });
      if (used >= SC.LIMIT) return res.status(200).json({ error: 'scan-limit', used, limit: SC.LIMIT });
      const c = b.ctx && typeof b.ctx === 'object' ? b.ctx : {};
      const ctx = { lang: c.lang === 'es' ? 'es' : 'en', units: c.units === 'm' ? 'm' : 'yd', rows: Math.max(4, Math.min(12, parseInt(c.rows, 10) || 8)), comp: !!c.comp, club: !!c.club, read: !!c.read,
        disp: ['off', 'tee', 'app', 'all'].includes(c.disp) ? c.disp : 'off',
        clubs: (Array.isArray(c.clubs) ? c.clubs : []).slice(0, 20).map(x => ({ code: String(x && x.code || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 4), label: String(x && x.label || '').replace(/[^A-Za-z0-9 ]/g, '').slice(0, 12) })).filter(x => x.code && x.label) };
      await sql`insert into gs_scans (username, day, n) values (${me}, ${day}, 1) on conflict (username, day) do update set n = gs_scans.n + 1`;   // counted before the read, so a failed photo still uses one
      try { const card = await SC.read(b.image, ctx); return ok({ card, used: used + 1, limit: SC.LIMIT }); }
      catch (e) { return res.status(200).json({ error: e.message || 'reader-failed', used: used + 1, limit: SC.LIMIT }); }
    }
    if (action === 'termsAccept') {   // the player accepted the terms and privacy page: keep the version and the moment
      const v = Math.max(1, Math.min(999, parseInt(b.v, 10) || 1));
      await sql`insert into gs_settings (k, v) values (${'terms:' + me}, ${JSON.stringify({ v, at: new Date().toISOString() })}) on conflict (k) do update set v = excluded.v`;
      return ok({ v });
    }
    if (action === 'example') {   // the founder's own game, open to every signed-in golfer as a read-only example of what Golfimbul shows after many rounds
      const u = L.ADMIN, pj = v => (typeof v === 'string' ? JSON.parse(v) : v);
      const rs = await sql`select data from gs_rounds where username = ${u} and not deleted`;
      const h = await sql`select rounds, extra, upd from gs_history where username = ${u}`;
      const p = await sql`select display, prefs from gs_profiles where username = ${u}`;
      const prefs = p.length ? (pj(p[0].prefs) || null) : null;
      if (prefs) { delete prefs.birthday; delete prefs.email; }   // identity details are not part of the game
      return ok({ name: (p.length && p[0].display) || 'Guido', rounds: rs.map(x => pj(x.data)), hist: h.length ? { rounds: pj(h[0].rounds) || [], extra: pj(h[0].extra) || null, upd: Number(h[0].upd) || 0 } : null, prefs });
    }
    if (action === 'myHistory') {   // a player's imported club history (rounds with a score per hole)
      const r = await sql`select rounds, extra, upd from gs_history where username = ${me}`;
      const pj = v => (typeof v === 'string' ? JSON.parse(v) : v);
      if (r.length && b.upd && Number(b.upd) === Number(r[0].upd)) return ok({ same: true });   // the device already has this copy
      return ok({ rounds: r.length ? pj(r[0].rounds) : [], extra: r.length ? (pj(r[0].extra) || null) : null, upd: r.length ? Number(r[0].upd) : 0 });
    }
    if (action === 'historySeed') {   // admin: put a player's history (and their bag and per-hole tendencies) on the server, replacing what was built into the page
      if (me !== L.ADMIN) return bad(403, 'admin');
      const u = String(b.user || '').trim().toLowerCase(); if (!L.validUser(u)) return bad(400, 'bad-user');
      let rounds = (Array.isArray(b.rounds) ? b.rounds : []).filter(r => r && r.date).slice(0, 1500); const extra = b.extra && typeof b.extra === 'object' ? b.extra : null;
      if (JSON.stringify(rounds).length + JSON.stringify(extra || {}).length > 3500000) return bad(413, 'too-big');
      const old = await sql`select rounds from gs_history where username = ${u}`;   // keep what was already imported for them (club history); the seeded round wins on the same day and score
      if (old.length) { const o = typeof old[0].rounds === 'string' ? JSON.parse(old[0].rounds) : (old[0].rounds || []), have = new Set(rounds.map(x => x.date + '|' + x.score)); o.forEach(x => { if (x && x.date && !have.has(x.date + '|' + x.score)) rounds.push(x); }); }
      await sql`insert into gs_history (username, rounds, extra, src, upd) values (${u}, ${JSON.stringify(rounds)}, ${extra ? JSON.stringify(extra) : null}, 'seed', ${Date.now()})
                on conflict (username) do update set rounds = excluded.rounds, extra = coalesce(excluded.extra, gs_history.extra), src = excluded.src, upd = excluded.upd`;
      return ok({ user: u, rounds: rounds.length, extra: !!extra });
    }
    if (action === 'importStatus' || action === 'importRun') {   // admin: the GolfCourseAPI import, run by hand one batch (< 1 minute) at a time
      if (me !== L.ADMIN) return bad(403, 'admin');
      const IMP = require('./cron-courses');
      let run = null;
      if (action === 'importRun') { const key = IMP.keyOf(); if (!key) return bad(503, 'no-key'); run = await IMP.runImport(sql, key, 50000); }
      const r = await sql`select v from gs_settings where k = 'imp_state'`;
      const S = r.length ? JSON.parse(r[0].v) : {};
      const ci = S.ci || 0, today = new Date().toISOString().slice(0, 10);
      return ok({ started: !!r.length, run, last: S.last || null, total: S.total || 0, callsToday: S.day === today ? (S.calls || 0) : 0, cap: IMP.DAY_CAP, queue: (S.queue || []).length,
        searches: S.searches || 0, searchCap: IMP.SEARCH_CAP,
        plan: IMP.PLAN.map((p, i) => ({ country: p[0] + (p[2] ? ' · by club name' : ''), names: p[2] ? p[1].length : 0, status: i < ci ? 'done' : i === ci ? 'current' : 'pending', found: (S.found || {})[p[0]] || 0, per: (S.per || {})[p[0]] || {} })),
        db: (await sql`select code, coalesce(data->'loc'->>'country','') as country from gs_courses where (data->>'empty') is null`).map(x => [x.code, x.country]) });
    }
    if (action === 'errList' || action === 'errDone' || action === 'wdList' || action === 'wdMark') {   // admin: errors and purchase-withdrawal requests
      if (me !== L.ADMIN || L.isImp(req)) return bad(403, 'admin');
      if (action === 'errDone') { if (b.all) await sql`update gs_errors set done = true`; else await sql`update gs_errors set done = true where key = ${String(b.key || '')}`; return ok({}); }
      if (action === 'wdMark') { await sql`update gs_withdrawals set status = ${b.status === 'done' ? 'done' : 'new'} where code = ${String(b.code || '')}`; return ok({}); }
      if (action === 'wdList') return ok({ list: await sql`select code, username, name, email, detail, cancelled, status, created from gs_withdrawals order by created desc limit 100` });
      return ok({ list: await sql`select key, msg, src, line, stack, url, ua, users, n, first, last, done from gs_errors order by done asc, last desc limit 100` });
    }
    if (action === 'resetList' || action === 'resetLink' || action === 'resetMark') {   // admin: forgot-password requests, answered with a one-time link
      if (me !== L.ADMIN || L.isImp(req)) return bad(403, 'admin');
      await sql`create table if not exists gs_resets (id text primary key, who text, username text, contact text, status text not null default 'new', token_hash text, expires bigint, created bigint not null)`;
      if (action === 'resetMark') { await sql`update gs_resets set status = 'old', token_hash = null where id = ${String(b.id || '')}`; return ok({}); }
      if (action === 'resetLink') {
        const r = await sql`select id, username from gs_resets where id = ${String(b.id || '')}`;
        if (!r.length || !r[0].username) return bad(400, 'no-account');
        const tok = L.crypto.randomBytes(24).toString('base64url'), h = L.crypto.createHash('sha256').update(tok).digest('hex');
        await sql`update gs_resets set status = 'link', token_hash = ${h}, expires = ${Date.now() + 24 * 3600e3} where id = ${r[0].id}`;
        return ok({ url: L.SITE + '/?reset=' + tok, username: r[0].username });
      }
      return ok({ list: await sql`select r.id, r.who, r.username, r.contact, r.status, r.expires, r.created, p.display from gs_resets r left join gs_profiles p on p.username = r.username where r.status <> 'old' or r.created > ${Date.now() - 30 * 864e5} order by r.created desc limit 60` });
    }
    if (action === 'funnelReset') {   // admin: start the anonymous visit and test counts again from zero (accounts, rounds and payments are untouched)
      if (me !== L.ADMIN) return bad(403, 'admin');
      await sql`create table if not exists gs_events (day text not null, ev text not null, n int not null default 0, primary key (day, ev))`;
      const r = await sql`delete from gs_events returning n`; const now = Date.now();
      await sql`insert into gs_audit (at, admin, target, what) values (${now}, ${me}, ${'*'}, ${'funnel counts reset (' + r.reduce((t, x) => t + Number(x.n || 0), 0) + ' events)'})`;
      return ok({ removed: r.length });
    }
    if (action === 'funnel') {   // admin: where people drop, last N days (anonymous counters + what the database already knows)
      if (me !== L.ADMIN) return bad(403, 'admin');
      const days = Math.min(365, Math.max(1, parseInt(b.days, 10) || 30)), from = new Date(Date.now() - days * 864e5), fromDay = from.toISOString().slice(0, 10);
      await sql`create table if not exists gs_events (day text not null, ev text not null, n int not null default 0, primary key (day, ev))`;
      const ev = {}; (await sql`select ev, sum(n)::int as n from gs_events where day >= ${fromDay} group by ev`).forEach(r => { ev[r.ev] = r.n; });
      const nu = await sql`select username from gs_users where created >= ${from} and username <> ${L.ADMIN}`;
      const names = nu.map(r => r.username);
      const sr = names.length ? await sql`select username, count(*)::int as n from gs_rounds where deleted = false and coalesce(data->>'ott', '') <> '' and coalesce(data->>'src', '') <> 'template' and username = any(${names}) group by username` : [];
      const paid = names.length ? await sql`select count(distinct username)::int as n from gs_subs where username = any(${names}) and (status = 'authorized' or (status = 'cancelled' and coalesce(paid_until, 0) > ${Date.now()}))` : [{ n: 0 }];
      let acc = 0; try { acc = (await sql`select count(*)::int as n from gs_access_requests where created >= ${from}`)[0].n; } catch (e) {}
      return ok({ days, ev, access: acc, signups: names.length, round1: sr.filter(r => r.n >= 1).length, round8: sr.filter(r => r.n >= 8).length, paying: paid[0].n });
    }
    if (action === 'dbCross') {   // admin: GolfCore-imported courses against the courses we already held from other sources, inside our own database (no API calls)
      if (me !== L.ADMIN) return bad(403, 'admin');
      const rows = await sql`select code, data->>'name' as name, coalesce(data->'loc'->>'country','') as country, coalesce(data->>'src','') as src, data->'par' as par, data->'tees' as tees from gs_courses where (data->>'empty') is null`;
      const STOP = new Set(['golf', 'club', 'country', 'cc', 'gc', 'de', 'del', 'la', 'el', 'los', 'las', 'the', 'and', 'y', 'course', 'links', 'campo', 'cancha', 'resort', 'at', 'of', 'g', 'c', 'gcc']);
      const tok = n => new Set(String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w)));
      const pj = v => (typeof v === 'string' ? JSON.parse(v) : v);
      const tees = r => { const T = pj(r.tees) || {}; return Object.keys(T).map(k => ({ k, yds: T[k] && T[k].yds })).filter(t => Array.isArray(t.yds) && t.yds.length === 18 && t.yds.every(y => +y > 0)); };
      const byC = {}; rows.forEach(r => { const c = r.country.toLowerCase(); (byC[c] = byC[c] || { own: [], gc: [] })[r.src === 'golfcore' ? 'gc' : 'own'].push(Object.assign(r, { t: tok(r.name) })); });
      const out = { countries: {}, par: [], yards: [], removed: 0, kept: 0 }, dups = [];
      let used = new Set(); if (b.apply) { (await sql`select data->>'courseCode' as c, data->>'course' as n from gs_rounds where deleted = false`).forEach(x => { if (x.c) used.add(x.c); }); (await sql`select data::text as t from gs_drafts`.catch(() => [])).forEach(x => { const m = String(x.t).match(/"course(?:Code)?":"([A-Z0-9]+)"/g) || []; m.forEach(z => used.add(z.split('"')[3])); }); }
      for (const c of Object.keys(byC)) { const B = byC[c]; if (!B.gc.length) continue;
        const R = out.countries[c] = { gc: B.gc.length, own: B.own.length, matched: 0, same: 0, close: 0, par: 0, yards: 0, other: 0, noCard: 0 };
        if (!B.own.length) continue;
        for (const g of B.gc) { let best = null, bs = 0;
          for (const o of B.own) { let inter = 0; g.t.forEach(w => { if (o.t.has(w)) inter++; }); const uni = g.t.size + o.t.size - inter; const sc = uni ? inter / uni : 0; if (sc > bs) { bs = sc; best = o; } }
          if (!best || bs < 0.6) continue; R.matched++;
          const GT = tees(g), OT = tees(best); if (!GT.length || !OT.length) { R.noCard++; continue; }
          let m = null; GT.forEach(a => OT.forEach(b => { const ex = a.yds.filter((y, i) => +y === +b.yds[i]).length, df = a.yds.reduce((s0, y, i) => s0 + Math.abs(y - b.yds[i]), 0); if (!m || ex > m.ex || (ex === m.ex && df < m.df)) m = { ex, df, tg: a.k, to: b.k }; }));
          const gp = pj(g.par) || [], op = pj(best.par) || [], pd = gp.filter((x, i) => op[i] != null && +x !== +op[i]).length;
          const v = m.ex < 9 ? 'other' : pd ? 'par' : m.df === 0 ? 'same' : m.df <= 60 ? 'close' : 'yards'; R[v]++;
          if (v === 'same' || v === 'close') dups.push({ g: g.code, o: best.code, v, df: m.df });
          if (v === 'par' && out.par.length < 200) out.par.push({ c, gc: g.code + ' ' + g.name, own: best.code + ' ' + best.name, holes: pd, which: gp.map((x, i) => (op[i] != null && +x !== +op[i]) ? (i + 1) + ':' + op[i] + '→' + x : null).filter(Boolean).join(' ') });
          if (v === 'yards' && out.yards.length < 200) out.yards.push({ c, gc: g.code + ' ' + g.name, own: best.code + ' ' + best.name, diff: m.df, tees: m.tg + '/' + m.to }); } }
      const MAXA = Math.min(400, parseInt(b.max, 10) || 150), t0a = Date.now();
      if (b.apply) for (const d of dups) {
        if (out.removed >= MAXA || Date.now() - t0a > 40000) { out.more = true; break; }
        if (used.has(d.g)) { out.kept++; continue; }   // someone already played the copy: leave it
        const g = await sql`select data from gs_courses where code = ${d.g}`; if (!g.length) continue; const gd = pj(g[0].data) || {};
        if (gd.src !== 'golfcore') continue;
        const o = await sql`select data from gs_courses where code = ${d.o}`; if (!o.length) continue; const od = pj(o[0].data) || {};
        od.verified2 = { by: 'golfcore', v: d.v, diff: d.df, at: new Date().toISOString().slice(0, 10) }; if (!od.gcUrl && gd.gcUrl) od.gcUrl = gd.gcUrl;
        if ((!Array.isArray(od.hcp) || od.hcp.every(x => !x)) && Array.isArray(gd.hcp) && gd.hcp.some(x => x)) od.hcp = gd.hcp;   // stroke index from GolfCore where ours had none
        await sql`update gs_courses set data = ${JSON.stringify(od)}::jsonb, upd = ${Date.now()} where code = ${d.o}`;
        await sql`delete from gs_courses where code = ${d.g}`; out.removed++; }
      out.dups = dups.length;
      await sql`insert into gs_settings (k, v) values ('dbcross', ${JSON.stringify({ at: Date.now(), countries: out.countries, removed: out.removed })}) on conflict (k) do update set v = excluded.v`;
      return ok(out);
    }
    if (action === 'dgDedupe') {   // admin: the same Digigolf card saved twice under two event names counts once
      if (me !== L.ADMIN) return bad(403, 'admin');
      const H = await sql`select username, rounds from gs_history`; const out = []; const now = Date.now();
      for (const h of H) { const a = Array.isArray(h.rounds) ? h.rounds : []; const seen = {}; const keep = [];
        a.forEach(r => { if (!r) return; const k = Array.isArray(r.hs) ? r.date + '|' + r.score + '|' + r.hs.join(',') : null; if (k && seen[k]) return; if (k) seen[k] = 1; keep.push(r); });
        if (keep.length < a.length) { out.push({ user: h.username, removed: a.length - keep.length, left: keep.length });
          if (b.apply) { await sql`update gs_history set rounds = ${JSON.stringify(keep)}::jsonb, upd = ${now} where username = ${h.username}`; await sql`insert into gs_audit (at, admin, target, what) values (${now}, ${me}, ${h.username}, ${'removed ' + (a.length - keep.length) + ' duplicate Digigolf cards'})`; } } }
      return ok({ applied: !!b.apply, found: out });
    }
    if (action === 'dgTrim') {   // admin: an import that brought too much; keep only the imported rounds from a day on (rounds the golfer logged or that were seeded stay)
      if (me !== L.ADMIN) return bad(403, 'admin');
      const u = String(b.user || '').trim().toLowerCase(); if (!L.validUser(u)) return bad(400, 'bad-user');
      const from = String(b.from || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return bad(400, 'bad-date');
      const H = await sql`select rounds from gs_history where username = ${u}`; if (!H.length) return ok({ removed: 0, kept: 0 });
      const a = typeof H[0].rounds === 'string' ? JSON.parse(H[0].rounds) : (H[0].rounds || []);
      const keep = a.filter(x => !(x && x.src === 'digigolf' && String(x.date || '') < from)); const now = Date.now();
      if (keep.length !== a.length) { await sql`update gs_history set rounds = ${JSON.stringify(keep)}::jsonb, upd = ${now} where username = ${u}`;
        await sql`insert into gs_audit (at, admin, target, what) values (${now}, ${me}, ${u}, ${'trimmed the Digigolf import: removed ' + (a.length - keep.length) + ' rounds before ' + from})`; }
      return ok({ removed: a.length - keep.length, kept: keep.length });
    }
    if (action === 'dbMigrate') {   // founder: one-time copy of every table from the old database (MIGRATE_SRC_URL) into this one, in batches
      if (me !== L.ADMIN) return bad(403, 'admin');
      const dst = L.dbUrl() || '';   // the database the app now runs on (the new one)
      if (!dst) return bad(400, 'no-dst');   // no database configured, so there is nothing safe to copy into
      const SRC = process.env.MIGRATE_SRC_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL || '';   // the old database: named explicitly, or the one an integration left behind
      if (!SRC) return bad(400, 'no-src');   // the old database address has not been found
      if (SRC === dst) return bad(400, 'same-db');   // never copy a database onto itself (set the new database first)
      const { Pool } = require('pg');
      const localSrc = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(SRC) || /\bsslmode=disable\b/.test(SRC);
      const src = new Pool({ connectionString: SRC, max: 2, connectionTimeoutMillis: 15000, ssl: localSrc ? false : { rejectUnauthorized: false } });
      const castFor = t => ({ jsonb: 'jsonb', json: 'json', bigint: 'bigint', integer: 'integer', smallint: 'smallint', boolean: 'boolean', 'timestamp with time zone': 'timestamptz', 'timestamp without time zone': 'timestamp', 'double precision': 'double precision', numeric: 'numeric', real: 'real', date: 'date' })[t] || 'text';
      try {
        const step = String(b.step || 'plan');
        if (step === 'plan') {
          const tabs = (await src.query("select table_name from information_schema.tables where table_schema='public' and table_name like 'gs\\_%' order by table_name")).rows;
          const out = [];
          for (const r of tabs) { const c = await src.query('select count(*)::int n from "' + r.table_name + '"'); out.push({ table: r.table_name, rows: c.rows[0].n }); }
          return ok({ tables: out });
        }
        if (step === 'copy') {
          const table = String(b.table || '');
          if (!/^gs_[a-z_]+$/.test(table)) return bad(400, 'bad-table');
          const offset = Math.max(0, parseInt(b.offset, 10) || 0), BATCH = 400;
          const dstCols = await sql.query("select column_name, data_type from information_schema.columns where table_schema='public' and table_name=$1 order by ordinal_position", [table]);
          if (!dstCols.length) return bad(400, 'no-such-table');
          const srcSet = new Set((await src.query("select column_name from information_schema.columns where table_schema='public' and table_name=$1", [table])).rows.map(r => r.column_name));
          const cols = dstCols.filter(c => srcSet.has(c.column_name));
          if (!cols.length) return bad(400, 'no-columns');
          const names = cols.map(c => c.column_name), types = cols.map(c => c.data_type);
          if (offset === 0) await sql.query('truncate table "' + table + '"');
          const sel = names.map(n => '"' + n + '"::text').join(',');
          const rows = (await src.query('select ' + sel + ' from "' + table + '" order by ctid limit ' + BATCH + ' offset ' + offset)).rows;
          if (rows.length) {
            const params = [];
            const tuples = rows.map(row => '(' + names.map((n, i) => { params.push(row[n]); return '$' + params.length + '::' + castFor(types[i]); }).join(',') + ')');
            await sql.query('insert into "' + table + '" ("' + names.join('","') + '") values ' + tuples.join(','), params);
          }
          return ok({ table, copied: rows.length, nextOffset: offset + rows.length, done: rows.length < BATCH });
        }
        return bad(400, 'bad-step');
      } finally { try { await src.end(); } catch (e) {} }
    }
    if (action === 'dgTeamScan') {   // admin: Digigolf cards that are a pair's score (four-ball, scramble: the card shows handicap 0), not the golfer's own round
      if (me !== L.ADMIN) return bad(403, 'admin');
      const H = await sql`select username, rounds from gs_history`;
      const out = []; const now = Date.now();
      for (const h of H) {
        const a = Array.isArray(h.rounds) ? h.rounds : []; const dg = a.filter(x => x && x.src === 'digigolf');
        const phs = dg.map(x => Number(x.ph)).filter(v => Number.isFinite(v)).sort((p, q) => p - q); const med = phs.length ? phs[Math.floor(phs.length / 2)] : null;
        const sc = dg.map(x => Number(x.score)).filter(Number.isFinite); const avg = sc.length ? sc.reduce((p, q) => p + q, 0) / sc.length : null;
        const sd = sc.length > 2 ? Math.sqrt(sc.reduce((p, q) => p + (q - avg) * (q - avg), 0) / (sc.length - 1)) : 0;
        /* handicap 0 alone is not enough (scratch championships show 0 too): it must also be far better than the golfer has ever really played */
        const team = x => x && x.src === 'digigolf' && ((Number(x.ph) === 0 && med != null && med >= 3 && avg != null && (avg - Number(x.score) >= 14 || (sd > 0 && (Number(x.score) - avg) / sd <= -3))) || (/four ?ball|fourball|laguneada|scramble|parejas|foursome|greensome|choclo|\bFBC\b/i.test(String(x.name || '')) || /\b[A-ZÑ]-[A-ZÑ]/.test(String(x.player || ''))));
        const bad1 = a.filter(team);
        if (!bad1.length) continue;
        out.push({ user: h.username, avgScore: avg && Math.round(avg * 10) / 10, medPh: med, rounds: bad1.map(x => ({ date: x.date, score: x.score, ph: x.ph, name: x.name })) });
        if (b.apply) { const keep = a.filter(x => !team(x)); await sql`update gs_history set rounds = ${JSON.stringify(keep)}::jsonb, upd = ${now} where username = ${h.username}`;
          await sql`insert into gs_audit (at, admin, target, what) values (${now}, ${me}, ${h.username}, ${'removed ' + bad1.length + ' Digigolf team cards'})`; }
      }
      return ok({ applied: !!b.apply, found: out });
    }
    if (action === 'courseNames' || action === 'courseRename') {   // admin: one name per course across every golfer's rounds and imported history
      if (me !== L.ADMIN) return bad(403, 'admin');
      const R = await sql`select username, id, data from gs_rounds where deleted = false`;
      const H = await sql`select username, rounds from gs_history`;
      if (action === 'courseNames') {
        const m = {};
        const add = (u, c, code, src) => { const k = (c || '') + '|' + (code || ''); const o = m[k] || (m[k] = { name: c || '', code: code || '', n: 0, users: {}, src: {} }); o.n++; o.users[u] = 1; o.src[src] = 1; };
        R.forEach(r => add(r.username, r.data && r.data.course, r.data && r.data.courseCode, 'logged'));
        H.forEach(h => (Array.isArray(h.rounds) ? h.rounds : []).forEach(x => add(h.username, x && x.course, x && x.courseCode, 'history')));
        return ok({ names: Object.values(m).map(o => ({ name: o.name, code: o.code, n: o.n, users: Object.keys(o.users), src: Object.keys(o.src) })).sort((a, b) => b.n - a.n) });
      }
      const from = (Array.isArray(b.from) ? b.from : []).map(x => String(x)).filter(Boolean), to = String(b.to || '').trim(), code = String(b.code || '').trim();
      if (!from.length || !to) return bad(400, 'from-to');
      const hit = x => x && from.includes(String(x.course || ''));
      const fix = x => { x.course = to; if (code) x.courseCode = code; return x; };
      let nr = 0, nh = 0; const now = Date.now();
      for (const r of R) if (hit(r.data)) { nr++; if (!b.dry) await sql`update gs_rounds set data = ${JSON.stringify(fix(r.data))}::jsonb, upd = ${now} where username = ${r.username} and id = ${r.id}`; }
      for (const h of H) { const a = Array.isArray(h.rounds) ? h.rounds : []; const k = a.filter(hit).length; if (!k) continue; nh += k; if (!b.dry) { a.forEach(x => { if (hit(x)) fix(x); }); await sql`update gs_history set rounds = ${JSON.stringify(a)}::jsonb, upd = ${now} where username = ${h.username}`; } }
      if (!b.dry) await sql`insert into gs_audit (at, admin, target, what) values (${now}, ${me}, ${'*'}, ${'course rename: ' + from.join(' / ') + ' -> ' + to + (code ? ' (' + code + ')' : '')})`;
      return ok({ dry: !!b.dry, logged: nr, history: nh });
    }
    if (action === 'gcRun' || action === 'gcStatus' || action === 'gcList' || action === 'gcFill' || action === 'gcImport' || action === 'gcIndex' || action === 'gcCap' || action === 'gcWorld') {   // admin: check our courses against GolfCore, and list what we lack
      if (me !== L.ADMIN) return bad(403, 'admin');
      const GC = require('./_golfcore');
      if (action === 'gcRun') return ok({ run: await GC.run(sql, 45000) });
      if (action === 'gcFill') return ok({ fill: await GC.fill(sql) });
      if (action === 'gcImport') { const cl = Array.isArray(b.countries) ? b.countries.map(c => String(c).toLowerCase()).filter(c => /^[a-z]{2}$/.test(c)).slice(0, 80) : null;
        return ok({ run: await GC.importMissing(sql, 45000, !!b.reset, cl && cl.length ? cl : (['europe', 'oceania'].includes(b.scope) ? b.scope : '')) }); }
      if (action === 'gcIndex') return ok({ run: await GC.indexAll(sql, 45000) });
      if (action === 'gcCap') { const n = Math.max(0, Math.min(200000, parseInt(b.cap, 10) || 0)); await sql`insert into gs_settings (k, v) values ('gc_cap', ${String(n)}) on conflict (k) do update set v = excluded.v`; return ok({ cap: n }); }
      if (action === 'gcWorld') return ok({ budget: await GC.budget(sql, GC.key()), countries: await sql`select country, count(*)::int as total, (count(*) filter (where (d->'coverage'->>'scorecard') = 'true'))::int as cards, (count(*) filter (where (d->'coverage'->>'scorecard') = 'true' and not exists (select 1 from gs_gc_detail x where x.slug = gs_gc_index.slug)))::int as todo from gs_gc_index group by 1 order by 2 desc` });
      if (action === 'gcList') return ok({ rows: await GC.list(sql, b.what, b.country, b.limit) });
      return ok(Object.assign({ ready: !!GC.key() }, await GC.status(sql)));
    }
    if (action === 'xcRun' || action === 'xcStatus' || action === 'xcList') {   // admin: the GolfCore imports read against GolfCourseAPI
      if (me !== L.ADMIN) return bad(403, 'admin');
      const XC = require('./_xcheck');
      if (action === 'xcRun') { const key = require('./cron-courses').keyOf(); if (!key) return bad(503, 'no-key'); return ok({ run: await XC.run(sql, key, 45000) }); }
      if (action === 'xcList') return ok({ rows: await XC.list(sql, b.what, b.limit) });
      return ok(await XC.status(sql));
    }
    if (action === 'courseDelete') {   // admin removes a course added to the shared database (a built-in course with the same code comes back)
      if (me !== L.ADMIN) return bad(403, 'admin');
      await sql`delete from gs_courses where code = ${String(b.code || '').toUpperCase().slice(0, 8)}`;
      return ok();
    }

    /* ---- course lookup on demand: a player searches for a course we do not have; it is fetched once, saved for everyone, marked unverified ---- */
    if (action === 'courseFind' || action === 'courseAdopt') {
      const key = String(process.env.GOLFCOURSEAPI_KEY || process.env.GOLF_COURSE_API_KEY || '').trim().replace(/^["']|["']$/g, '').replace(/^(Bearer|Key)\s+/i, '').trim();
      if (!key) return bad(503, 'unavailable');
      const day = new Date().toISOString().slice(0, 10), CAP = me === L.ADMIN ? 500 : 15;   // per-player daily cap
      const used = await sql`select n from gs_lookups where username = ${me} and day = ${day}`;
      if (used.length && used[0].n >= CAP) return bad(429, 'daily-limit');
      await sql`insert into gs_lookups (username, day, n) values (${me}, ${day}, 1) on conflict (username, day) do update set n = gs_lookups.n + 1`;
      const tidy = x => String(x || '').replace(/\t/g, ' ').replace(/^\s*\d{1,4}\s+/, '').replace(/\s+/g, ' ').trim();
      const fullName = (club, course) => { club = tidy(club); let v = tidy(course); if (v.toLowerCase().indexOf(club.toLowerCase()) === 0) v = v.slice(club.length); v = v.replace(/^[\s\-–(]+/, '').replace(/\)\s*$/, '').trim(); return (v ? club + ' — ' + v : club).slice(0, 60); };
      const get = async url => { const r = await fetch(url, { headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' } }); const j = await r.json().catch(() => ({})); return { ok: r.ok, j }; };
      if (action === 'courseFind') {
        const q = String(b.q || '').trim().slice(0, 80);
        if (q.length < 3) return ok({ results: [] });
        const r = await get('https://api.golfcourseapi.com/v1/search?search_query=' + encodeURIComponent(q));
        if (!r.ok) return bad(502, 'unavailable');
        return ok({ results: (r.j.courses || []).slice(0, 12).map(c => ({ id: c.id, name: fullName(c.club_name, c.course_name), where: [c.location && c.location.city, c.location && c.location.country].filter(Boolean).join(', ') })) });
      }
      const R = await CI.adopt(sql, get, b.id, me, fullName);
      if (R.error) return bad(502, R.error);
      return ok(R);
    }

    /* ---- players help complete and verify courses: stroke index, "matches my scorecard", corrections ---- */
    const okSI = a => Array.isArray(a) && a.length === 18 && a.every(x => Number.isInteger(+x) && +x >= 1 && +x <= 18) && new Set(a.map(Number)).size === 18;
    const loadCourse = async code => { const r = await sql`select data from gs_courses where code = ${code}`; return r.length ? (typeof r[0].data === 'string' ? JSON.parse(r[0].data) : r[0].data) : null; };
    const saveCourse = async (code, d) => { await sql`update gs_courses set data = ${JSON.stringify(d)}, upd = ${Date.now()} where code = ${code}`; };
    if (action === 'courseFix') {
      const code = String(b.code || '').toUpperCase().slice(0, 8);
      const d = await loadCourse(code);
      if (!d) return bad(404, 'no-course');
      const hcp = okSI(b.hcp) ? b.hcp.map(Number) : null;
      const confirms = !!b.confirms, note = String(b.note || '').trim().slice(0, 600);
      if (!hcp && !confirms && !note) return bad(400, 'empty');
      const photos = (Array.isArray(b.photos) ? b.photos : []).filter(x => typeof x === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(x) && x.length < 900000).slice(0, 2);
      await sql`delete from gs_course_fixes where code = ${code} and username = ${me} and status = 'pending'`;   // one open contribution per player per course
      const id = 'f' + L.crypto.randomBytes(6).toString('hex');
      await sql`insert into gs_course_fixes (id, code, username, hcp, confirms, note, photos) values (${id}, ${code}, ${me}, ${hcp ? JSON.stringify(hcp) : null}, ${confirms}, ${note}, ${JSON.stringify(photos)})`;
      // a missing stroke index applies at once (the course stays unverified, and the request stays in the admin's list to confirm);
      // every other correction waits for the admin
      if (hcp && d.noSI) { d.hcp = hcp; delete d.noSI; d.siBy = me; await saveCourse(code, d); return ok({ applied: true }); }
      return ok({ pending: true });
    }
    if (action === 'courseFixes') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const rows = await sql`select f.id, f.code, f.username, p.display, f.hcp, f.confirms, f.note, f.photos, f.status, f.created from gs_course_fixes f left join gs_profiles p on p.username = f.username where f.status = 'pending' order by f.created desc`;
      const pj = x => typeof x === 'string' ? JSON.parse(x) : x;
      return ok({ fixes: rows.map(r => Object.assign({}, r, { hcp: pj(r.hcp), photos: pj(r.photos) || [] })) });
    }
    if (action === 'courseFixDecide') {   // admin: accept (apply the stroke index and mark the course verified) or dismiss
      if (me !== L.ADMIN) return bad(403, 'admin');
      const r = await sql`select code, hcp from gs_course_fixes where id = ${String(b.id || '')}`;
      if (!r.length) return bad(404, 'no-fix');
      if (b.accept) {
        const d = await loadCourse(r[0].code), h = typeof r[0].hcp === 'string' ? JSON.parse(r[0].hcp) : r[0].hcp;
        if (d) { if (okSI(h)) { d.hcp = h; delete d.noSI; } if (!d.noSI && b.verify !== false) { delete d.unverified; d.verifiedBy = 'admin'; } await saveCourse(r[0].code, d); }
      }
      await sql`update gs_course_fixes set status = ${b.accept ? 'applied' : 'dismissed'} where id = ${String(b.id)}`;
      return ok();
    }

    /* ---- GolfCourseAPI lookup (admin only; key stays on the server; one course at a time, never bulk) ---- */
    if (action === 'gcaSearch' || action === 'gcaCourse') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const key = String(process.env.GOLFCOURSEAPI_KEY || process.env.GOLF_COURSE_API_KEY || '').trim().replace(/^["']|["']$/g, '').replace(/^(Bearer|Key)\s+/i, '').trim();   // tolerate a pasted prefix, quotes or spaces
      if (!key) return bad(503, 'no-gca-key');
      const url = action === 'gcaSearch'
        ? 'https://api.golfcourseapi.com/v1/search?search_query=' + encodeURIComponent(String(b.q || '').slice(0, 80))
        : 'https://api.golfcourseapi.com/v1/courses/' + encodeURIComponent(String(b.id || '').replace(/[^0-9a-zA-Z_-]/g, ''));
      let r = await fetch(url, { headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' } });
      if (r.status === 401) r = await fetch(url, { headers: { Authorization: 'Key ' + key, Accept: 'application/json' } });   // legacy format, in case
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(502).json({ error: 'gca', status: r.status, message: ((j && (j.message || j.error)) || '') + (r.status === 401 ? ' [key in Vercel: ' + key.length + ' characters, starts "' + key.slice(0, 2) + '", ends "' + key.slice(-2) + '"' + (/[^A-Za-z0-9]/.test(key) ? ', contains a space or symbol' : '') + ']' : '') });
      const loc = c => [c.location && c.location.city, c.location && c.location.state, c.location && c.location.country].filter(Boolean).join(', ');
      if (action === 'gcaSearch') return ok({ total: (j.courses || []).length, usa: (j.courses || []).filter(c => /united states|^usa?$/i.test((c.location && c.location.country) || '')).length, results: (j.courses || []).slice(0, 20).map(c => ({ id: c.id, club: c.club_name, course: c.course_name, where: loc(c) })) });
      const c = j.course || j;
      const teeList = [].concat((c.tees && c.tees.male) || [], (c.tees && c.tees.female) || []);
      return ok({ course: { id: c.id, club: c.club_name, course: c.course_name, where: loc(c), tees: teeList.map(t => ({ name: t.tee_name, cr: t.course_rating, slope: t.slope_rating, par: t.par_total, holes: (t.holes || []).map(h => ({ par: h.par, yds: h.yardage, si: h.handicap })) })) } });
    }

    /* ---- course requests: players ask for their course; the admin checks the scorecard and adds it ---- */
    if (action === 'courseRequest') {
      const name = String(b.name || '').trim().slice(0, 120), city = String(b.city || '').trim().slice(0, 80);
      if (name.length < 3) return bad(400, 'name');
      const photos = (Array.isArray(b.photos) ? b.photos : []).filter(x => typeof x === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(x) && x.length < 900000).slice(0, 3);
      const open = await sql`select count(*)::int as n from gs_course_requests where username = ${me} and status = 'requested'`;
      if (open[0].n >= 5) return bad(400, 'too-many');
      const id = 'c' + L.crypto.randomBytes(6).toString('hex');
      await sql`insert into gs_course_requests (id, username, name, city, tees, note, photos) values (${id}, ${me}, ${name}, ${city}, ${String(b.tees || '').slice(0, 120)}, ${String(b.note || '').slice(0, 600)}, ${JSON.stringify(photos)})`;
      return ok({ id });
    }
    if (action === 'myCourseRequests') {
      const rows = await sql`select id, name, city, status, created from gs_course_requests where username = ${me} order by created desc`;
      return ok({ requests: rows });
    }
    if (action === 'courseRequests') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const rows = await sql`select r.id, r.username, p.display, r.name, r.city, r.tees, r.note, r.photos, r.status, r.created from gs_course_requests r left join gs_profiles p on p.username = r.username order by (r.status = 'requested') desc, r.created desc`;
      return ok({ requests: rows.map(r => Object.assign({}, r, { photos: typeof r.photos === 'string' ? JSON.parse(r.photos) : (r.photos || []) })) });
    }
    if (action === 'courseRequestStatus') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const st = ['requested', 'added', 'rejected'].includes(b.status) ? b.status : 'requested';
      await sql`update gs_course_requests set status = ${st}, done = ${st === 'requested' ? null : new Date().toISOString()} where id = ${String(b.id || '')}`;
      return ok();
    }
    if (action === 'courseSave') {   // admin adds or edits a course in the shared database
      if (me !== L.ADMIN) return bad(403, 'admin');
      const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const c = b.course || {};
      const okArr = (a, lo, hi) => Array.isArray(a) && a.length === 18 && a.every(x => Number.isFinite(+x) && +x >= lo && +x <= hi);
      const cl0 = x => String(x || '').replace(/[<>"]/g, '').trim().slice(0, 40);
      if (c.empty) {   // placeholder: a club we know exists but have no card data for; players send the scorecard
        if (code.length < 2 || String(c.name || '').trim().length < 3) return bad(400, 'bad-course');
        const ex0 = await sql`select code from gs_courses where code = ${code}`;
        if (ex0.length && !b.edit) return res.status(409).json({ error: 'exists', code });
        const stub = { name: String(c.name).trim().slice(0, 60), empty: true, unverified: true, loc: c.loc && typeof c.loc === 'object' ? { country: cl0(c.loc.country), state: cl0(c.loc.state), city: cl0(c.loc.city) } : undefined };
        await sql`insert into gs_courses (code, data, upd) values (${code}, ${JSON.stringify(stub)}, ${Date.now()}) on conflict (code) do update set data = excluded.data, upd = excluded.upd`;
        return ok({ code });
      }
      const noSI = !!c.noSI;   // imported without a stroke index: net par stays off for this course until it is entered
      if (code.length < 2 || String(c.name || '').trim().length < 3 || !okArr(c.par, 3, 6) || (!noSI && (!okArr(c.hcp, 1, 18) || new Set(c.hcp.map(Number)).size !== 18))) return bad(400, 'bad-course');
      const tees = {};
      Object.keys(c.tees || {}).slice(0, 8).forEach(k => { const t = c.tees[k] || {}; const key = String(k).replace(/[^A-Za-zÀ-ÿ0-9 ]/g, '').slice(0, 20);
        if (key && okArr(t.yds, 40, 800) && Number.isFinite(+t.cr) && Number.isFinite(+t.slope)) tees[key] = { label: String(t.label || key).slice(0, 40), cr: +t.cr, slope: +t.slope, est: false, yds: t.yds.map(Number) }; });
      if (!Object.keys(tees).length) return bad(400, 'no-tees');
      // never create a second copy: a new course may not reuse a code, or the name of a course already added
      const nk = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !['golf', 'club', 'de', 'del', 'el', 'la', 'los', 'las', 'country', 'the', 'gc', 'cc', 'course', 'y', 'and'].includes(w)).sort().join(' ');
      if (!b.edit) {
        const all = await sql`select code, data from gs_courses`;
        const pd = r => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data);
        const stubs = all.filter(r => pd(r).empty && nk(pd(r).name) === nk(c.name));
        for (const st of stubs) await sql`delete from gs_courses where code = ${st.code}`;   // real data replaces the placeholder
        const hit = all.find(r => !pd(r).empty && (r.code === code || nk(pd(r).name) === nk(c.name)));
        if (hit && !b.force) return res.status(409).json({ error: 'exists', code: hit.code });
      }
      const cl = x => String(x || '').replace(/[<>"]/g, '').trim().slice(0, 40);
      const loc = c.loc && typeof c.loc === 'object' ? { country: cl(c.loc.country), state: cl(c.loc.state), city: cl(c.loc.city) } : undefined;
      const data = { name: String(c.name).trim().slice(0, 60), loc, unverified: !!c.unverified, noSI: noSI || undefined, abbr: code, pins: (c.pins && typeof c.pins === 'object') ? Object.fromEntries(['F', 'M', 'B'].filter(k => ['red', 'white', 'blue', 'yellow'].includes(c.pins[k])).map(k => [k, c.pins[k]])) : {}, pinsOk: !!c.pinsOk, par: c.par.map(Number), hcp: noSI ? c.par.map(() => 0) : c.hcp.map(Number), tees };
      await sql`insert into gs_courses (code, data, upd) values (${code}, ${JSON.stringify(data)}, ${Date.now()}) on conflict (code) do update set data = excluded.data, upd = excluded.upd`;
      return ok({ code });
    }

    /* ---- My bag from a Garmin export (parsed in the browser; only the summary is stored) — Lite and Pro ---- */
    if (action === 'bagGet') {
      const r = await sql`select data, upd from gs_bags where username = ${me}`;
      if (!r.length) return ok({ bag: null });
      const upd = Number(r[0].upd);
      return ok(upd > Number(b.have || 0) ? { bag: r[0].data, upd } : { upd, same: true });
    }
    if (action === 'bagSet') {
      if (needLite()) return bad(403, 'plan');
      const data = b.bag;
      if (!data || typeof data !== 'object' || !Array.isArray(data.clubs)) return bad(400, 'bad-bag');
      if (JSON.stringify(data).length > 3e6) return bad(413, 'too-big');
      const upd = Date.now();
      await sql`insert into gs_bags (username, data, upd) values (${me}, ${JSON.stringify(data)}, ${upd}) on conflict (username) do update set data = excluded.data, upd = excluded.upd`;
      return ok({ upd });
    }
    if (action === 'bagClear') {
      await sql`delete from gs_bags where username = ${me}`;
      await sql`delete from gs_keys where username = ${me}`;
      await sql`delete from gs_tasks where username = ${me}`;
      await sql`delete from gs_course_requests where username = ${me}`;
      await sql`delete from gs_course_fixes where username = ${me}`;
      return ok();
    }

    /* ---- your data: download everything / delete the account ---- */
    if (action === 'export') {
      const user = (await sql`select username, created from gs_users where username = ${me}`)[0] || { username: me };
      const profile = (await sql`select display, findable, professor, prof_status, plan, about from gs_profiles where username = ${me}`)[0] || null;
      const rounds = await sql`select id, data, upd from gs_rounds where username = ${me} and deleted = false order by id`;
      const following = await sql`select followee as username from gs_follows where follower = ${me}`;
      const followers = await sql`select follower as username from gs_follows where followee = ${me}`;
      const team = await sql`select m.code, m.joined, t.owner, t.paid from gs_team_members m join gs_teams t on t.code = m.code where m.username = ${me}`;
      const review = await sql`select contact, note, status, recommendation, requested, done from gs_reviews where username = ${me}`;
      const signIns = await sql`select provider, email, created from gs_identities where username = ${me}`;
      const bag = await sql`select data, upd from gs_bags where username = ${me}`;
      const tasks = await sql`select id, coach, kind, title, detail, due, target, log, status, created from gs_tasks where username = ${me}`;
      return ok({ exported: new Date().toISOString(), app: 'Golfimbul', account: user, profile, plan: myPlan, signIns, following, followers, team: team[0] || null, review: review[0] || null, garminBag: bag.length ? bag[0].data : null, homework: tasks, rounds: rounds.map(r => Object.assign({ id: r.id, updated: Number(r.upd) }, { data: r.data })) });
    }
    if (action === 'deleteAccount') {
      if (L.isImp(req)) return bad(403, 'not-while-helping');   // only the golfer deletes their own account
      if (String(b.confirm || '') !== 'DELETE') return bad(400, 'confirm');
      if (me === L.ADMIN) return bad(403, 'admin-account');
      /* a paying golfer stops paying: an active subscription is cancelled with its provider before anything is deleted (the billing records stay, as the law asks) */
      try {
        const sub = (await sql`select id, status from gs_subs where username = ${me} order by upd desc limit 1`)[0];
        if (sub && sub.status === 'authorized') {
          if (/^pdl:/.test(sub.id)) await require('./_paddle').cancelAtEnd(sub.id.slice(4));
          else { const MP = require('./_mp'); if (MP.ready()) await MP.cancel(sub.id); }
          await sql`update gs_subs set status = 'cancelled', upd = ${Date.now()} where id = ${sub.id}`;
        }
      } catch (e) { return bad(502, 'sub-cancel-failed'); }   // never delete the account while the card keeps being charged
      await sql`delete from gs_rounds where username = ${me}`;
      await sql`delete from gs_history where username = ${me}`; await sql`delete from gs_usage where username = ${me}`; await sql`delete from gs_settings where k = ${'terms:' + me}`;
      await sql`delete from gs_follows where follower = ${me} or followee = ${me}`;
      await sql`update gs_profiles set professor = null, prof_status = null where professor = ${me}`;
      const own = await sql`select code from gs_teams where owner = ${me}`;
      for (const t of own) { await sql`delete from gs_team_members where code = ${t.code}`; await sql`delete from gs_teams where code = ${t.code}`; }
      await sql`delete from gs_team_members where username = ${me}`;
      await sql`delete from gs_reviews where username = ${me}`;
      await sql`delete from gs_bags where username = ${me}`;
      await sql`delete from gs_identities where username = ${me}`;
      await sql`delete from gs_profiles where username = ${me}`;
      /* everything else that carried the golfer's name: public share links, rounds in progress and their backups, AI keys, homework, daily counters, password resets */
      await sql`delete from gs_shares where username = ${me}`;
      await sql`delete from gs_drafts where username = ${me}`; await sql`delete from gs_draft_dead where username = ${me}`; await sql`delete from gs_draft_bak where username = ${me}`;
      await sql`delete from gs_keys where username = ${me}`;
      await sql`delete from gs_tasks where username = ${me}`;
      await sql`delete from gs_lookups where username = ${me}`; await sql`delete from gs_scans where username = ${me}`;
      try { await sql`delete from gs_resets where username = ${me}`; } catch (e) {}   // the table only exists once someone asked for a reset
      await sql`delete from gs_settings where right(k, ${me.length + 1}) = ${':' + me}`;   // exact suffix: '_' in a username would be a wildcard in LIKE
      /* course data they sent stays for everyone, without their name */
      await sql`update gs_course_requests set username = 'deleted' where username = ${me}`;
      await sql`update gs_course_fixes set username = 'deleted' where username = ${me}`;
      /* the username is locked, never freed: a sign-in token still on an old phone (valid for months) must not open a stranger's new account with the same name */
      const salt = L.crypto.randomBytes(16).toString('hex');
      await sql`update gs_users set salt = ${salt}, hash = ${L.hashPass(L.crypto.randomBytes(24).toString('hex'), salt)}, must_change = false, gone = true where username = ${me}`;
      return ok({ deleted: true });
    }

    if (action === 'adminResetPass') {   // forgotten password: back to "password = username", forced change on next sign-in
      if (me !== L.ADMIN) return bad(403, 'admin');
      if (!L.validUser(target) || target === L.ADMIN) return bad(400, 'bad-user');
      const u = await sql`select gone from gs_users where username = ${target}`;
      if (!u.length || u[0].gone) return bad(404, 'no-user');
      const salt = L.crypto.randomBytes(16).toString('hex');
      await sql`update gs_users set salt = ${salt}, hash = ${L.hashPass(target, salt)}, must_change = true where username = ${target}`;
      return ok();
    }

    if (action === 'setInvite') {
      if (me !== L.ADMIN) return bad(403, 'admin');
      const code = String(b.code || '').trim().slice(0, 40);
      await sql`insert into gs_settings (k, v) values ('invite', ${code}) on conflict (k) do update set v = excluded.v`;
      return ok({ invite: code });
    }

    return bad(400, 'action');
  } catch (e) { return L.fail(res, e); }
};
