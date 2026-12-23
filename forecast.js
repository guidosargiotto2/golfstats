/* The forecast: what the golfer's next round will likely be, from their own last 20 full rounds. A Monte Carlo of
   2000 rounds on the course's pars: every hole draws a score to par from the golfer's own distribution on that par
   (par 3s, 4s and 5s kept apart), plus a day effect: the part of the swing between round totals that independent holes
   do not explain (good days and bad days), drawn once per simulated round. Out come the expected score, the 10–90% band,
   the odds of breaking 80/90/100 and the floor: the 80th percentile, the score beaten 8 times in 10. Five full rounds at
   least; provisional under 12. Used by the app (window.FORECAST) and by tests (node). */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.FORECAST = make(); })(this, function () {
  var LAST = 20, MIN = 5, PROV = 12, SIMS = 2000;
  var variance = function (a) { var m = a.reduce(function (x, y) { return x + y; }, 0) / a.length; return a.reduce(function (x, y) { return x + (y - m) * (y - m); }, 0) / Math.max(1, a.length - 1); };
  var num = function (x) { x = +x; return isFinite(x) ? x : null; };
  /* the hole scores of a round as [[par, score], …], only when every hole has both; null otherwise */
  function holes(r) { if (!r || !Array.isArray(r.hp) || !Array.isArray(r.hs) || r.hp.length !== 18 || r.hs.length !== 18) return null;
    var out = []; for (var i = 0; i < 18; i++) { var p = num(r.hp[i]), s = num(r.hs[i]); if (p == null || s == null || p < 3 || p > 6 || s < 1 || s > 15) return null; out.push([p, s]); } return out; }
  /* a small deterministic generator, so the same rounds give the same forecast */
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function forecast(rounds, pars, seed) {
    if (!Array.isArray(pars) || pars.length !== 18) return null;
    var full = (rounds || []).map(function (r) { var H = holes(r); return H ? { date: String((r && r.date) || ''), H: H, total: H.reduce(function (a, x) { return a + x[1]; }, 0) } : null; }).filter(Boolean);
    full.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); full = full.slice(-LAST);
    if (full.length < MIN) return { need: MIN - full.length, n: full.length };
    /* score to par on each par, from the golfer's own holes */
    var byPar = { 3: [], 4: [], 5: [] };
    full.forEach(function (r) { r.H.forEach(function (x) { var k = x[0] >= 5 ? 5 : x[0] <= 3 ? 3 : 4; byPar[k].push(x[1] - x[0]); }); });
    var pool = function (p) { var k = p >= 5 ? 5 : p <= 3 ? 3 : 4, a = byPar[k]; if (a.length >= 8) return a; return byPar[3].concat(byPar[4], byPar[5]); };   /* a par with few holes borrows from all */
    var pools = pars.map(function (p) { return pool(+p); }), r = rng(seed || 7), totals = new Array(SIMS), parT = pars.reduce(function (a, p) { return a + (+p); }, 0);
    for (var i = 0; i < SIMS; i++) { var t = parT; for (var h = 0; h < 18; h++) { var a = pools[h]; t += a[Math.floor(r() * a.length)]; } totals[i] = t; }
    /* the day effect: the swing of the real totals beyond what independent holes give; added to every simulated round as one normal draw */
    var realV = variance(full.map(function (x) { return x.total; })), holeV = variance(totals), day = Math.sqrt(Math.max(0, realV - holeV));
    if (day > 0) for (i = 0; i < SIMS; i++) { var u1 = r() || 1e-9, u2 = r(); totals[i] += Math.round(day * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)); }
    totals.sort(function (a, b) { return a - b; });
    var q = function (p) { return totals[Math.min(SIMS - 1, Math.floor(p * SIMS))]; }, mean = totals.reduce(function (a, b) { return a + b; }, 0) / SIMS;
    var pBreak = {}; [80, 90, 100].forEach(function (b) { pBreak[b] = totals.filter(function (t) { return t < b; }).length / SIMS; });
    var floor = q(0.8);   /* beaten (at or under) 8 times in 10 */
    var bp = {}; [3, 4, 5].forEach(function (k) { var a = byPar[k]; bp[k] = { n: a.length, avg: a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null }; });
    return { n: full.length, prov: full.length < PROV, par: parT, expected: Math.round(mean * 10) / 10, p10: q(0.1), p50: q(0.5), p90: q(0.9), q80: floor, pBreak: pBreak, floor: floor, day: Math.round(day * 10) / 10, byPar: bp, last: full[full.length - 1].total };
  }
  /* the next barrier worth talking about: the lowest of 80/90/100 the golfer breaks between 5% and 85% of the time; failing that, the first still out of reach */
  function barrier(F) { var bs = [80, 90, 100], i; for (i = 0; i < bs.length; i++) if (F.pBreak[bs[i]] >= 0.05 && F.pBreak[bs[i]] < 0.85) return bs[i]; for (i = 0; i < bs.length; i++) if (F.pBreak[bs[i]] < 0.85) return bs[i]; return null; }
  function say(F, lang) { var es = lang === 'es', T = function (a, b) { return es ? b : a; }; if (!F) return '';
    if (F.need) return T('Five full 18-hole rounds and the forecast starts: ' + F.need + ' to go.', 'Con cinco vueltas completas de 18 hoyos arranca el pronóstico: faltan ' + F.need + '.');
    var b = barrier(F), s = T('Expect about ' + Math.round(F.expected) + ', most likely between ' + F.p10 + ' and ' + F.p90 + '.', 'Esperá alrededor de ' + Math.round(F.expected) + ', lo más probable entre ' + F.p10 + ' y ' + F.p90 + '.');
    if (b) s += ' ' + T('Breaking ' + b + ': ' + Math.round(100 * F.pBreak[b]) + '% of the time.', 'Bajar de ' + b + ': ' + Math.round(100 * F.pBreak[b]) + '% de las veces.');
    s += ' ' + T('8 in 10 rounds you finish at ' + F.floor + ' or better.', '8 de cada 10 vueltas terminás en ' + F.floor + ' o mejor.');
    if (F.prov) s += ' ' + T('Provisional: ' + F.n + ' rounds so far, firm from ' + PROV + '.', 'Provisorio: ' + F.n + ' vueltas hasta ahora, firme desde ' + PROV + '.');
    return s; }
  return { forecast: forecast, say: say, barrier: barrier, holes: holes, LAST: LAST, MIN: MIN, PROV: PROV, SIMS: SIMS };
});
