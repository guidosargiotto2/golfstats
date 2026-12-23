/* Checks on the forecast (forecast.js). Run:  node design/test_forecast.js
   From the golfer's own hole scores by par over the last 20 full rounds, a Monte Carlo of 2000 rounds on the course's
   pars: expected score, the 10–90% band, the odds of breaking 80/90/100, and the floor (the worst 12 of 20 rounds). */
const K = require('../forecast.js');
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (d === undefined ? '' : '  -> ' + JSON.stringify(d))); } };
const rng = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const PARS = [4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5];   /* par 72 */
/* a bogey golfer: par 3s +1.1, par 4s +1.0, par 5s +0.9 on average, a double now and then */
function rounds(n, seed, shift) { const r = rng(seed), out = []; shift = shift || 0;
  for (let k = 0; k < n; k++) { const hp = PARS.slice(), hs = hp.map(p => { const u = r(); const d = u < 0.05 ? -1 : u < 0.3 ? 0 : u < 0.7 ? 1 : u < 0.92 ? 2 : 3; return p + d + shift; });
    out.push({ date: '2026-' + String(1 + (k % 12)).padStart(2, '0') + '-' + String(1 + Math.floor(k / 12)).padStart(2, '0'), hp, hs }); } return out; }
const R = rounds(20, 5), F = K.forecast(R, PARS, 11);

console.log('\nThe forecast');
check('expected score near the golfer\'s mean', F && Math.abs(F.expected - R.reduce((s, r) => s + r.hs.reduce((a, b) => a + b, 0), 0) / 20) < 2, F && F.expected);
check('a 10–90% band around it, 6 to 14 strokes wide', F.p10 < F.expected && F.p90 > F.expected && F.p90 - F.p10 >= 6 && F.p90 - F.p10 <= 14, [F.p10, F.expected, F.p90]);
check('odds of breaking 90 between 20% and 80% for a bogey golfer', F.pBreak[90] > 0.2 && F.pBreak[90] < 0.8, F.pBreak);
check('odds of breaking 100 near certain, of breaking 80 near zero', F.pBreak[100] > 0.95 && F.pBreak[80] < 0.05, F.pBreak);
check('the floor is the score beaten 8 times in 10: the 80th percentile of the played-out rounds, between the median and the top of the band', F.floor >= F.p50 && F.floor <= F.p90 && F.floor === F.q80, [F.p50, F.floor, F.p90]);
check('not provisional at 20 rounds; provisional under 12', !F.prov && K.forecast(rounds(8, 5), PARS, 11).prov === true);
check('built on 20 rounds, by par', F.n === 20 && F.byPar[3].n >= 60 && F.byPar[4].n >= 180 && F.byPar[5].n >= 60, [F.n, F.byPar]);
check('the same seed gives the same answer', K.forecast(R, PARS, 11).expected === F.expected);

console.log('\nIt follows the golfer');
const G = K.forecast(rounds(20, 5, -1), PARS, 11);
check('a golfer a stroke a hole better expects about 18 less', Math.abs((F.expected - G.expected) - 18) < 3, [F.expected, G.expected]);
check('a different course par shifts it', K.forecast(R, PARS.map(p => p === 5 ? 4 : p), 11).expected < F.expected - 2);

console.log('\nGood days and bad days');
/* the same holes, but shuffled so that whole rounds are good or bad: the per-hole mix is identical, the round totals swing far more */
function daily(n, seed, swing) { const base = rounds(n, seed), r = rng(seed + 99); return base.map(k => { const d = Math.round(swing * (r() * 2 - 1)); return { date: k.date, hp: k.hp, hs: k.hs.map((s, i) => i < Math.abs(d) ? s + Math.sign(d) : s) }; }); }
const Q = K.forecast(daily(20, 5, 0), PARS, 11), W = K.forecast(daily(20, 5, 10), PARS, 11);
check('a golfer whose rounds swing from day to day gets a wider band', (W.p90 - W.p10) > (Q.p90 - Q.p10) + 1, [[Q.p10, Q.p90], [W.p10, W.p90], W.day]);
check('the day effect is reported, in strokes, and is zero when the holes explain the swing', W.day > 1 && Q.day < 1.5, [Q.day, W.day]);

console.log('\nToo little, or bad input');
check('under 5 full rounds: no forecast, says how many are missing', K.forecast(rounds(3, 1), PARS, 11).need === 2);
check('nine-hole rounds and rounds with gaps do not count', K.forecast(rounds(6, 1).map((r, i) => i < 3 ? { date: r.date, hp: r.hp.slice(0, 9), hs: r.hs.slice(0, 9) } : r), PARS, 11).need === 2);
check('only the last 20 are used', K.forecast(rounds(40, 2), PARS, 11).n === 20);
check('malformed rounds do not throw', [null, {}, { hp: 'x' }, { hp: [4], hs: [null] }].every(r => { try { K.forecast([r], PARS, 11); return true; } catch (e) { return false; } }));
check('no pars: no forecast', K.forecast(R, null, 11) == null);

console.log('\nThe words');
const es = K.say(F, 'es'), en = K.say(F, 'en');
check('says expected, band and odds of the next barrier, in Spanish', /esperado|esper/i.test(es) && new RegExp(String(F.p10)).test(es) && /90/.test(es), es);
check('and in English', /expect/i.test(en) && /90/.test(en), en);
check('the floor is worded as odds, never as a promise', /8 (in|de cada) 10/.test(en + es) && !/count on|contar/.test(en + es), [en, es]);
check('a provisional forecast says so', /provisional|provisorio/i.test(K.say(K.forecast(rounds(8, 5), PARS, 11), 'en')));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;
