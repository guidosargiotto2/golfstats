/* Checks on the coach's rules. Run:  node design/test_coach.js
   The strokes gained tables live in the app and in coach-core.js: the first section fails if they ever differ. */
const fs = require('fs'), path = require('path'), vm = require('vm'), C = require('../coach-core.js');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (d === undefined ? '' : '  -> ' + JSON.stringify(d))); } };
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-9);
const line = s => { const i = SRC.indexOf('\n' + s) + 1; if (!i) throw new Error('not found ' + s); return SRC.slice(i, SRC.indexOf('\n', i)); };
const app = {}; vm.createContext(app);
const i0 = SRC.indexOf('\nfunction oppSignal('), i1 = SRC.indexOf('/* the coach\'s report', i0);
vm.runInContext(['const LG=', 'const PT=', 'const LIECOL=', 'function flook(', 'function Estart(', 'function SGSHARE('].map(line).join('\n') + SRC.slice(i0, i1) + ';this.E=Estart;this.S=SGSHARE;this.sig=oppSignal;', app);

console.log('\nThe same tables as the app');
{ let ok = true; for (const l of ['tee', 'fw', 'rough', 'sand', 'rec', 'putt']) for (let d = 1; d <= 650; d++) if (app.E(l, d) !== C.expected(l, d)) ok = false; check('expected strokes', ok); }
{ let ok = true; for (let h = -8; h <= 54; h++) for (const k of ['ott', 'app', 'atg', 'putt']) if (!near(app.S(h)[k], C.share(h)[k])) ok = false; check('split by part of the game', ok); }

console.log('\nReading shots');
const day = n => new Date(Date.UTC(2026, 0, 1) + n * 864e5).toISOString().slice(0, 10);
const hole = { par: 4, done: true, shots: [{ lie: 'tee', dist: 400, comp: true }, { lie: 'rough', dist: 160, comp: false }, { lie: 'putt', dist: 20, comp: true }, { lie: 'putt', dist: 2, comp: false }] };
const full = { holes: [hole] }, hl = { hl: [[4, 0, 't400r160p20p2', '~~~~y~;~~~~n~;~~~~y~;~~~~n~']] }, packed = { sh: '4:te,400,0,y;ro,160,0,n;pu,20,0,y;pu,2,0,n' };
check('holes, history and packed text read the same', JSON.stringify(C.holesOf(full)) === JSON.stringify(C.holesOf(hl)) && JSON.stringify(C.holesOf(full)) === JSON.stringify(C.holesOf(packed)), [C.holesOf(full), C.holesOf(hl), C.holesOf(packed)]);
{ const t = C.tally([full], 50); check('each shot in its kind', Object.keys(t.k).sort().join() === 'a150,p24,p5,tee', t); check('strokes gained by hand', near(t.k.a150[1], +(C.expected('rough', 160) - C.expected('putt', 20) - 1).toFixed(3), .002), t.k.a150); check('a tap-in is never asked about the process', t.k.p5[2] === 0 && t.k.p5[4] === 0, t.k.p5); }
{ const t = C.tally([{ holes: [{ par: 4, shots: [{ lie: 'tee', dist: 400, pen: 1 }, { lie: 'fw', dist: 40 }, { lie: 'putt', dist: 5 }] }] }], 30); check('a pitch outside a 30 yard short game counts as approach', t.k.a20 && !t.k.s20, t.k); }
for (const bad of [null, {}, { holes: 'x' }, { holes: [null, 1, { shots: null }, { shots: [null, {}] }] }, { hl: 'x' }, { hl: [null, [4], [4, 0, 7]] }, { sh: 'zz' }, { sh: 5 }]) check('malformed round is skipped ' + JSON.stringify(bad), C.tally([bad], 50).n === 0);

console.log('\nThe decision');
const wob = [0, .3, -.3, .2, -.2, .3, -.1, -.2];
const R = (n, f) => [...Array(n)].map((_, i) => { const o = Object.assign({ ott: -1.6, app: -5, atg: -1.5, putt: -1.4 }, f ? f(i) : {}); for (const k of ['ott', 'app', 'atg', 'putt']) o[k] = +(o[k] + wob[(i * 3) % 8]).toFixed(2); return Object.assign({ date: day(i * 5), holesPlayed: 18 }, o); });
const D = (rounds, tasks, tally) => C.decide({ rounds, tasks: tasks || [], tally: tally || null, signal: app.sig });
const hw = (d, part, x) => Object.assign({ kind: 'practice', target: Object.assign({ part }, x), created: day(d) + 'T10:00:00Z', status: 'open', title: 'Ladder' });
{ const d = D(R(7)); check('7 rounds: get data, 1 to go', d.d === 'data' && d.have === 7 && d.need === 1, d); }
{ const d = D(R(19)); check('stable: step in on the weakest part', d.d === 'step' && d.why === 'stable' && d.part === 'app' && d.focus === 'app' && d.n === 19, d); }
{ const d = D(R(19), [hw(70, 'app')]); check('homework 4 rounds ago: hold', d.d === 'hold' && d.part === 'app' && d.hold.played === 4 && d.hold.of === 10, d); }
{ const d = D(R(19), [Object.assign(hw(70, 'app'), { status: 'done' })]); check('homework marked done still holds', d.d === 'hold', d); }
{ const d = D(R(19), [hw(70, 'app', { settle: 4 })]); check('the coach\'s own settling time is used', d.d === 'step', d); }
{ const d = D(R(19), [hw(30, 'app')]); check('after 10 rounds the hold is over', d.d === 'step', d); }
{ const d = D(R(19), [hw(70, '')]); check('homework with no known part does not hold', d.d === 'step', d); }
{ const d = D(R(20, i => i > 10 ? { putt: -4 } : {})); check('eight in a row worse: step in', d.d === 'step' && d.why === 'worse' && d.part === 'putt', d); }
{ const d = D(R(20, i => i > 10 ? { putt: -4 } : {}), [hw(80, 'app')]); check('a real step back comes before a hold elsewhere', d.why === 'worse' && d.part === 'putt', d); }
{ const d = D(R(20, i => i > 10 ? { putt: -4 } : {}), [hw(80, 'putt')]); check('worse while its own change settles: hold', d.d === 'hold' && d.part === 'putt', d); }
{ const d = D(R(20, i => i > 10 ? { atg: 2 } : {})); check('eight in a row better: reinforce, next part is the weakest', d.d === 'reinforce' && d.part === 'atg' && d.focus === 'app', d); }
{ const d = D(R(20, i => i === 19 ? { app: -14 } : {})); check('one terrible round decides nothing', d.d === 'step' && d.why === 'stable', d); }
{ const d = D(R(10).concat(R(12).map(r => Object.assign(r, { holesPlayed: 9 })))); check('9-hole rounds stay out', d.n === 10, d); }
{ const x = R(19); const d = D(x.slice().reverse()); check('order of arrival does not matter', JSON.stringify(d) === JSON.stringify(D(x))); }
for (const bad of [null, undefined, [null, 5, {}, { date: 'x' }]]) check('no usable rounds: get data', D(bad).d === 'data');
check('homework from a drill finds its part', C.taskPart({ target: { drill: 'z' } }, id => id === 'z' ? 'putt' : '') === 'putt' && C.taskPart({ target: { metric: 'p3' } }) === 'putt' && C.taskPart({ target: { part: 'nope' } }) === '');
{ const old = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), t = (n, st) => [{ created: old(n), status: st, target: { part: 'putt', settle: 40 } }]; check('finished homework stops counting after a year', C.holds(t(400, 'done'), []).length === 0 && C.holds(t(300, 'done'), []).length === 1 && C.holds(t(400, 'open'), []).length === 1); }
check('nothing to measure means no hold, whatever the drill', C.taskPart({ target: { part: 'none', drill: 'z' } }, () => 'putt') === '');
{ const c = new Date(2026, 5, 10, 23, 30), h = C.holds([{ created: c.toISOString(), status: 'open', target: { part: 'app' } }], [{ date: '2026-06-11', holesPlayed: 18 }]); check('the hold starts on the local day', h[0].from === '2026-06-10' && h[0].played === 1, h); }

console.log('\nThe evidence');
const ty = { n: 19, k: { a150: [60, -26, 12, -1.2, 40, -20, 18], a100: [50, -5, 5, -.5, 5, -.5, 1], a50: [5, -9, 0, 0, 0, 0, 0], p10: [90, -2, 0, 0, 0, 0, 0] } };
{ const c = C.costly(ty, 'app', 12); check('the kind of shot that costs most, never from under 8 shots', c.kind === 'a150' && near(c.perRound, 60 / 19, .01) && near(c.loss, (26 - 60 * 1.06 * 17 * .39 / 24) / 19, .02), c); check('nothing to say without shots', C.costly(null, 'app', 12) === null && C.costly({ n: 0, k: {} }, 'app', 12) === null); }
{ const c = C.costly({ n: 19, k: { a150: [60, 20, 0, 0, 0, 0] } }, 'app', 12); check('better than their level is not a cost', c === null, c); }
{ const p = C.process(ty, 'app'); check('decision first when skipping costs more', p.verdict === 'decision' && near(p.y, -1.7 / 17, .001) && near(p.n, -20.5 / 45, .001), p); }
check('swing first when following it changes nothing', C.process({ n: 9, k: { a150: [400, -40, 200, -20, 200, -20, 40] } }, 'app').verdict === 'swing');
check('a gap chance can explain is not a verdict', C.process({ n: 9, k: { a150: [40, -4, 20, -1, 20, -4, 8] } }, 'app').verdict === 'unclear' && C.process({ n: 9, k: { a150: [40, -4, 20, -2, 20, -2, 8] } }, 'app').verdict === 'unclear');
{ let x = 7, wrong = 0; const u = () => (x = (x * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(6.283185 * u()) * .4; for (let t = 0; t < 2000; t++) { const o = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < 60; i++) { const v = g(), j = i % 2 ? 2 : 4; o[0]++; o[1] += v; o[j]++; o[j + 1] += v; o[6] += v * v; } if (C.process({ n: 9, k: { a150: o } }, 'app').verdict === 'decision') wrong++; } check('no true effect: decision named in fewer than 1 of 20', wrong / 2000 < .05, wrong / 2000); }
check('not known under 10 of each', C.process({ n: 9, k: { a150: [40, -4, 9, -2, 20, -2] } }, 'app') === null);
{ const d = D(R(19), [], ty); check('the decision carries its evidence', d.cost.kind === 'a150' && d.proc.verdict === 'decision', d); }
{ const s = (u, d, k) => ({ u, d: { d, cost: k ? { kind: k } : null } }); const g = C.together([s('a', 'step', 'a150'), s('b', 'reinforce', 'a150'), s('c', 'hold', 'a150'), s('d', 'step', 'p5'), s('e', 'step', null), s('f', 'step', null)]); check('teach together: same shot, nobody who should be left alone', g.length === 1 && g[0].list.join() === 'a,b', g); }
{ const r = C.range([1, 2, 1, 2, 1, 2, 1, 2]); check('normal range by hand: mean and 2.66 x moving range', near(r.m, 1.5) && near(r.lo, 1.5 - 2.66) && near(r.hi, 1.5 + 2.66), r); check('no range under 8', C.range([1, 2]).lo === null && C.range([]).m === null); }
check('every kind has a name, a question and a drill topic in both languages', Object.keys(C.KINDS).length === 13 && Object.values(C.KINDS).every(k => ['name', 'ask'].every(f => k[f].length === 2 && k[f].every(x => x.length > 3)) && k.cond && k.part));

console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
