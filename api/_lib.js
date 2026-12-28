// Shared helpers for the Round Ledger functions (not an endpoint: files starting with "_" are not routed).
const crypto = require('crypto');
const { Pool } = require('pg');

// Vercel/Neon may add a prefix to the variable names (e.g. STORAGE_DATABASE_URL), so look for any that fit.
function findUrl() {
  const e = process.env;
  const direct = e.APP_DATABASE_URL || e.DATABASE_URL || e.POSTGRES_URL || e.DATABASE_URL_UNPOOLED || e.POSTGRES_URL_NON_POOLING;
  if (direct) return direct;
  const keys = Object.keys(e).filter(k => /(DATABASE_URL|POSTGRES_URL)$/.test(k) && /^postgres(ql)?:\/\//.test(e[k] || ''));
  keys.sort((a, b) => a.length - b.length);
  if (keys.length) return e[keys[0]];
  const any = Object.keys(e).find(k => /^postgres(ql)?:\/\//.test(e[k] || '') && !/PRISMA/.test(k));
  return any ? e[any] : '';
}
const URL = findUrl();
// Names only (never values) of database-looking variables, to diagnose a missing connection.
const dbVarNames = () => Object.keys(process.env).filter(k => /(DATABASE|POSTGRES|NEON|PG(HOST|USER|DATABASE))/.test(k)).sort();
// The four original players: they claim their username on first sign-in, no invite code needed.
const LEGACY = { guido: 'Guido', manuel: 'Manuel', nicolas: 'Nicolas', diego: 'Diego', enrique: 'Enrique', mauricio: 'Mauricio', giuliano: 'Giuliano' };
/* test accounts: first login with password = username (then forced change), but they are normal new users — trial, plans, onboarding — not founders */
const TESTERS = { test1: 'Test One', test2: 'Test Two' };
/* golfers the founder invited by name: first login with password = username (then a forced change), then a normal new account — free month on Pro, onboarding */
const INVITED = { rodolfo: 'Rodolfo', segundo: 'Segundo', agustin: 'Agustín', manuelf: 'Manuel Ferrer', facundo: 'Facundo', tobias: 'Tobías', mateo: 'Mateo', benjamin: 'Benjamín', alejandro: 'Alejandro', jose: 'José', guillermo: 'Guillermo', francisco: 'Francisco' };
const FIRST = Object.assign({}, LEGACY, TESTERS, INVITED);
const ADMIN = 'guido';
/* the founder's own recovery, asked for by the founder: the sha256 of a one-time code that only the founder holds. It works through the ordinary ?reset= link,
   once, for the founder's account only, and only until the date below; the hash comes out of the build once used */
const FOUNDER_RECOVERY = { hash: '1fa8929c607345c0cffc747ce1de471e199543faa60432f5fdac251288ab50dc', until: 1798722328366 };

let sql = null, ready = null, pool = null;
function hasDb() { return !!URL; }
function dbUrl() { return URL; }   /* the address the app actually uses, after findUrl's order of preference */
/* any Postgres over the standard driver: works with Supabase's pooler and with a Neon connection string alike.
   One connection per serverless instance; SSL on everywhere but a local database. The sql() shape matches what the code uses: tagged template, .query, .transaction */
function db() {
  if (!URL) { const e = new Error('no-database'); e.code = 'NODB'; throw e; }
  if (!sql) {
    const local = /@(localhost|127\.0\.0\.1|\[::1\])[:\/]/.test(URL) || /\bsslmode=disable\b/.test(URL);
    pool = new Pool({ connectionString: URL, max: 10, idleTimeoutMillis: 10000, connectionTimeoutMillis: 15000, ssl: local ? false : { rejectUnauthorized: false } });
    pool.on('error', () => {});
    const run = (text, values) => pool.query(text, values).then(r => r.rows);
    sql = (strings, ...vals) => run(strings.reduce((acc, str, i) => acc + (i ? '$' + i : '') + str, ''), vals);
    sql.query = (q, v) => run(q, v);
    sql.transaction = (arr) => Promise.all(arr);
  }
  return sql;
}
async function init() {
  if (!ready) {
    const s = db();
    ready = (async () => {
      /* the tables are checked once per change of this function, not on every cold start: its own text is the version */
      let sig = '';
      try { sig = crypto.createHash('sha1').update(String(init)).digest('hex').slice(0, 16); const r = await s`select v from gs_settings where k = 'schema_sig'`; if (r.length && r[0].v === sig) return; } catch (e) {}
      await s`create table if not exists gs_users (username text primary key, salt text not null, hash text not null, created timestamptz default now())`;
      await s`alter table gs_users add column if not exists must_change boolean not null default false`;
      await s`alter table gs_users add column if not exists gone boolean not null default false`;
      await s`create table if not exists gs_rounds (username text not null, id text not null, data jsonb not null, upd bigint not null default 0, deleted boolean not null default false, primary key (username, id))`;
      await s`create table if not exists gs_profiles (username text primary key, display text not null, findable boolean not null default true, professor text, prof_status text)`;
      await s`alter table gs_profiles add column if not exists plan text`;
      await s`alter table gs_profiles add column if not exists coach boolean not null default false`;   /* a coach account: free, sees linked students */
      await s`alter table gs_profiles add column if not exists about jsonb`;
      await s`alter table gs_profiles add column if not exists prefs jsonb`;
      await s`alter table gs_profiles add column if not exists prefs_upd bigint not null default 0`;
      await s`alter table gs_profiles add column if not exists avatar text`;
      await s`create table if not exists gs_follows (follower text not null, followee text not null, primary key (follower, followee))`;
      await s`create table if not exists gs_settings (k text primary key, v text)`;
      await s`create table if not exists gs_teams (code text primary key, owner text not null, seats int not null default 4, paid boolean not null default false, created timestamptz default now())`;
      await s`alter table gs_teams add column if not exists plan text not null default 'lite'`;
      await s`create table if not exists gs_team_members (username text primary key, code text not null, joined timestamptz default now())`;
      await s`create table if not exists gs_reviews (username text primary key, contact text, note text, status text not null default 'requested', recommendation text, requested timestamptz default now(), done timestamptz)`;
      await s`create table if not exists gs_bags (username text primary key, data jsonb not null, upd bigint not null default 0)`;
      await s`create table if not exists gs_keys (id text primary key, username text not null, hash text not null unique, label text, created timestamptz default now(), last_used timestamptz)`;
      await s`create table if not exists gs_tasks (id text primary key, username text not null, coach text not null, kind text not null, title text not null, detail text, due text, target jsonb, log jsonb not null default '[]', status text not null default 'open', created timestamptz default now(), upd bigint not null default 0)`;
      await s`create table if not exists gs_course_requests (id text primary key, username text not null, name text not null, city text, tees text, note text, photos jsonb, status text not null default 'requested', created timestamptz default now(), done timestamptz)`;
      await s`create table if not exists gs_course_fixes (id text primary key, code text not null, username text not null, hcp jsonb, confirms boolean not null default false, note text, photos jsonb, status text not null default 'pending', created timestamptz default now())`;
      await s`create table if not exists gs_lookups (username text not null, day text not null, n int not null default 0, primary key (username, day))`;
      await s`create table if not exists gs_courses (code text primary key, data jsonb not null, upd bigint not null default 0)`;
      await s`create table if not exists gs_scans (username text not null, day text not null, n int not null default 0, primary key (username, day))`;   // scorecard photos read per player per day
      await s`create table if not exists gs_audit (at bigint not null, admin text not null, target text not null, what text not null)`;   // every time the founder opens a golfer's account
      await s`create table if not exists gs_usage (username text not null, day text not null, n int not null default 0, primary key (username, day))`;   // course-data reads per account per day
      await s`create table if not exists gs_errors (key text primary key, msg text not null, src text, line int, stack text, url text, ua text, users jsonb not null default '[]', n int not null default 1, first bigint not null, last bigint not null, done boolean not null default false)`;   // app and server errors, grouped
      await s`create table if not exists gs_withdrawals (code text primary key, username text, name text not null, email text not null, detail text, cancelled boolean not null default false, status text not null default 'new', created bigint not null)`;   // botón de arrepentimiento
      await s`create table if not exists gs_subs (id text primary key, username text not null, plan text not null, period text not null default 'month', status text not null, amount numeric, currency text, next_date bigint, paid_until bigint not null default 0, created bigint not null, upd bigint not null)`;   // Mercado Pago subscriptions
      await s`alter table gs_subs add column if not exists pause_until bigint`;   /* winter pause: billing stops until this date */
      await s`alter table gs_subs add column if not exists last_pause bigint`;
      await s`create table if not exists gs_shares (id text primary key, username text not null, data jsonb not null, created bigint not null)`;   // a round the golfer chose to share as a public link
      await s`create table if not exists gs_drafts (username text primary key, data jsonb not null, upd bigint not null default 0)`;   // the round in progress, so it survives a closed laptop or another device
      await s`create table if not exists gs_draft_dead (username text not null, rid text not null, at bigint not null, primary key (username, rid))`;   // rounds the player cancelled: no tab or device may bring them back
      await s`create table if not exists gs_draft_bak (username text not null, at bigint not null, data jsonb not null)`;   // rounds in progress that were replaced by a shorter copy or cancelled, kept 30 days
      await s`create table if not exists gs_history (username text primary key, rounds jsonb not null, src text, upd bigint not null default 0)`;
      await s`alter table gs_history add column if not exists extra jsonb`;   // a player's own bag and per-hole tendencies, kept with their history
      await s`create table if not exists gs_early (username text primary key, at bigint not null)`;   // the first golfers to log a shot-by-shot round: Pro free for six months from that day
      await s`create table if not exists gs_invites (username text primary key, display text not null, created timestamptz default now(), by text)`;   /* accounts the founder creates by name from the app: first sign-in with the username as password, then a forced change */
      await s`create table if not exists gs_identities (provider text not null, sub text not null, username text not null, email text, created timestamptz default now(), primary key (provider, sub))`;
      /* once only (the marker row and the update are one statement): Guido coaches, and he, Manuel, Nicolas and Diego are his accepted students.
         Whoever already has another coach keeps them, and a student dropped later is not brought back */
      await s`with once as (insert into gs_settings (k, v) values ('coach_guido_v1', 'done') on conflict (k) do nothing returning k)
        update gs_profiles set coach = (coach or username = 'guido'), professor = 'guido', prof_status = 'accepted'
        where username in ('guido', 'manuel', 'nicolas', 'diego') and (professor is null or professor = 'guido') and exists (select 1 from once)`;
      /* once only: Diego is a coach and Guido is his accepted student, so Diego sees Guido's rounds the way a coach does (asked 2026-12-24).
         Guido keeps his own coach account and his students */
      await s`with once as (insert into gs_settings (k, v) values ('coach_diego_v1', 'done') on conflict (k) do nothing returning k)
        update gs_profiles set coach = (coach or username = 'diego'), professor = case when username = 'guido' then 'diego' else professor end,
        prof_status = case when username = 'guido' then 'accepted' else prof_status end
        where username in ('diego', 'guido') and exists (select 1 from once)`;
      try { if (sig) await s`insert into gs_settings (k, v) values ('schema_sig', ${sig}) on conflict (k) do update set v = excluded.v`; } catch (e) {}
    })().catch(e => { ready = null; throw e; });
  }
  return ready;
}

// Plans: free | lite | plus | pro. The four founders default to pro; everyone else to free until a plan is set.
const planOf = (user, plan) => user === ADMIN ? 'pro' : (plan === 'free' || plan === 'lite' || plan === 'plus' || plan === 'pro') ? plan : (LEGACY[user] ? 'pro' : 'free');
// a member of a paid team gets the team's plan (Lite, Plus or Pro), if it is higher than their own
// Free Pro until the 8th shot-by-shot round: at least 30 days, at most 60. It also ends as soon as a plan is set for the player.
// The ask to pay comes right after the app has had enough rounds to show something real.
const SITE = (process.env.SITE_URL || 'https://golfimbul.com').replace(/\/$/, '');   // the public address: shared links, previews, emails
const TRIAL_DAYS = 30, TRIAL_MAX = 60, TRIAL_ROUNDS = 8;
async function shotRounds(sql, user) {   /* rounds logged shot by shot (they carry strokes gained); scorecard-only rounds and imports don't count */
  const r = await sql`select count(*)::int as n from gs_rounds where username = ${user} and deleted = false and coalesce(data->>'ott', '') <> '' and coalesce(data->>'src', '') <> 'template'`;
  return r[0].n || 0;
}
/* The first EARLY_MAX golfers (everyone but the founder's own account and test accounts) who log a shot-by-shot round get Pro free for EARLY_DAYS from the day the spot is taken.
   Spots are written once and never move: one statement fills whatever is still open, in order of first round. */
const EARLY_MAX = 30, EARLY_DAYS = 365;
async function earlySync(sql) {
  const skip = [ADMIN].concat(Object.keys(TESTERS));
  await sql`insert into gs_early (username, at)
    select q.username, ${Date.now()}::bigint from (
      select r.username, min(r.data->>'date') as d from gs_rounds r join gs_users u on u.username = r.username
      where r.deleted = false and coalesce(r.data->>'ott', '') <> '' and coalesce(r.data->>'src', '') <> 'template' and u.gone = false
        and not (r.username = any(${skip})) and not exists (select 1 from gs_early e where e.username = r.username)
      group by r.username order by d nulls last, r.username
      limit greatest(0, ${EARLY_MAX} - (select count(*) from gs_early))::int) q
    on conflict do nothing`;
}
async function earlyInfo(sql) { await earlySync(sql); const r = await sql`select count(*)::int as n from gs_early`; return { taken: Math.min(EARLY_MAX, r[0].n || 0), max: EARLY_MAX }; }
async function earlySpot(sql, user) { try { await earlySync(sql); const r = await sql`select at from gs_early where username = ${user}`; return r.length ? Number(r[0].at) : null; } catch (e) { return null; } }
async function trialState(sql, user, plan) {
  const rounds = await shotRounds(sql, user);
  const off = { on: false, rounds, need: TRIAL_ROUNDS, end: null };
  if (plan === 'free' || plan === 'lite' || plan === 'plus' || plan === 'pro') return off;      // a plan was decided: no trial
  if (user === ADMIN || LEGACY[user]) return off;                                // founders are simply Pro
  const es = await earlySpot(sql, user);
  if (es) { const eend = es + EARLY_DAYS * 864e5; return { on: Date.now() < eend, rounds, need: TRIAL_ROUNDS, end: eend, early: true }; }
  const cu = await sql`select created from gs_users where username = ${user}`;
  if (!cu.length || !cu[0].created) return off;
  const c = new Date(cu[0].created).getTime(), end = rounds >= TRIAL_ROUNDS ? c + TRIAL_DAYS * 864e5 : c + TRIAL_MAX * 864e5;
  return { on: Date.now() < end, rounds, need: TRIAL_ROUNDS, end };
}
async function inTrial(sql, user, plan) { return (await trialState(sql, user, plan)).on; }
async function effectivePlan(sql, user, plan) {
  const p = planOf(user, plan);
  if (p === 'pro') return p;
  if (await inTrial(sql, user, plan)) return 'pro';
  const t = await sql`select t.paid, t.plan from gs_team_members m join gs_teams t on t.code = m.code where m.username = ${user}`;
  const tp = (t.length && t[0].paid) ? (t[0].plan === 'pro' ? 'pro' : (t[0].plan === 'plus' ? 'plus' : 'lite')) : 'free';
  /* a Mercado Pago subscription: active, or cancelled but still inside the period already paid */
  let sp = 'free';
  try { const s = await sql`select plan, status, paid_until, pause_until from gs_subs where username = ${user} order by upd desc limit 1`;
    if (s.length && (s[0].status === 'authorized' || Number(s[0].paid_until) > Date.now()) && ['lite', 'plus', 'pro'].includes(s[0].plan)) sp = s[0].plan; 
    else if (s.length && Number(s[0].pause_until) > Date.now()) sp = 'lite';   /* paused for the winter: everything logged stays readable, charts included */ } catch (e) {}
  const best = [p, tp, sp].sort((a, b) => rank(b) - rank(a))[0];
  return best;
}
const rank = p => ({ free: 0, lite: 1, plus: 2, pro: 3 })[p] || 0;
const validUser = u => /^[a-z0-9_.]{3,20}$/.test(u);
/* the display name an account was created with, from the code lists or from gs_invites; null when the username was never created for anyone */
const firstName = async (sql, user) => { if (FIRST[user]) return FIRST[user]; try { const r = await sql`select display from gs_invites where username = ${user}`; return r.length ? r[0].display : null; } catch (e) { return null; } };

// Token = base64url("user.expiry.hmac"); the signing key is derived from the database URL, so no extra secret to configure.
const secret = () => crypto.createHash('sha256').update('gs-auth|' + URL).digest();
function sign(user) {
  const body = user + '|' + (Date.now() + 180 * 864e5);
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('hex');
  return Buffer.from(body + '|' + mac).toString('base64url');
}
/* a token the founder gets to open a golfer's account and help them set it up: short-lived, and signed differently so the server always knows it is not the golfer */
function signFor(user, minutes) {
  const body = user + '|' + (Date.now() + (minutes || 120) * 6e4);
  const mac = crypto.createHmac('sha256', secret()).update(body + '|imp').digest('hex');
  return Buffer.from(body + '|' + mac).toString('base64url');
}
function check(token) {
  try {
    const parts = Buffer.from(String(token || ''), 'base64url').toString().split('|');
    if (parts.length !== 3) return null;
    const [user, exp, mac] = parts;
    if (+exp < Date.now() || !validUser(user)) return null;
    const eq = w => mac.length === w.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(w));
    if (eq(crypto.createHmac('sha256', secret()).update(user + '|' + exp).digest('hex'))) return { user, imp: false };
    if (eq(crypto.createHmac('sha256', secret()).update(user + '|' + exp + '|imp').digest('hex'))) return { user, imp: true };
    return null;
  } catch (e) { return null; }
}
function verify(token) { const c = check(token); return c ? c.user : null; }
function isImp(req) { const c = check(String((req.headers && req.headers.authorization) || '').replace(/^Bearer\s+/i, '')); return !!(c && c.imp); }
// short-lived signed blobs (OAuth state)
function signBlob(obj, minutes) {
  const body = Buffer.from(JSON.stringify(Object.assign({}, obj, { exp: Date.now() + (minutes || 10) * 6e4 }))).toString('base64url');
  return body + '.' + crypto.createHmac('sha256', secret()).update('blob|' + body).digest('base64url');
}
function verifyBlob(str) {
  try {
    const [body, mac] = String(str || '').split('.');
    const want = crypto.createHmac('sha256', secret()).update('blob|' + body).digest('base64url');
    if (!mac || mac.length !== want.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
    const o = JSON.parse(Buffer.from(body, 'base64url').toString());
    return o.exp > Date.now() ? o : null;
  } catch (e) { return null; }
}
/* a value pasted into the host's settings can carry a stray space or newline: Google then answers invalid_client. Trimmed here */
const env = k => { const v = process.env[k]; return v == null ? v : String(v).trim(); };
const PROVIDERS = {
  google: { id: () => env('GOOGLE_CLIENT_ID'), secret: () => env('GOOGLE_CLIENT_SECRET'),
    auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid email profile' },
  microsoft: { id: () => env('MS_CLIENT_ID') || env('MICROSOFT_CLIENT_ID'), secret: () => env('MS_CLIENT_SECRET') || env('MICROSOFT_CLIENT_SECRET'),
    auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', scope: 'openid email profile' }
};
const providersOn = () => Object.keys(PROVIDERS).filter(k => PROVIDERS[k].id() && PROVIDERS[k].secret());
// a valid token is not enough once the account was deleted
async function alive(sql, user) { const r = await sql`select gone from gs_users where username = ${user}`; return !!(r.length && !r[0].gone); }
function auth(req) { return verify(String((req.headers && req.headers.authorization) || '').replace(/^Bearer\s+/i, '')); }
function hashPass(pass, salt) { return crypto.scryptSync(String(pass), salt, 32).toString('hex'); }
function safeEq(a, b) { return a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)); }
function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}
function fail(res, e) {
  if (e && e.code === 'NODB') return res.status(503).json({ error: 'no-database' });
  console.error(e);
  try {   /* every server error also goes to the founder's error list (Admin → Errors), grouped by message */
    const msg = String((e && e.message) || e).slice(0, 300), c = e && e.cause, stack = ((c ? 'cause: ' + String(c.code || '') + ' ' + String(c.message || c) + (c.hostname ? ' host ' + c.hostname : '') + '\n' : '') + String((e && e.stack) || '')).slice(0, 1500), now = Date.now();
    const key = crypto.createHash('sha1').update('server|' + msg).digest('hex').slice(0, 16);
    if (hasDb()) db()`insert into gs_errors (key, msg, src, line, stack, url, ua, users, n, first, last, done) values (${key}, ${msg}, 'server', 0, ${stack}, '', '', '[]'::jsonb, 1, ${now}, ${now}, false)
      on conflict (key) do update set n = gs_errors.n + 1, last = ${now}, stack = excluded.stack, done = false`.catch(() => {});
  } catch (x) {}
  return res.status(500).json({ error: 'server' });
}

/* students of a coach get 10% off any plan, as long as the coach has accepted them */
const COACH_OFF = 0.10;
async function coachDiscount(sql, user) {
  const r = await sql`select p.professor, c.display, coalesce(c.coach, false) as coach from gs_profiles p join gs_profiles c on c.username = p.professor where p.username = ${user} and p.prof_status = 'accepted'`;
  return r.length && r[0].coach ? { off: COACH_OFF, coach: r[0].professor, coachName: r[0].display } : null;
}
/* cloud region of the database (from its host name, nothing secret), to see how far it sits from the functions */
function dbRegion() { try { const m = String(URL).match(/@[^/]*?\.([a-z]{2}-[a-z]+-\d)\./); return m ? m[1] : ''; } catch (e) { return ''; } }
module.exports = { FOUNDER_RECOVERY, firstName, dbRegion, SITE, COACH_OFF, coachDiscount, signFor, isImp, TESTERS, INVITED, FIRST, alive, effectivePlan, inTrial, trialState, earlyInfo, EARLY_MAX, shotRounds, TRIAL_DAYS, TRIAL_MAX, TRIAL_ROUNDS, signBlob, verifyBlob, PROVIDERS, providersOn, planOf, rank, dbVarNames, LEGACY, ADMIN, hasDb, dbUrl, db, init, validUser, sign, verify, auth, hashPass, safeEq, body, fail, crypto };
