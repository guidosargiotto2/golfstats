/* Checks on the numbers Golfimbul shows. Run:  node design/test_stats.js
   The functions are read straight out of index.html, so the code that is tested is the code that ships.
   Each check states the expected value and where it comes from (arithmetic by hand, or the published chart constants). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

/* --- pull code out of the page --- */
function fnAt(i) {                       // text of the function that starts at index i (brace matching, strings and comments skipped)
  let j = SRC.indexOf('{', i), d = 0;
  for (; j < SRC.length; j++) {
    const c = SRC[j];
    if (c === '/' && SRC[j + 1] === '*') { j = SRC.indexOf('*/', j) + 1; continue; }
    if (c === '/' && SRC[j + 1] === '/' ) { j = SRC.indexOf('\n', j); continue; }
    if (c === "'" || c === '"' || c === '`') { const q = c; j++; while (SRC[j] !== q) { if (SRC[j] === '\\') j++; j++; } continue; }
    if (c === '{') d++; else if (c === '}') { d--; if (!d) return SRC.slice(i, j + 1); }
  }
  throw new Error('unbalanced function');
}
function fn(name, nth) { let i = -1; for (let k = 0; k <= (nth || 0); k++) { i = SRC.indexOf('\nfunction ' + name + '(', i + 1); if (i < 0) throw new Error('not found: ' + name + ' #' + k); } return fnAt(i + 1); }
function line(start, nth) { let i = -1; for (let k = 0; k <= (nth || 0); k++) { i = SRC.indexOf('\n' + start, i + 1); if (i < 0) throw new Error('not found: ' + start + ' #' + k); } return SRC.slice(i + 1, SRC.indexOf('\n', i + 1)); }

/* --- tiny test kit --- */
let pass = 0, fail = 0;
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1e-9 : tol);
function check(name, ok, detail) { if (ok) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (detail ? '  -> ' + detail : '')); } }
function section(t) { console.log('\n' + t); }

/* seeded random numbers, so the simulations give the same answer every run */
function rngSeed(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normal(r) { let u = 0, v = 0; while (!u) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/* ================= control charts ================= */
const chart = {};
vm.createContext(chart);
vm.runInContext('var window={};' + line('const mean=') + '\n' + fn('limitsOf') + '\n' + fn('rng') + '\n' + fn('spcAll') + '\n' + fn('noteSignals') + '\n' + fn('shiftIndex') +
  '\n' + fn('mk') + '\n' + fn('segLimits') + '\nthis.limitsOf=limitsOf;this.shiftIndex=shiftIndex;this.noteSignals=noteSignals;this.mean=mean;this.segLimits=segLimits;', chart);
const { limitsOf, shiftIndex } = chart;

section('Control chart constants (individuals chart, moving range of 2)');
check('2.66 is 3 / d2, with d2 = 1.128', near(3 / 1.128, 2.66, 0.001));
check('3.267 is D4 for a moving range of 2', /3\.267\*mrb/.test(fn('limitsOf')));

section('Limits, worked by hand');
{ // 10,12,11,13,12: mean 11.6; moving ranges 2,1,2,1 -> average 1.5; limits 11.6 +/- 2.66*1.5
  const L = limitsOf([10, 12, 11, 13, 12], true);
  check('average = 11.6', near(L.m, 11.6));
  check('average moving range = 1.5', near(L.mrb, 1.5));
  check('upper limit = 15.59', near(L.u, 15.59));
  check('lower limit = 7.61', near(L.l, 7.61));
  check('moving range limit = 4.9005', near(L.mrucl, 4.9005));
}
{ // counts cannot go below zero
  const L = limitsOf([0, 2, 0, 3, 1, 0, 2], true);
  check('a count never gets a lower limit under 0', L.l === 0);
}
{ // measured values with no unusual round: screening must change nothing
  const v = [72, 75, 73, 76, 74, 73, 75, 74, 76, 73], a = limitsOf(v, false), b = limitsOf(v, true);
  check('steady rounds: screened limits equal the plain ones', near(a.u, b.u) && near(a.l, b.l) && near(a.m, b.m));
}
{ // one freak round must not widen the limits that judge it
  const v = [74, 75, 73, 76, 74, 73, 75, 74, 76, 73, 95, 74, 75], plain = limitsOf(v, true), scr = limitsOf(v, false);
  check('a freak round is left out of its own limits', scr.u < plain.u && 95 > scr.u, 'screened upper ' + scr.u.toFixed(2) + ', plain ' + plain.u.toFixed(2));
  check('the other rounds stay inside', v.filter(x => x !== 95).every(x => x <= scr.u && x >= scr.l));
}

section('Signals');
{ // steady series: nothing to report
  const v = [74, 76, 73, 75, 74, 76, 75, 73, 74, 76, 75, 74, 73, 75, 76, 74, 75, 73, 76, 74];
  check('steady rounds give no signal', shiftIndex(v, 0, 1, v.length, false) === null);
}
{ // a round far outside
  const v = [74, 76, 73, 75, 74, 76, 75, 73, 74, 76, 75, 74, 73, 75, 76, 74, 75, 73, 76, 74, 90];
  const s = shiftIndex(v, 0, 1, v.length, false), S = chart.segLimits(v, false);
  check('one round beyond the limit is flagged, but does not start a new stage (a bad day is not a new game)', s === null && S.segs.length === 1 && S.r1.includes(21), JSON.stringify([s, S.segs.length, S.r1]));
}
{ // counts near one a round: the run rule works around the median, not the mean, or eight ordinary rounds of 1 or 2 read as a run
  const v = [0, 1, 2, 0, 1, 1, 0, 2, 1, 0, 1, 0, 2, 1, 1, 0, 1, 2, 0, 1, 1, 2, 1, 1, 2, 1, 1, 1];
  check('eight rounds at the median are not a run', shiftIndex(v, 0, 20, v.length, true) === null, JSON.stringify(shiftIndex(v, 0, 20, v.length, true)));
  const w = v.slice(0, 20).concat([2, 3, 2, 2, 3, 2, 2, 3]);
  check('eight rounds above the median are', (shiftIndex(w, 0, 20, w.length, true) || {}).type === 'run');
}
{ // 3 of 4 beyond 1.5 sigma used to open a stage: now only a run of 8 does, patterns are notes
  const base = [74, 76, 73, 75, 74, 76, 75, 73, 74, 76, 75, 74, 73, 75, 76, 74, 75, 73, 76, 74], v = base.concat([71, 71, 75, 71]);
  check('a zone pattern alone does not start a stage', shiftIndex(v, 0, 20, v.length, false) === null);
}
{ // eight in a row on the better side of the average
  const base = [74, 76, 73, 75, 74, 76, 75, 73, 74, 76, 75, 74, 73, 75, 76, 74, 75, 73, 76, 74], v = base.concat([74, 73, 74, 73, 74, 73, 74, 73]);
  const s = shiftIndex(v, 0, 20, v.length, false);
  check('eight in a row below the average is found, starting at the first of them', s && s.type === 'run' && s.at === 20, JSON.stringify(s));
}
{ // seven in a row is not enough
  const base = [74, 76, 73, 75, 74, 76, 75, 73, 74, 76, 75, 74, 73, 75, 76, 74, 75, 73, 76, 74], v = base.concat([74, 73, 74, 73, 74, 73, 74, 76]);
  const s = shiftIndex(v, 0, 20, v.length, false);
  check('seven in a row is not a signal', s === null, JSON.stringify(s));
}

section('How often the chart is wrong (10,000 simulated golfers, fixed seed)');
{
  const r = rngSeed(20261219); let falseAlarm = 0, caught = 0; const N = 10000;
  for (let k = 0; k < N; k++) {
    const steady = []; for (let i = 0; i < 28; i++) steady.push(80 + 3 * normal(r));
    if (shiftIndex(steady, 0, 20, steady.length, false)) falseAlarm++;          // 20 rounds set the limits, 8 more with no change
    const moved = steady.slice(0, 20); for (let i = 0; i < 12; i++) moved.push(80 - 6 + 3 * normal(r));   // then a real gain of 2 sigma
    if (shiftIndex(moved, 0, 20, moved.length, false)) caught++;
  }
  const fa = falseAlarm / N, hit = caught / N;
  console.log('  no change in 8 more rounds, yet a signal: ' + (fa * 100).toFixed(1) + '%');
  console.log('  a real 2-sigma gain, found within 12 rounds: ' + (hit * 100).toFixed(1) + '%');
  check('false alarms stay under 15%', fa < 0.15, (fa * 100).toFixed(1) + '%');
  check('a real 2-sigma change is found at least 85% of the time (89% measured once runs alone move the baseline; single points and zone patterns used to add 5 points of power and 25 points of false stages over 40 rounds, design/harness.js)', hit >= 0.85, (hit * 100).toFixed(1) + '%');
}

/* ================= strokes gained ================= */
function sgEngine(nth) { const c = {}; vm.createContext(c); vm.runInContext(line('const LG=', nth) + '\n' + line('const PT=', nth) + '\n' + line('const LIECOL=', nth) + '\n' + fn('flook', nth) + '\n' + fn('Estart', nth) + '\nthis.Estart=Estart;', c); return c.Estart; }
const E1 = sgEngine(0), E2 = sgEngine(1);

section('Strokes gained: expected strokes');
check('a putt of 8 ft takes 1.50 on average (holed half the time)', near(E1('putt', 8), 1.5, 0.02), String(E1('putt', 8)));
check('a tap-in takes exactly 1', E1('putt', 1) === 1);
{ let ok = true; for (let d = 1; d < 90; d++) if (E1('putt', d + 1) < E1('putt', d)) ok = false; check('a longer putt never takes fewer strokes', ok); }
{ let ok = true; for (let d = 30; d < 590; d += 10) if (E1('fw', d + 10) < E1('fw', d)) ok = false; check('a longer fairway shot never takes fewer strokes', ok); }
{ let ok = true; for (let d = 30; d <= 250; d += 10) { const f = E1('fw', d), r = E1('rough', d), s = E1('sand', d); if (!(r >= f) || !(s >= f)) ok = false; } check('rough and sand are never easier than the fairway from the same distance', ok); }
check('a 400-yard hole from the tee is close to 4 strokes', near(E1('tee', 400), 4, 0.1), String(E1('tee', 400)));
{ let ok = true; for (const lie of ['tee', 'fw', 'rough', 'sand', 'rec']) for (let d = 5; d <= 650; d += 5) { const v = E1(lie, d); if (!(typeof v === 'number' && isFinite(v) && v > 0)) ok = false; } check('every lie and distance gives a number (no gaps in the tables)', ok); }

section('Strokes gained: the arithmetic');
{ // par 4: tee 400, fairway 150, putt 20 ft, putt 2 ft, holed. The four shots must add up to expected-from-the-tee minus 4.
  const S = [['tee', 400], ['fw', 150], ['putt', 20], ['putt', 2]];
  let tot = 0; S.forEach((s, i) => { const nx = S[i + 1]; tot += E1(s[0], s[1]) - (nx ? E1(nx[0], nx[1]) : 0) - 1; });
  check('the shots of a hole add up to expected strokes minus strokes taken', near(tot, E1('tee', 400) - 4, 1e-9));
}
{ // a penalty stroke costs exactly one
  const a = E1('tee', 400) - E1('fw', 150) - 1, b = E1('tee', 400) - E1('fw', 150) - 1 - 1;
  check('a penalty stroke costs exactly one stroke', near(a - b, 1));
}

section('One engine, two copies');
{ let ok = true; for (const lie of ['tee', 'fw', 'rough', 'sand', 'rec', 'putt']) for (let d = 1; d <= 600; d += 7) if (E1(lie, d) !== E2(lie, d)) ok = false; check('Statistics and the logger compute the same expected strokes', ok); }

/* ================= on-target circle ================= */
section('On-target circle');
{
  const c = { B: 'scratch0' }; vm.createContext(c);
  vm.runInContext(line('var LVX=') + '\n' + SRC.slice(SRC.indexOf('\nvar LV_LEAVE={') + 1, SRC.indexOf('\nvar LV_BANDS=')) + '\n' + fn('lvScore') + '\n' + fn('lvInterp') + '\n' + fn('onTargetFt') + '\nfunction sgBase(){return B;}\nthis.onTargetFt=onTargetFt;', c);
  const at = (b, lie, d) => { c.B = b; return c.onTargetFt(lie, d); };
  check('PGA Tour pro, 150 yd fairway: 23 ft (the table value)', near(at('tour', 'fw', 150), 23, 0.01), String(at('tour', 'fw', 150)));
  check('a higher handicap always gets a bigger circle', ['tour', 'scratch0', 's80', 's85', 's90', 's95', 's100'].every((b, i, a) => !i || at(b, 'fw', 120) > at(a[i - 1], 'fw', 120)));
  { let ok = true; for (let d = 10; d < 260; d += 5) if (at('scratch0', 'fw', d + 5) < at('scratch0', 'fw', d)) ok = false; check('a longer shot never gets a smaller circle', ok); }
  check('a recovery shot has no circle', at('scratch0', 'rec', 120) === 0);
}

console.log('\nThe good side, with one-sided odds');
{ const c = {}; vm.createContext(c); vm.runInContext(fn('sideSigma') + '\n' + fn('tailOdds') + '\nthis.sideSigma=sideSigma;this.tailOdds=tailOdds;', c);
  const v = [80, 82, 79, 85, 81, 90, 78, 83, 80, 88, 79, 81, 84, 80, 77, 86], m = 82;
  check('the sigma of the good side comes from the rounds on that side only, and is smaller than the bad side\'s for a skewed metric', c.sideSigma(v, m, 76) < c.sideSigma(v, m, 90), [c.sideSigma(v, m, 76), c.sideSigma(v, m, 90)]);
  check('under four rounds on a side there is no one-sided sigma', c.sideSigma([80, 82, 79, 85, 81], 81, 70) === null);
  check('the one-sided odds of a z: 2 sigma is about 1 in 44, 1 sigma about 1 in 6, 3 sigma about 1 in 740', Math.abs(c.tailOdds(2) - 44) <= 1 && Math.abs(c.tailOdds(1) - 6) <= 1 && Math.abs(c.tailOdds(3) - 741) <= 5, [c.tailOdds(1), c.tailOdds(2), c.tailOdds(3)]);
  check('the report never calls a good day proof or luck', !/That was not luck|Eso no fue suerte|not bad luck: ask|no mala suerte: preg|harder to reach than|difícil de alcanzar que/.test(SRC));
  check('a 2-sigma day is worded as odds and asks for a repeat', /1-in-|1 en /.test(SRC) && /twice in a row|dos seguidas/.test(SRC));
}

console.log('\nThe par line: still in position for par after each shot');
{ const c = {}; vm.createContext(c);
  vm.runInContext('var window={__LANG:"en"};' + line('var PAR_INPLAY=') + '\n' + line('var PAR_NEAR=') + '\n' + fn('parStages') + '\n' + fn('parPassed') + '\n' + fn('parCollect') + '\nfunction shotsOf(r){return r.H;}\nthis.parStages=parStages;this.parPassed=parPassed;this.parCollect=parCollect;', c);
  const P = (par, S) => c.parPassed(par, S);
  check('a par 4 has four steps, a par 3 three, a par 5 five', c.parStages(4).length === 4 && c.parStages(3).length === 3 && c.parStages(5).length === 5);
  check('the steps say what position keeps par alive', /in play/i.test(c.parStages(4)[0][1]) && /green or inside 30/i.test(c.parStages(4)[1][1]) && /holed or inside 3 ft/i.test(c.parStages(4)[2][1]) && /holed/i.test(c.parStages(4)[3][1]) && /green or inside 30/i.test(c.parStages(3)[0][1]) && /in play/i.test(c.parStages(5)[1][1]));
  const T = { lie: 'tee', dist: 400 }, F = d => ({ lie: 'fw', dist: d }), R = d => ({ lie: 'rough', dist: d }), U = d => ({ lie: 'putt', dist: d });
  check('green in regulation and two putts: every step', P(4, [T, F(150), U(25), U(2)]) === 4);
  check('a scrambling par (missed green, chip to 2 ft, one putt) also passes every step', P(4, [T, F(150), R(20), U(2)]) === 4);
  check('a bogey from a missed 2-footer fails only the last step; a first putt left 5 ft fails the third', P(4, [T, F(150), U(30), U(2), U(1)]) === 3 && P(4, [T, F(150), U(30), U(5), U(1)]) === 2);
  check('a chip left 8 ft fails the third step', P(4, [T, F(150), R(20), U(8), U(1)]) === 2);
  check('an approach that misses by 40 yards fails the second step', P(4, [T, F(150), R(40), U(6), U(1)]) === 1);
  check('a penalty off the tee fails the first step', P(4, [{ lie: 'tee', dist: 400, pen: 1 }, F(150), U(20), U(2)]) === 0);
  check('a penalty on the approach fails the second step, even if the ball then sits on the green', P(4, [T, { lie: 'fw', dist: 150, pen: 1 }, U(20), U(2)]) === 1);
  check('a birdie passes every step', P(4, [T, F(150), U(12)]) === 4 && P(5, [{ lie: 'tee', dist: 520 }, F(230), U(20), U(3)]) === 5);
  check('par 3: tee shot inside 30 yd, chip in: every step', P(3, [{ lie: 'tee', dist: 160 }, R(25)]) === 3 && P(3, [{ lie: 'tee', dist: 160 }, R(45), U(5), U(1)]) === 0);
  check('par 5: two shots in play, third on or near, fourth close, holed', P(5, [{ lie: 'tee', dist: 520 }, F(260), F(100), U(30), U(3)]) === 5 && P(5, [{ lie: 'tee', dist: 520 }, { lie: 'sand', dist: 260 }, F(100), U(30), U(3)]) === 0);
  check('a short-bucket putt still counts as inside 3 ft', P(4, [T, F(150), U(20), { lie: 'putt', dist: 4, bk: 's' }]) === 4);
  const rows = [{ H: [{ par: 4, shots: [T, F(150), U(25), U(2)] }, { par: 4, shots: [T, F(150), R(40), U(6), U(1)] }, { par: 4, shots: [T, F(150), U(30), U(5), U(1)] }] }];
  const D = c.parCollect(rows);
  check('every hole reaches step 1; only the holes that passed a step reach the next', D[4].reach[0] === 3 && D[4].reach[1] === 3 && D[4].reach[2] === 2 && D[4].reach[3] === 1 && D[4].pass[3] === 1 && D[4].cn === 1, D[4]);
  check('the output is par or better, not clean par', !/clean par|par limpio/i.test(fn('parHTML')) && /par or better/i.test(fn('parHTML')));
  check('a step is named weakest only with 20 holes reaching it, and the strokes-worth line hides without data (no 1.3 fallback)', /reach\[i\]\s*>=\s*MIN/.test(fn('parHTML')) && !/:1\.3/.test(fn('parHTML')));
}

console.log('\nPutts entered with a length key');
{ const c = {}; vm.createContext(c);
  vm.runInContext(line('var PAR_INPLAY=') + '\n' + fn('parPassed') + '\n' + fn('compAsk') + '\n' + fn('rsQuality') + '\nthis.parPassed=parPassed;this.compAsk=compAsk;this.rsQuality=rsQuality;this.window={__LANG:"en"};', c);
  const P = (s) => c.parPassed(4, s);
  const hit = { lie: 'tee', dist: 400 }, app = { lie: 'fw', dist: 150 };
  check('a first putt entered as "short" (stored 4 ft, bucket s) passes the within-3-ft step like a tap-in', P([hit, app, { lie: 'putt', dist: 20 }, { lie: 'putt', dist: 4, bk: 's' }]) === 4 && P([hit, app, { lie: 'putt', dist: 20 }, { lie: 'putt', dist: 4 }]) === 2);
  check('a "medium" second putt does not', P([hit, app, { lie: 'putt', dist: 20 }, { lie: 'putt', dist: 12, bk: 'm' }]) === 2);
  check('the process question is still asked on a short-bucket putt (it may be 5 ft), never on a tap-in', c.compAsk({ lie: 'putt', dist: 4, bk: 's' }) === true && c.compAsk({ lie: 'putt', dist: 3 }) === false);
  const r = { holes: [{ par: 4, shots: [hit, app, { lie: 'putt', dist: 12, bk: 'm' }, { lie: 'putt', dist: 4, bk: 's' }] }, { par: 3, shots: [{ lie: 'tee', dist: 150 }, { lie: 'putt', dist: 8 }, { lie: 'putt', dist: 2 }] }] };
  check('the report says how many putts were entered by length key', /2 of 4 putts/.test(c.rsQuality(r)) && c.rsQuality({ holes: [{ par: 3, shots: [{ lie: 'tee', dist: 150 }, { lie: 'putt', dist: 8 }] }] }) === '', c.rsQuality(r));
}

/* ---- six numbers: the barrier follows the golfer, a plus golfer chases the Tour column, not 80 ---- */
{
  const c = vm.createContext({ window: { __LANG: 'en' }, T: (a) => a });
  vm.runInContext(line(' var SIX=') + '\n' + line(' var sixBarrier=') + '\n' + line(' var sixThr=') + '\n' + SRC.slice(SRC.indexOf('\n var BSTAT='), SRC.indexOf('\n window.BSTAT=BSTAT;')) + '\nthis.sixBarrier=sixBarrier;this.sixThr=sixThr;', c);
  check('six numbers: an 82 shooter chases 80, a 93 shooter 90', c.sixBarrier(82) === 80 && c.sixBarrier(93) === 90 && c.sixBarrier(104) === 100);
  check('six numbers: a 75 shooter chases par, not 80', c.sixBarrier(75) === 'par');
  check('six numbers: a golfer under par chases the Tour column', c.sixBarrier(69.3) === 'tour');
  check('six numbers: the par threshold is the scratch column, the Tour threshold the Tour column', c.sixThr('Tee shot distance', 'par') === 285 && c.sixThr('Tee shot distance', 'tour') === 305 && c.sixThr('Greens / round', 'tour') === 11.6);
  check('six numbers: break 90 stays midway between the 85 and 90 shooters', c.sixThr('Greens / round', 90) === (5.3 + 3.9) / 2);
  vm.runInContext(fn('sixScore') + '\nthis.sixScore=sixScore;', c);
  c.window.PROF = { goalStp: -1 };
  check('six numbers: a goal of -1 to par sets the Tour column, whatever the average', c.sixScore(82) === 71 && c.sixBarrier(c.sixScore(82)) === 'tour');
  c.window.PROF = { goalHI: 12 };
  check('six numbers: an index goal is read as the average of golfers at that index (12 -> 87 -> break 80)', c.sixScore(95) === 87 && c.sixBarrier(c.sixScore(95)) === 80);
  c.window.PROF = {};
  check('six numbers: without a goal the average decides', c.sixScore(93.4) === 93.4);
}

/* ---- hole header: no Saved chip (the round saves itself), and never raw attribute text ---- */
{
  const hb = SRC.slice(SRC.indexOf("document.getElementById('holebar').innerHTML="), SRC.indexOf("document.getElementById('holebar').innerHTML=") + 3000);
  check('the hole bar has no Saved chip and no stray attribute text', !/savedchip|lgSaved/.test(hb) && !/\n'" id="/.test(hb));
}
/* ---- miss distance: filled from the next shot at every logging level, Elite included ---- */
{
  const l = line(' if(pureLS&&s.dispYd==null&&!s._ydMan');
  check('a pure short or long miss takes its distance from the next shot whatever the level', /if\(pureLS&&s\.dispYd==null&&!s\._ydMan\)s\.dispAuto=true;/.test(l) && !/dispExact/.test(l));
}
/* ---- prediction: a par-3 miss finishes near the green, never 100 yards away ---- */
{
  const c = vm.createContext({ window: { __LANG: 'en' }, localStorage: { getItem: () => null }, console });
  vm.runInContext(fn('pmBand') + '\n' + fn('pmPick') + '\n' + fn('pmMed') + '\n' + fn('predictNext0') +
    "\nvar R={course:'X',tee:'B',holes:[{par:3,yd:200,shots:[{lie:'tee',dist:200,conf:true}]}]},PROF={predict:true},PROFILE={},PR_HI=-1,PR_PRED=[];" +
    "function pkey(){return 'k';}function confShots(h){return h.shots;}function pmHoleOver(){return null;}function gTee(){return null;}function gBest(){return null;}function U2Y(x){return x;}" +
    "var band=pmBand('tee',200);function pmModel(){var t={};t['p3|'+band]={n:8,holed:0,green:1,leave:[30],miss:{fw:[100,110,95,120,100,90,105]}};return {tee:t,holeTee:{},next:{},drive:[],hole:{}};}" +
    "this.pred=predictNext0(0);", c);
  check('par 3: a far miss in the data is capped near the green', c.pred && c.pred.lie === 'fw' && +c.pred.dist <= 30 && +c.pred.dist >= 10, JSON.stringify(c.pred));
}

/* ---- prediction sanity: a golfer's own data drives the prediction, but a next shot that makes no sense for their level is never shown ---- */
{
  const c = vm.createContext({ window: { __LANG: 'en' }, console });
  vm.runInContext(fn('predSane') + '\nthis.predSane=predSane;', c);
  const P = (lie, dist) => ({ lie, dist, pen: 0, conf: false }), prev = (lie, dist) => ({ lie, dist, pen: 0 });
  check('single-figure golfer, 150 yd from the fairway: a 100-yd next shot is capped to a greenside miss', (() => { const o = c.predSane(P('fw', 100), prev('fw', 150), 4, 2); return o.lie === 'fw' && o.dist <= 23 && o.dist >= 8; })(), c.predSane(P('fw', 100), prev('fw', 150), 4, 2));
  check('a 15 handicap from 150: the cap is looser (a quarter of the distance)', (() => { const o = c.predSane(P('rough', 60), prev('fw', 150), 4, 15); return o.dist === 38; })(), c.predSane(P('rough', 60), prev('fw', 150), 4, 15));
  check('a 25 handicap from 150: 40% of the distance is still possible, 60 yd stays', c.predSane(P('rough', 60), prev('fw', 150), 4, 25).dist === 60);
  check('a sensible prediction passes untouched', c.predSane(P('putt', 25), prev('fw', 150), 4, 12).dist === 25 && c.predSane(P('rough', 12), prev('fw', 150), 4, 12).dist === 12);
  check('from beyond the golfer\'s reach the next shot is an advance: no cap (a 12 handicap from 240 yd leaves 60)', c.predSane(P('fw', 60), prev('fw', 240), 5, 12).dist === 60);
  check('out of trouble: a punch back into play is never capped', c.predSane(P('fw', 120), prev('rec', 200), 4, 5).dist === 120);
  check('after a drive on a par 4 or 5 nothing is capped', c.predSane(P('fw', 160), prev('tee', 400), 4, 5).dist === 160);
  check('a putt predicted longer than 60 ft after an approach is cut to 60', c.predSane(P('putt', 90), prev('fw', 120), 4, 12).dist === 60);
  check('no handicap known: read as 15', c.predSane(P('rough', 60), prev('fw', 150), 4, null).dist === 38);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
