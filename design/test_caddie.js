/* Checks on the caddie (caddie.js). Run:  node design/test_caddie.js
   From the shots a golfer logs with a club and where they finished, the caddie learns each club's carry, its bias and
   its spread, and says which club to take off the tee and where to aim. */
const K = require('../caddie.js');
let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (d === undefined ? '' : '  -> ' + JSON.stringify(d))); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
const rng = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = r => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
/* a golfer: a driver that carries 235 with a 9 yard pull (left) and 22 yards of spread, 15% of them penalties; a 3 wood 212, straight, 12 yards of spread, no penalties */
function rounds(n, seed) {
  const r = rng(seed), out = [];
  for (let k = 0; k < n; k++) {
    const holes = [];
    for (let h = 0; h < 18; h++) {
      const par = h % 6 === 2 ? 3 : h % 6 === 5 ? 5 : 4, yd = par === 3 ? 170 : par === 5 ? 520 : 395, club = h % 2 ? 'Dr' : '3W';
      const shots = [];
      if (par === 3) { shots.push({ lie: 'tee', dist: yd, club: '6i' }); }
      else {
        const carry = club === 'Dr' ? 235 + gauss(r) * 10 : 212 + gauss(r) * 8, lat = club === 'Dr' ? -9 + gauss(r) * 22 : 0 + gauss(r) * 12, pen = club === 'Dr' && r() < 0.15 ? 1 : 0;
        const s = { lie: 'tee', dist: yd, club, pen, dispYd: Math.round(Math.abs(lat)), disp: Math.abs(lat) < 5 ? 'ok' : lat < 0 ? 'L' : 'R' };
        shots.push(s);
        const left = Math.max(30, Math.round(yd - carry)), lie = pen ? 'rough' : Math.abs(lat) <= 16 ? 'fw' : 'rough';
        shots.push({ lie, dist: left, club: '7i' });
      }
      shots.push({ lie: 'putt', dist: 20 }); shots.push({ lie: 'putt', dist: 2 });
      holes.push({ par, yd, shots });
    }
    out.push({ date: '2026-0' + (1 + k % 9) + '-' + String(10 + k).slice(-2), holes });
  }
  return out;
}
const R = rounds(12, 7), B = K.bag(R);

console.log('\nWhat the caddie learns');
check('two tee clubs, each from its own shots', B.Dr && B['3W'] && B.Dr.tee >= 60 && B['3W'].tee >= 60, Object.keys(B));
check('the driver carries about 235, the 3 wood about 212', near(B.Dr.carry, 235, 6) && near(B['3W'].carry, 212, 6), [B.Dr.carry, B['3W'].carry]);
check('the driver pulls about 9 yards left', near(B.Dr.bias, -9, 4), B.Dr.bias);
check('and spreads about 22 yards, the 3 wood about 12', near(B.Dr.sd, 22, 5) && near(B['3W'].sd, 12, 4), [B.Dr.sd, B['3W'].sd]);
check('the driver finds a penalty about 15% of the time', near(B.Dr.pen, 0.15, 0.06) && B['3W'].pen === 0, [B.Dr.pen, B['3W'].pen]);
check('an iron off a par 3 is not a tee club', !B['6i'] || !B['6i'].tee, B['6i']);

console.log('\nThe tee decision');
const d395 = K.tee(B, 395, 4, 's90'), d520 = K.tee(B, 520, 5, 's90');
check('on a 395 yard par 4 the straight 3 wood beats a wild driver', d395.best.club === '3W', d395.list.map(x => [x.club, x.e.toFixed(2)]));
check('expected strokes come with each club, driver included', d395.list.length === 2 && d395.list.every(x => isFinite(x.e) && x.e > 3 && x.e < 6), d395.list);
check('the gap between the two is said in strokes', d395.gain > 0 && d395.gain < 1, d395.gain);
check('the driver is told to aim right of centre to undo its pull', d395.list.filter(x => x.club === 'Dr')[0].aim > 5, d395.list);
check('the 3 wood is aimed at the middle', Math.abs(d395.list.filter(x => x.club === '3W')[0].aim) < 3, d395.list);
check('fairway odds: higher for the 3 wood', d395.list.filter(x => x.club === '3W')[0].pFw > d395.list.filter(x => x.club === 'Dr')[0].pFw);
check('a long par 5 narrows the gap or flips it', d520.gain < d395.gain + 0.3, [d395.gain, d520.gain]);
check('a level with no table still answers', K.tee(B, 395, 4, 'goal').best && K.tee(B, 395, 4, 'tour').best);

console.log('\nToo little to say');
const few = K.bag(rounds(2, 3));
check('under 12 shots a club has no verdict', !K.tee(few, 395, 4, 's90').best || K.tee(few, 395, 4, 's90').list.every(x => x.n >= 12), K.tee(few, 395, 4, 's90'));
check('nothing logged: an empty bag, an empty answer', Object.keys(K.bag([])).length === 0 && K.tee({}, 395, 4, 's90').best == null);
check('malformed rounds do not throw', [null, {}, { holes: 'x' }, { holes: [null, { shots: [null, { lie: 'tee' }] }] }].every(r => { try { K.bag([r]); return true; } catch (e) { return false; } }));

console.log('\nThe words');
const w = K.say(d395, 'es'), e = K.say(d395, 'en');
check('says the club, the aim and the gain, in Spanish', /3W/.test(w) && /centro|medio/.test(w) && /golpe/.test(w), w);
check('and in English', /3W/.test(e) && /middle|centre/.test(e) && /stroke/.test(e), e);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;
