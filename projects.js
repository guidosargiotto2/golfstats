/* Improvement projects: one leak, eight rounds, one verdict. DMAIC underneath, golf on top; the golfer never sees the method's words.
   Define: the biggest leak (the worst skill row of the strokes-gained analysis) and a target of half its cost. Measure: the baseline, frozen at the
   start (mean and sigma of that skill's per-round strokes gained over the last 20 full rounds). Improve: the golfer plays and logs; each full
   round after the start adds its value. Control: at eight rounds the mean of the project is read against the baseline with the same rule the
   charts use, once: real change / no change yet / worse. Used by the app (window.PROJ) and by tests (node). */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.PROJ = make(); })(this, function () {
  var N = 8, MIN_COST = 0.3, MIN_BASE = 8, MIN_VERDICT = 4, MIN_GAIN = 0.3;
  var r1 = function (x) { return Math.round(x * 10) / 10; }, r2 = function (x) { return Math.round(x * 100) / 100; };
  var mean = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
  var sd = function (a) { var m = mean(a); return Math.sqrt(a.reduce(function (x, y) { return x + (y - m) * (y - m); }, 0) / a.length); };
  /* the leaks worth a project: rows with their sample that lose at least MIN_COST strokes a round, worst first */
  function candidates(rows) { return (rows || []).filter(function (o) { return o && o.ok && +o.per <= -MIN_COST; }).sort(function (a, b) { return a.per - b.per; })
    .map(function (o) { var cost = r1(-o.per); return { k: o.k, lbl: o.lbl, grp: o.grp, cost: cost, target: r1(cost / 2) }; }); }
  function propose(rows) { var c = candidates(rows); return c.length ? c[0] : null; }
  /* the frozen starting point: at least MIN_BASE per-round values of the leak */
  function baseline(values) { var v = (values || []).map(Number).filter(isFinite); if (v.length < MIN_BASE) return null; return { mean: r2(mean(v)), sd: r2(sd(v)), n: v.length }; }
  /* the verdict rule, applied once: the project mean against the baseline, two sigma of an n-round mean and never under MIN_GAIN strokes */
  function verdict(base, values) { var v = (values || []).map(Number).filter(isFinite), n = v.length;
    var thr = Math.max(MIN_GAIN, 2 * (+base.sd || 0) / Math.sqrt(Math.max(1, n)));
    if (n < MIN_VERDICT) return { v: 'none', n: n, mean: n ? r2(mean(v)) : null, thr: thr };
    var m = mean(v), d = m - base.mean;
    return { v: d >= thr ? 'real' : d <= -thr ? 'worse' : 'none', n: n, mean: r2(m), diff: r2(d), thr: thr }; }
  function start(o) { return { id: 'p' + Date.now().toString(36), startedAt: o.today, leak: { k: o.leak.k, lbl: o.leak.lbl, grp: o.leak.grp, cost: o.leak.cost }, ref: o.ref || 'tour',
    base: o.base, target: o.leak.target, rounds: [], drill: o.drill || null }; }
  /* a round counts once: 18 holes, logged with shots, dated on or after the start, while the project runs and has room */
  function eligible(P, r) { return !!(P && !P.closed && r && r.id && r.date && String(r.date) >= String(P.startedAt) && (r.holesPlayed == null || r.holesPlayed >= 18) && ((Array.isArray(r.holes) && r.holes.length) || (Array.isArray(r.hl) && r.hl.length))); }
  function addRound(P, r, v) { if (!eligible(P, r) || !isFinite(+v) || P.rounds.length >= N) return false; if (P.rounds.some(function (x) { return x.id === r.id; })) return false;
    P.rounds.push({ id: r.id, date: r.date, v: r2(+v) }); return true; }
  function removeRound(P, id) { if (!P || !P.rounds) return false; var n = P.rounds.length; P.rounds = P.rounds.filter(function (x) { return x.id !== id; }); return P.rounds.length < n; }
  function ready(P) { return !!(P && !P.closed && P.rounds.length >= N); }
  function close(P, today) { if (!P || P.closed) return P; var V = verdict(P.base, P.rounds.map(function (x) { return x.v; })); P.closed = { at: today, verdict: V.v, mean: V.mean, n: V.n }; return P; }
  /* words: the measurement standard's vocabulary; "worse" never blames */
  function say(P, lang) { var es = lang === 'es', T = function (a, b) { return es ? b : a; }; if (!P) return '';
    var name = P.leak.lbl ? (es ? P.leak.lbl[1] : P.leak.lbl[0]) : P.leak.k, f = function (x) { return (x < 0 ? '−' : '+') + Math.abs(x).toFixed(1); }, b = f(P.base.mean);
    if (P.closed) { var c = P.closed, m = c.mean == null ? '·' : f(c.mean);
      if (c.verdict === 'real') return T(name + ': <b>real change</b>. ' + b + ' → ' + m + ' strokes a round over ' + c.n + ' rounds. Keep what you did there.', name + ': <b>cambio real</b>. ' + b + ' → ' + m + ' golpes por vuelta en ' + c.n + ' vueltas. Mantené lo que hiciste ahí.');
      if (c.verdict === 'worse') return T(name + ': <b>worse</b> over these ' + c.n + ' rounds. ' + b + ' → ' + m + '. Something was different: ask yourself what.', name + ': <b>peor</b> en estas ' + c.n + ' vueltas. ' + b + ' → ' + m + '. Algo fue distinto: preguntate qué.');
      return T(name + ': <b>no change yet</b> after ' + c.n + ' round' + (c.n === 1 ? '' : 's') + '. ' + b + ' → ' + m + '. Either more rounds or a different drill.', name + ': <b>todavía sin cambio</b> después de ' + c.n + ' vuelta' + (c.n === 1 ? '' : 's') + '. ' + b + ' → ' + m + '. O más vueltas, o otro ejercicio.'); }
    var n = P.rounds.length, run = n ? f(mean(P.rounds.map(function (x) { return x.v; }))) : '·';
    if (!n) return T(name + ': baseline ' + b + ', target ' + f(P.base.mean + P.target) + '. Your next ' + N + ' full rounds count.', name + ': base ' + b + ', objetivo ' + f(P.base.mean + P.target) + '. Cuentan tus próximas ' + N + ' vueltas completas.');
    return T(name + ': baseline ' + b + ', target ' + f(P.base.mean + P.target) + ', so far ' + run + ' strokes a round after ' + n + ' of ' + N + ' rounds.', name + ': base ' + b + ', objetivo ' + f(P.base.mean + P.target) + ', hasta ahora ' + run + ' golpes por vuelta después de ' + n + ' de ' + N + ' vueltas.'); }
  return { N: N, MIN_COST: MIN_COST, MIN_BASE: MIN_BASE, candidates: candidates, propose: propose, baseline: baseline, verdict: verdict, start: start, eligible: eligible, addRound: addRound, removeRound: removeRound, ready: ready, close: close, say: say };
});
