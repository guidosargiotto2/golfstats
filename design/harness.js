/* Simulated golfers: what the app says about a golfer whose game did NOT change. Run:  node design/harness.js
   Reads the shipped code (index.html, sg-levels.js, forecast.js, projects.js) and plays stable golfers of 10, 15 and 25 handicap
   through it many times. Reports the false-alarm rates the measurement standard (design/specs/measurement-standard.md)
   accepts, and fails when a rate leaves its band. Every number here is a rate over simulated rounds, not a fact about
   any real golfer. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const SGL = require('../sg-levels.js'), FC = require('../forecast.js');
function fnAt(i) { let j = SRC.indexOf('{', i), d = 0; for (; j < SRC.length; j++) { const c = SRC[j];
  if (c === '/' && SRC[j + 1] === '*') { j = SRC.indexOf('*/', j) + 1; continue; } if (c === '/' && SRC[j + 1] === '/') { j = SRC.indexOf('\n', j); continue; }
  if (c === "'" || c === '"' || c === '`') { const q = c; j++; while (SRC[j] !== q) { if (SRC[j] === '\\') j++; j++; } continue; }
  if (c === '{') d++; else if (c === '}') { d--; if (!d) return SRC.slice(i, j + 1); } } throw new Error('unbalanced'); }
function fn(name) { const i = SRC.indexOf('\nfunction ' + name + '('); if (i < 0) throw new Error('not found ' + name); return fnAt(i + 1); }
function line(start) { const i = SRC.indexOf('\n' + start); if (i < 0) throw new Error('not found ' + start); return SRC.slice(i + 1, SRC.indexOf('\n', i + 1)); }
const C = {}; vm.createContext(C);
vm.runInContext('var window={};' + line('const mean=') + '\n' + ['limitsOf', 'rng', 'spcAll', 'noteSignals', 'shiftIndex', 'mk', 'segLimits'].map(fn).join('\n') + '\nthis.segLimits=segLimits;', C);
const BENCH_GAP = JSON.parse(line('var BENCH_GAP=').replace(/^var BENCH_GAP=/, '').replace(/;.*$/, '').replace(/(\w+):/g, '"$1":'));
/* a small deterministic generator */
let seed = 12345; const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const poisson = l => { let L = Math.exp(-l), k = 0, p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; };
let pass = 0, fail = 0; const out = [];
const check = (n, c, d) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (d === undefined ? '' : '  -> ' + JSON.stringify(d))); } };
const pct = x => Math.round(1000 * x) / 10;
const RUNS = 400;

/* 1. Stage splits on a stable game: a golfer whose strokes gained (normal) or mistake count (Poisson) never changed */
function splitRate(gen, n, count) { let hits = 0; for (let r = 0; r < RUNS; r++) { const v = []; for (let i = 0; i < n; i++) v.push(gen()); const S = C.segLimits(v, count); if (S.segs.length > 1) hits++; } return hits / RUNS; }
console.log('\n1. False stage splits on a game that did not change (share of golfers whose chart shows a new stage)');
const sNorm20 = splitRate(() => 2.1 * gauss(), 20, false), sNorm40 = splitRate(() => 2.1 * gauss(), 40, false), sCnt20 = splitRate(() => poisson(1), 20, true), sCnt40 = splitRate(() => poisson(1), 40, true);
console.log('   strokes gained, 20 rounds ' + pct(sNorm20) + '%   40 rounds ' + pct(sNorm40) + '%   |   counts ~1 a round, 20 rounds ' + pct(sCnt20) + '%   40 rounds ' + pct(sCnt40) + '%');
out.push(['false stage split, SG, 40 rounds', pct(sNorm40) + '%'], ['false stage split, counts, 40 rounds', pct(sCnt40) + '%']);
check('false stage splits on unchanged strokes gained stay at or under 15% over 40 rounds', sNorm40 <= 0.15, pct(sNorm40));
check('false stage splits on unchanged counts near 1 a round stay at or under 20% over 40 rounds', sCnt40 <= 0.20, pct(sCnt40));
/* and the chart still catches a real change: 20 stable rounds, then a gain of 2 sigma; a new stage within 10 rounds */
let caught = 0; for (let r = 0; r < RUNS; r++) { const v = []; for (let i = 0; i < 20; i++) v.push(2.1 * gauss()); for (let i = 0; i < 10; i++) v.push(2.1 * gauss() - 4.2); if (C.segLimits(v, false).segs.length > 1) caught++; }
console.log('   a real 2-sigma change, new stage within 10 rounds: ' + pct(caught / RUNS) + '%');
check('a real 2-sigma change opens a new stage within 10 rounds at least 80% of the time', caught / RUNS >= 0.8, pct(caught / RUNS));
out.push(['2-sigma change caught within 10 rounds', pct(caught / RUNS) + '%']);

/* 2. The good side named in the round report: a stable golfer, 10 metrics each N(0,1) against their own limits; how often does one metric sit 2 sigma or better? */
console.log('\n2. "Unusually good" (z >= 2 on at least one of 10 metrics) on an ordinary round of a stable golfer');
let any2 = 0, any1 = 0; for (let r = 0; r < RUNS * 5; r++) { let b2 = false, b1 = false; for (let m = 0; m < 10; m++) { const z = gauss(); if (z >= 2) b2 = true; if (z >= 1) b1 = true; } if (b2) any2++; if (b1) any1++; }
console.log('   at least one metric >= 2 sigma: ' + pct(any2 / (RUNS * 5)) + '%   >= 1 sigma: ' + pct(any1 / (RUNS * 5)) + '%');
out.push(['round with a >=2 sigma metric, stable golfer', pct(any2 / (RUNS * 5)) + '%']);

/* 3. Per-shot allowance vs the published gap: a golfer of each level hits the shots a golfer of that level hits; the allowances must add up to the gap */
console.log('\n3. Per-shot level allowance summed over a typical round of that level, against the published per-round gap');
const PARS = [4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5];
/* shots a golfer of each level hits in a round, by kind: tee shots fixed at 14; putts from the app's level table; around the green from greens missed; approaches as the rest */
const ROUND = { scratch0: { score: 74, putt: 29.9, atg: 7 }, s80: { score: 80, putt: 30.3, atg: 9 }, s85: { score: 85, putt: 31.2, atg: 10 }, s90: { score: 90, putt: 32.1, atg: 11 }, s95: { score: 95, putt: 33.4, atg: 12 }, s100: { score: 100, putt: 34.3, atg: 13 } };
function roundOf(level) { const R = ROUND[level], pen = level === 's100' ? 2 : level === 's95' ? 1.5 : level === 's90' ? 1 : 0.5, shots = [];
  const nApp = Math.round(R.score - 14 - R.putt - R.atg - pen); for (let h = 0; h < 18; h++) { if (PARS[h] !== 3) shots.push(['tee', PARS[h] === 5 ? 520 : 400, PARS[h]]); }
  const appD = [60, 80, 95, 110, 120, 130, 140, 150, 160, 165, 170, 180, 190, 200, 210, 150, 120, 100, 85, 175, 145, 125, 155, 135, 115, 105, 185, 195, 165, 90, 75, 140]; for (let i = 0; i < nApp; i++) shots.push(['fw', appD[i % appD.length], 4]);
  for (let i = 0; i < Math.round(R.atg); i++) shots.push(['rough', 20 + (i * 7) % 30, 4]);
  const pD = [3, 2, 1, 4, 5, 6, 8, 10, 12, 15, 18, 20, 22, 25, 30, 35, 40, 45, 50, 2, 3, 1, 4, 6, 9, 14, 24, 2, 3, 1, 2, 7, 11, 16, 28]; for (let i = 0; i < Math.round(R.putt); i++) shots.push(['putt', pD[i % pD.length], 4]);
  return shots; }
const sgRows = [];
Object.keys(ROUND).forEach(level => { const shots = roundOf(level); let tot = 0; shots.forEach(s => { tot += SGL.adjust(level, s[0], s[1], s[2], 50); }); const G = BENCH_GAP[level], gap = G.ott + G.app + G.atg + G.putt; sgRows.push([level, shots.length, Math.round(tot * 10) / 10, Math.round(gap * 10) / 10]); });
sgRows.forEach(r => console.log('   ' + r[0].padEnd(9) + r[1] + ' shots: allowance ' + r[2] + '  published gap ' + r[3] + '  (' + (r[2] - r[3] >= 0 ? '+' : '') + Math.round((r[2] - r[3]) * 10) / 10 + ')'));
const worstGap = Math.max(...sgRows.map(r => Math.abs(r[2] - r[3])));
check('per-shot allowances add up to the published gap within 1 stroke at every level', worstGap <= 1, sgRows);
out.push(['allowance vs gap, worst level', worstGap + ' strokes']);

/* 4. Forecast: a golfer with good and bad days (a day effect of 3 strokes on top of hole noise); does the 10-90 band hold 80%? Is the floor what its words say? */
console.log('\n4. Forecast band coverage and the floor, golfer with a 3-stroke day effect');
function golferRounds(n, hcp) { const out = []; for (let k = 0; k < n; k++) { const day = 3 * gauss(); const hs = PARS.map(p => { const u = rnd(), base = hcp / 18 + day / 18; const d = base + 1.1 * gauss(); return Math.max(1, p + Math.round(d)); }); out.push({ date: '2026-' + String(1 + k % 12).padStart(2, '0') + '-' + String(1 + Math.floor(k / 12) % 28).padStart(2, '0'), hp: PARS.slice(), hs }); } return out; }
let inBand = 0, nF = 0, floorBeat = 0, nFl = 0;
for (let r = 0; r < 150; r++) { const hist = golferRounds(20, 15), F = FC.forecast(hist, PARS, 3 + r); if (!F || F.need) continue; const next = golferRounds(10, 15); next.forEach(x => { const t = x.hs.reduce((a, b) => a + b, 0); nF++; if (t >= F.p10 && t <= F.p90) inBand++; nFl++; if (t <= F.floor) floorBeat++; }); }
console.log('   next round inside the 10-90 band: ' + pct(inBand / nF) + '% (target 80 +- 4)   next round at or under "your floor": ' + pct(floorBeat / nFl) + '% (the words promise a score you can count on)');
check('10-90 band covers 76-84% of next rounds', inBand / nF >= 0.76 && inBand / nF <= 0.84, pct(inBand / nF));
check('"your floor" is beaten at least 75% of the time, as its words say', floorBeat / nFl >= 0.75, pct(floorBeat / nFl));
out.push(['forecast band coverage', pct(inBand / nF) + '%'], ['floor beaten', pct(floorBeat / nFl) + '%']);

/* 5. Improvement projects: a stable golfer (per-round strokes gained of one skill, N(m, 0.9)) runs 8-round projects; how often is "real change" or "worse" called on nothing? And a real 1-sigma gain? */
console.log('\n5. Improvement projects: false verdicts on a stable golfer, and a real 1-sigma gain caught');
const PJ = require('../projects.js');
let fReal = 0, fWorse = 0, gotReal = 0;
for (let r = 0; r < RUNS; r++) { const hist = []; for (let i = 0; i < 20; i++) hist.push(-1.4 + 0.9 * gauss()); const base = PJ.baseline(hist);
  const same = [], better = []; for (let i = 0; i < PJ.N; i++) { same.push(-1.4 + 0.9 * gauss()); better.push(-1.4 + 0.9 + 0.9 * gauss()); }
  const v0 = PJ.verdict(base, same).v, v1 = PJ.verdict(base, better).v; if (v0 === 'real') fReal++; if (v0 === 'worse') fWorse++; if (v1 === 'real') gotReal++; }
console.log('   stable golfer: "real change" ' + pct(fReal / RUNS) + '%   "worse" ' + pct(fWorse / RUNS) + '%   |   a 1-sigma gain read as real: ' + pct(gotReal / RUNS) + '%');
check('a stable golfer is told "real change" at most 10% of the time', fReal / RUNS <= 0.10, pct(fReal / RUNS));
check('a stable golfer is told "worse" at most 10% of the time', fWorse / RUNS <= 0.10, pct(fWorse / RUNS));
check('a 1-sigma gain over 8 rounds is read as real at least 70% of the time', gotReal / RUNS >= 0.70, pct(gotReal / RUNS));
out.push(['project: false "real change", stable golfer', pct(fReal / RUNS) + '%'], ['project: false "worse", stable golfer', pct(fWorse / RUNS) + '%'], ['project: 1-sigma gain read as real', pct(gotReal / RUNS) + '%']);

console.log('\nSummary'); out.forEach(r => console.log('   ' + r[0].padEnd(46) + r[1]));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exitCode = fail ? 1 : 0;
