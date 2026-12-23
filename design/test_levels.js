/* Checks on the level tables (sg-levels.js). Run:  node design/test_levels.js
   A level is a golfer who shoots about a score: the strokes between it and the Tour per round are published
   (BENCH_GAP in the app); here they are spread over the shots by distance, the way the data says they fall. */
const C = require('../coach-core.js'), L = require('../sg-levels.js');
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (d === undefined ? '' : '  -> ' + JSON.stringify(d))); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
const GAP = JSON.parse(SRC.match(/var BENCH_GAP=(\{.*?\}\});/)[1].replace(/(\w+):/g, '"$1":'));

console.log('\nThe same per-round gaps as the app');
check('six levels, the Tour first', L.levels.join() === 'tour,scratch0,s80,s85,s90,s95,s100');
check('the per-round gaps are the app\'s', JSON.stringify(L.gap) === JSON.stringify(GAP), [L.gap, GAP]);

console.log('\nShape by distance');
check('the Tour prices itself: no gap', ['tee', 'fw', 'rough', 'sand', 'putt'].every(l => L.adjust('tour', l, 150) === 0 && L.adjust('tour', l, 10) === 0));
check('a 15 handicap loses more per shot from 200 than from 100', L.adjust('s90', 'fw', 200) > L.adjust('s90', 'fw', 100) * 1.5, [L.adjust('s90', 'fw', 100), L.adjust('s90', 'fw', 200)]);
check('and more off a long tee than a short one', L.adjust('s90', 'tee', 520, 5) > L.adjust('s90', 'tee', 300, 4) * 1.5, [L.adjust('s90', 'tee', 300, 4), L.adjust('s90', 'tee', 520, 5)]);
check('a tee shot on a par 3 is an approach', near(L.adjust('s90', 'tee', 160, 3), L.adjust('s90', 'fw', 160), 1e-9));
check('a 3 foot putt costs a 15 handicap almost nothing', L.adjust('s90', 'putt', 3) < 0.05, L.adjust('s90', 'putt', 3));
check('a 5 foot putt costs them more than a 3 footer', L.adjust('s90', 'putt', 5) > L.adjust('s90', 'putt', 3) * 3);
check('a 40 foot putt costs more than a 12 footer (three putts)', L.adjust('s90', 'putt', 40) > L.adjust('s90', 'putt', 12));
check('each level loses more than the one before, at every distance', (() => { const lv = L.levels; for (const l of ['tee', 'fw', 'rough', 'sand', 'putt']) for (const d of (l === 'putt' ? [2, 4, 8, 15, 30, 60] : [40, 100, 160, 220, 400])) for (let i = 1; i < lv.length; i++) if (L.adjust(lv[i], l, d, 4) < L.adjust(lv[i - 1], l, d, 4)) return false; return true; })());
check('expected strokes of a level = Tour + gap', near(L.expected('s90', 'fw', 150), C.expected('fw', 150) + L.adjust('s90', 'fw', 150), 1e-9));
check('never NaN, whatever comes in', ['x', null, undefined].every(l => isFinite(L.adjust('s90', l, 100)) && isFinite(L.adjust('zz', 'fw', 100)) && isFinite(L.adjust('s90', 'fw', NaN))));

console.log('\nA typical round adds up to the published gap');
/* the shots of a typical round: 14 tee shots, 24 approaches, 8 around the green, 31 putts, at the distances golfers meet */
const ROUND = [];
[300, 330, 350, 370, 380, 390, 400, 410, 420, 440, 480, 500, 520, 550].forEach(d => ROUND.push(['tee', d, d > 450 ? 5 : 4]));
[160, 170, 180, 150, 140, 130, 120, 110, 100, 90, 80, 70, 60, 150, 165, 175, 185, 200, 210, 220, 95, 125, 135, 145].forEach(d => ROUND.push(['fw', d, 4]));
[10, 15, 20, 25, 30, 35, 40, 45].forEach(d => ROUND.push(['rough', d, 4]));
[3, 2, 1, 4, 5, 6, 8, 10, 12, 15, 18, 20, 22, 25, 30, 35, 40, 45, 50, 2, 3, 1, 4, 6, 9, 14, 24, 2, 3, 1, 2].forEach(d => ROUND.push(['putt', d, 4]));
for (const lv of L.levels.slice(1)) {
  const s = { ott: 0, app: 0, atg: 0, putt: 0 };
  ROUND.forEach(([l, d, par]) => { s[L.role(l, d, par, 50)] += L.adjust(lv, l, d, par, 50); });
  const g = L.gap[lv], ok = ['ott', 'app', 'atg', 'putt'].every(k => near(s[k], g[k], Math.max(0.15, g[k] * 0.06)));
  check(lv + ': ' + ['ott', 'app', 'atg', 'putt'].map(k => k + ' ' + s[k].toFixed(2) + '/' + g[k]).join(', '), ok);
}

console.log('\nThe level of a golfer');
check('by playing handicap', L.of(-3) === 'tour' && L.of(1) === 'scratch0' && L.of(5) === 's80' && L.of(11) === 's85' && L.of(15) === 's90' && L.of(20) === 's95' && L.of(28) === 's100');
check('by handicap, the app\'s own cut points', L.of(2.5) === 'scratch0' && L.of(2.6) === 's80' && L.of(7.5) === 's80' && L.of(7.6) === 's85');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;
