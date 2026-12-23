/* Level tables: what a shot costs a golfer of each level against the Tour, by distance.
   Used by the app (window.SGL) and by tests (node). The strokes between a level and the Tour per round are the
   published ones (the same BENCH_GAP the app uses for a whole round); here they are spread over the shots by
   distance, the way the data says they fall:
   - off the tee the gap grows with hole length (Broadie: a 90-golfer's tee baseline rises 0.66 strokes per 100 yd,
     the Tour's 0.41);
   - on approaches it grows with distance (Stagner: a scratch is 1.9x likelier than a 20 to hit from 100 yd, 4.9x from 200);
   - around the green it is flat;
   - on the green it follows the published make percentages by distance: a 3-footer costs an amateur almost nothing,
     a 5-footer a lot (67% against the Tour's 85%), and from 20 feet and beyond the three-putts start.
   Every weight averages 1 over a typical round, so a round still adds up to the published gap. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./coach-core.js')); else root.SGL = make(root.COACHCORE); })(this, function (CC) {
  var LEVELS = ['tour', 'scratch0', 's80', 's85', 's90', 's95', 's100'], HCP = { tour: -4, scratch0: 0, s80: 5, s85: 10, s90: 15, s95: 20, s100: 25 };
  /* strokes a round between a PGA Tour pro and each level, by part of the game (the app's BENCH_GAP, kept equal by a test) */
  var GAP = { scratch0: { ott: 1.12, app: 1.56, atg: 0.76, putt: 0.56 }, s80: { ott: 2.52, app: 3.51, atg: 1.71, putt: 1.26 }, s85: { ott: 3.77, app: 5.51, atg: 2.76, putt: 1.96 }, s90: { ott: 5.02, app: 7.51, atg: 3.81, putt: 2.66 }, s95: { ott: 6.32, app: 9.51, atg: 4.81, putt: 3.36 }, s100: { ott: 7.62, app: 11.51, atg: 5.81, putt: 4.06 } };
  /* shots of each kind in a typical round OF EACH LEVEL: 14 tee shots for all; approaches, short shots and putts grow with the score
     (putts from the level benchmarks; the rest fills the score minus about one penalty stroke per 10 over par). The per-shot allowance is
     the level's gap divided by ITS shot count, so a round of that level adds up to the published gap and a golfer is never paid for extra shots. */
  var N = { tour: { ott: 14, app: 22, atg: 6, putt: 29 }, scratch0: { ott: 14, app: 23, atg: 7, putt: 30 }, s80: { ott: 14, app: 26, atg: 9, putt: 30 }, s85: { ott: 14, app: 29, atg: 10, putt: 31 },
            s90: { ott: 14, app: 32, atg: 11, putt: 32 }, s95: { ott: 14, app: 34, atg: 12, putt: 33 }, s100: { ott: 14, app: 37, atg: 13, putt: 34 } };
  var num = function (x, d) { x = +x; return isFinite(x) ? x : d; };
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  /* the role of a shot, as the app reads it: first shot off the tee on a par 4 or 5 is 'ott'; inside the short-game distance 'atg'; the rest 'app' */
  function role(lie, dist, par, atg) { if (lie === 'putt') return 'putt'; if (lie === 'tee' && par !== 3) return 'ott'; return num(dist, 999) <= num(atg, 50) ? 'atg' : 'app'; }
  /* weights by distance, each averaging 1 over the typical round */
  var TYP_TEE = [300, 330, 350, 365, 380, 390, 400, 410, 425, 440, 470, 500, 520, 550], TYP_APP = [60, 70, 80, 90, 100, 105, 115, 120, 125, 130, 135, 140, 145, 150, 155, 160, 165, 170, 180, 190, 200, 210, 220, 95];
  var mean = function (f, L) { return L.reduce(function (a, d) { return a + f(d); }, 0) / L.length; };
  var rTee = function (d) { return clamp(1 + 0.69 * (num(d, 415) - 415) / 100, 0.3, 2.2); }, rApp = function (d) { return clamp(0.5 + 0.8 * (num(d, 140) - 50) / 150, 0.4, 1.7); };
  var TMEAN = mean(rTee, TYP_TEE), AMEAN = mean(rApp, TYP_APP);
  function wTee(d) { return rTee(d) / TMEAN; }
  function wApp(d) { return rApp(d) / AMEAN; }
  /* on the green: the shape of the published gap by distance (feet), normalised over the typical 31 putts of a round */
  var PS = [[1, 0], [2, 0.01], [3, 0.04], [4, 0.14], [5, 0.22], [6, 0.21], [8, 0.18], [10, 0.15], [12, 0.13], [15, 0.13], [20, 0.14], [25, 0.17], [30, 0.2], [40, 0.24], [50, 0.27], [60, 0.29], [80, 0.32]];
  function shape(d) { d = num(d, 10); var i = 0; while (i < PS.length - 1 && PS[i + 1][0] <= d) i++; var a = PS[i], b = PS[i + 1]; if (d <= a[0] || !b) return a[1]; return a[1] + (b[1] - a[1]) * (d - a[0]) / (b[0] - a[0]); }
  var TYP = [3, 2, 1, 4, 5, 6, 8, 10, 12, 15, 18, 20, 22, 25, 30, 35, 40, 45, 50, 2, 3, 1, 4, 6, 9, 14, 24, 2, 3, 1, 2];   /* the putts of a typical round */
  var PMEAN = TYP.reduce(function (a, d) { return a + shape(d); }, 0) / TYP.length;
  function wPutt(d) { return shape(d) / PMEAN; }
  /* strokes this shot costs a golfer of this level against the Tour (0 for the Tour itself). par and atg are optional. */
  function adjust(level, lie, dist, par, atg) {
    var G = GAP[level], n = N[level]; if (!G || !n) return 0;
    var r = role(lie, dist, par == null ? 4 : par, atg);
    if (r === 'putt') return G.putt / n.putt * wPutt(dist);
    if (r === 'ott') return G.ott / n.ott * wTee(dist);
    if (r === 'atg') return G.atg / n.atg;
    return G.app / n.app * wApp(dist);
  }
  /* the gap for any handicap: the named levels' table, interpolated between them, extended with the last slope beyond, 0 at the Tour */
  var PTS = [['tour', -4], ['scratch0', 0], ['s80', 5], ['s85', 10], ['s90', 15], ['s95', 20], ['s100', 25]], KEYS = ['ott', 'app', 'atg', 'putt'];
  function gapOf(level) { return level === 'tour' ? { ott: 0, app: 0, atg: 0, putt: 0 } : GAP[level]; }
  function gapAt(h) {
    h = num(h, 15); if (h <= -4) return gapOf('tour');
    var i = 1; while (i < PTS.length - 1 && PTS[i][1] < h) i++;
    var a = PTS[i - 1], b = PTS[i], t = (h - a[1]) / (b[1] - a[1]), ga = gapOf(a[0]), gb = gapOf(b[0]), out = {};
    if (t >= 0 && t <= 1 && h === b[1]) return KEYS.reduce(function (o, k) { o[k] = gb[k]; return o; }, {});
    KEYS.forEach(function (k) { out[k] = Math.round((ga[k] + (gb[k] - ga[k]) * t) * 1000) / 1000; });
    return out;
  }
  function expected(level, lie, dist, par, atg) { return CC.expected(lie, dist) + adjust(level, lie, dist, par, atg); }
  /* the level a golfer plays at, from a handicap (index or playing handicap); the app's own cut points */
  function of(h) { h = num(h, 15); return h <= -3 ? 'tour' : h <= 2.5 ? 'scratch0' : h <= 7.5 ? 's80' : h <= 12.5 ? 's85' : h <= 17.5 ? 's90' : h <= 22.5 ? 's95' : 's100'; }
  return { levels: LEVELS, hcp: HCP, gap: GAP, gapAt: gapAt, n: N, role: role, adjust: adjust, expected: expected, of: of, weights: { tee: wTee, app: wApp, putt: wPutt } };
});
