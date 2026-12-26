/* Improvement projects (projects.js): one leak, 8 rounds, one verdict. Run: node design/test_projects.js */
const P = require('../projects.js');
let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (d === undefined ? '' : '  -> ' + JSON.stringify(d))); } };
const row = (k, per, ok, grp) => ({ k, lbl: [k + ' en', k + ' es'], grp: grp || 'a', per, ok: ok !== false, n: 30 });

/* propose: the worst row that costs at least 0.3 strokes a round and has its sample; target = half the cost */
const rows = [row('a100', -1.4), row('tee', -0.9, true, 't'), row('p5', -0.2), row('s0', -2.0, false, 's'), row('a150', 0.4)];
const pr = P.propose(rows);
check('proposes the worst leak with a sample', pr && pr.k === 'a100' && pr.grp === 'a', pr);
check('cost is the strokes lost a round, target half of it to 0.1', pr && pr.cost === 1.4 && pr.target === 0.7, pr);
check('candidates: every leak with a sample that costs 0.3 or more, worst first', P.candidates(rows).map(r => r.k).join() === 'a100,tee');
check('nothing to propose when no leak reaches 0.3', P.propose([row('a100', -0.2), row('tee', 0.1)]) === null);
check('a row without its sample is never proposed', P.propose([row('s0', -2.0, false)]) === null);

/* baseline: mean and sigma of the per-round values, at least 8 rounds */
const b = P.baseline([-1, -2, -1.5, -0.5, -2.5, -1, -1.2, -1.8, -0.9, -1.6]);
check('baseline needs 8 rounds', P.baseline([-1, -2, -1]) === null && b && b.n === 10);
check('baseline mean to 0.01', b && Math.abs(b.mean + 1.4) < 0.011, b);
check('baseline sigma is the standard deviation', b && Math.abs(b.sd - 0.5745) < 0.01, b);

/* verdict: against the frozen baseline, after 8 rounds */
const base = { mean: -1.4, sd: 0.6, n: 10 };
check('eight rounds at the old level: no change yet', P.verdict(base, [-1.3, -1.5, -1.4, -1.6, -1.2, -1.4, -1.5, -1.3]).v === 'none');
check('eight rounds 0.8 better on average: real change', P.verdict(base, [-0.5, -0.7, -0.4, -0.8, -0.6, -0.5, -0.7, -0.6]).v === 'real');
check('eight rounds 0.8 worse on average: worse', P.verdict(base, [-2.3, -2.1, -2.4, -2.0, -2.2, -2.3, -2.1, -2.2]).v === 'worse');
check('a small gain under 0.3 strokes is never "real", whatever the sigma', P.verdict({ mean: -1.4, sd: 0.1, n: 10 }, [-1.2, -1.2, -1.2, -1.2, -1.2, -1.2, -1.2, -1.2]).v === 'none');
check('fewer than 4 rounds: no verdict but "no change yet"', P.verdict(base, [-0.2, -0.1]).v === 'none');
check('the threshold is 2 sigma of the 8-round mean, at least 0.3', Math.abs(P.verdict(base, [-1, -1, -1, -1, -1, -1, -1, -1]).thr - Math.max(0.3, 2 * 0.6 / Math.sqrt(8))) < 1e-9);

/* the record: start, rounds in, close */
const start = P.start({ leak: pr, ref: 'goal', base: b, drill: 'd1', today: '2026-12-24' });
check('a started project is running with no rounds', start && start.rounds.length === 0 && !start.closed && start.target === 0.7 && start.leak.k === 'a100' && start.startedAt === '2026-12-24');
const okAdd = P.addRound(start, { id: 'r1', date: '2026-12-25', holesPlayed: 18, holes: [{}] }, -1.0);
check('a full logged round after the start counts', okAdd === true && start.rounds.length === 1 && start.rounds[0].v === -1.0);
check('a nine-hole round does not count', P.addRound(start, { id: 'r2', date: '2026-12-26', holesPlayed: 9, holes: [{}] }, -1) === false && start.rounds.length === 1);
check('a round dated before the start does not count', P.addRound(start, { id: 'r3', date: '2026-12-01', holesPlayed: 18, holes: [{}] }, -1) === false);
check('an imported round (no shots) does not count', P.addRound(start, { id: 'r4', date: '2026-12-27', holesPlayed: 18 }, -1) === false);
check('a round kept in the compact shot form (hl) counts', P.eligible(start, { id: 'h1', date: '2026-12-26', holesPlayed: 18, hl: [[4, 4, 't380f150p20']] }) === true);
check('the same round twice counts once', P.addRound(start, { id: 'r1', date: '2026-12-25', holesPlayed: 18, holes: [{}] }, -1.0) === false && start.rounds.length === 1);
P.removeRound(start, 'r1');
check('a deleted round leaves the project', start.rounds.length === 0);
for (let i = 0; i < 8; i++) P.addRound(start, { id: 'q' + i, date: '2027-01-0' + (i + 1), holesPlayed: 18, holes: [{}] }, -0.5);
check('the project fills to 8 and no more', start.rounds.length === 8 && P.addRound(start, { id: 'q9', date: '2027-01-09', holesPlayed: 18, holes: [{}] }, -0.5) === false);
check('full: the verdict is ready', P.ready(start) === true);
const closed = P.close(start, '2027-01-06');
check('closing records the verdict and the project mean', closed.closed && closed.closed.verdict === 'real' && Math.abs(closed.closed.mean + 0.5) < 1e-9 && closed.closed.at === '2027-01-06');
check('a closed project takes no more rounds', P.addRound(closed, { id: 'z', date: '2027-01-07', holesPlayed: 18, holes: [{}] }, 0) === false);

/* words */
const en = P.say(closed, 'en'), es = P.say(closed, 'es');
check('real change says so and asks to keep what was done', /real change/.test(en) && /Keep what you did/.test(en) && /cambio real/.test(es), en);
const early = P.start({ leak: pr, ref: 'goal', base: b, drill: 'd1', today: '2026-12-24' }); P.addRound(early, { id: 'e1', date: '2026-12-25', holesPlayed: 18, holes: [{}] }, -1.3);
check('running: baseline, target and the count so far', /baseline −1\.4, target −0\.7, so far −1\.3 .* 1 of 8 rounds/.test(P.say(early, 'en')) && /1 de 8 vueltas/.test(P.say(early, 'es')), P.say(early, 'en'));
const w = P.close(P.start({ leak: pr, ref: 'goal', base: b, drill: 'd1', today: '2026-12-24' }), '2026-12-30');
check('just started: baseline and target, the next 8 rounds count', /Your next 8 full rounds count/.test(P.say(P.start({ leak: pr, ref: 'goal', base: b, drill: 'd1', today: '2026-12-24' }), 'en')));
check('closed early with no rounds: no change yet', w.closed.verdict === 'none' && /no change yet/.test(P.say(w, 'en')));
check('"worse" never blames: asks what was different', /Something was different/.test(P.say(Object.assign({}, closed, { closed: { verdict: 'worse', mean: -2.2, at: 'x' } }), 'en')));
/* the swings project: the typical miss from your own average, read the same way. A round's value is minus its miss from the frozen centre, so "higher" means tighter */
const stps = [4, 9, 2, 12, 6, 1, 8, 10, 3, 7];   // mean 6.2, misses 2.2 2.8 4.2 5.8 0.2 5.2 1.8 3.8 3.2 0.8 → typical 3.0
const sb = P.spreadBaseline(stps, 1.8);
check('spread baseline: the centre, the typical miss and the goal level\'s typical miss (0.8 sigma)', sb && sb.centre === 6.2 && sb.mean === -3 && sb.goalMiss === 1.44 && sb.n === 10, sb);
check('spread baseline needs 8 rounds', P.spreadBaseline([1, 2, 3], 2) === null);
check('a round\'s value is minus its miss from the centre', P.spreadValue(sb, 9.2) === -3 && P.spreadValue(sb, 6.2) === 0);
const sp = P.startSpread({ base: sb, ref: 'goal', drill: 'd1', today: '2026-12-24', where: { k: 'Mistakes: 3-putts', lbl: ['three-putts', 'tres putts'] } });
check('the swings project targets halfway from the typical miss to the goal level\'s', sp.kind === 'spread' && sp.target === 0.8 && sp.where.k === 'Mistakes: 3-putts', sp);
check('just started, in golf words: typical miss, goal level, target', /miss your average by 3\.0 strokes.*golfer at your goal level.*1\.4.*[Tt]arget 2\.2/.test(P.say(sp, 'en')) && /3,0|3\.0/.test(P.say(sp, 'es')), P.say(sp, 'en'));
for (let i = 0; i < 8; i++) P.addRound(sp, { id: 's' + i, date: '2027-01-0' + (i + 1), holesPlayed: 18, holes: [{}] }, -1.2);
const spc = P.close(sp, '2027-01-09');
check('tighter rounds close as real change, said as a tighter game', spc.closed.verdict === 'real' && /tighter/.test(P.say(spc, 'en')) && /3\.0 → 1\.2/.test(P.say(spc, 'en')), P.say(spc, 'en'));
check('wider is said as wider, never blamed', /[Ww]ider/.test(P.say(Object.assign({}, spc, { closed: { verdict: 'worse', mean: -4.4, n: 8, at: 'x' } }), 'en')));
/* the bigger job: the average when its gap passes one sigma of the goal level; the swings when the width is 1.3 times the goal's */
check('jobOf: both, spread, average, none', P.jobOf(3, 2.4, 1.4) === 'both' && P.jobOf(1, 2.4, 1.4) === 'spread' && P.jobOf(3, 2.4, 1.1) === 'average' && P.jobOf(1, 2.4, 1.1) === 'none');

const sp2 = P.startSpread({ base: sb, ref: 'goal', drill: null, today: '2026-12-24', where: null });
check('to the coach, the same words about the golfer', /Their rounds miss their average/.test(P.say(sp2, 'en', 'they')) && /Keep what they did/.test(P.say(closed, 'en', 'they')) && /Sus vueltas se desvían de su promedio/.test(P.say(sp2, 'es', 'they')) && !/\byour\b|\bYour\b/.test(P.say(closed, 'en', 'they')), [P.say(sp, 'en', 'they'), P.say(closed, 'en', 'they')]);
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
