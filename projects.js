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
  /* the swings project: the same rule on a different number. A round's value is minus its miss from the frozen centre (your average at the start),
     so the mean of the values is minus the typical miss and "higher" means tighter. The goal level's typical miss is 0.8 of its sigma (a normal spread). */
  function spreadBaseline(stps, goalSig) { var v = (stps || []).map(Number).filter(isFinite); if (v.length < MIN_BASE) return null;
    var c = r2(mean(v)), d = v.map(function (x) { return -Math.abs(x - c); }); return { centre: c, mean: r2(mean(d)), sd: r2(sd(d)), n: v.length, goalMiss: r2(0.8 * (+goalSig || 0)) }; }
  function spreadValue(base, stp) { return r2(-Math.abs(+stp - base.centre)); }
  function startSpread(o) { var miss = -o.base.mean, tgt = Math.max(MIN_GAIN, r1((miss - o.base.goalMiss) / 2));
    return { id: 'p' + Date.now().toString(36), kind: 'spread', startedAt: o.today, leak: { k: 'Score to par', lbl: ['fewer bad days', 'menos días malos'], grp: 'sc', cost: r1(miss) }, ref: o.ref || 'goal',
      base: o.base, target: tgt, rounds: [], drill: o.drill || null, where: o.where || null }; }
  /* the bigger job against the goal: the average when its gap passes one sigma of the goal level, the swings when your width is 1.3 times the goal's */
  function jobOf(gapC, sig, ratio) { var c = gapC > sig, s = ratio >= 1.3; return c && s ? 'both' : s ? 'spread' : c ? 'average' : 'none'; }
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
  /* the same words to the coach, about the golfer: 'their' for 'your' */
  var THEY = [[/\bYour\b/g, 'Their'], [/\byour\b/g, 'their'], [/\byou did\b/g, 'they did'], [/\bask yourself\b/g, 'ask them'], [/\bTus\b/g, 'Sus'], [/\btus\b/g, 'sus'], [/\btu\b/g, 'su'], [/\bhiciste\b/g, 'hizo'], [/\bpreguntate\b/g, 'preguntale'], [/\bMantené\b/g, 'Que mantenga'], [/\bsostené\b/g, 'que sostenga']];
  function say(P, lang, who) { if (who === 'they') return THEY.reduce(function (t, r) { return t.replace(r[0], r[1]); }, say(P, lang));
    var es = lang === 'es', T = function (a, b) { return es ? b : a; }; if (!P) return '';
    var name = P.leak.lbl ? (es ? P.leak.lbl[1] : P.leak.lbl[0]) : P.leak.k, f = function (x) { return (x < 0 ? '−' : '+') + Math.abs(x).toFixed(1); }, b = f(P.base.mean);
    if (P.kind === 'spread') return saySpread(P, es, T);
    if (P.closed) { var c = P.closed, m = c.mean == null ? '·' : f(c.mean);
      if (c.verdict === 'real') return T(name + ': <b>real change</b>. ' + b + ' → ' + m + ' strokes a round over ' + c.n + ' rounds. Keep what you did there.', name + ': <b>cambio real</b>. ' + b + ' → ' + m + ' golpes por vuelta en ' + c.n + ' vueltas. Mantené lo que hiciste ahí.');
      if (c.verdict === 'worse') return T(name + ': <b>worse</b> over these ' + c.n + ' rounds. ' + b + ' → ' + m + '. Something was different: ask yourself what.', name + ': <b>peor</b> en estas ' + c.n + ' vueltas. ' + b + ' → ' + m + '. Algo fue distinto: preguntate qué.');
      return T(name + ': <b>no change yet</b> after ' + c.n + ' round' + (c.n === 1 ? '' : 's') + '. ' + b + ' → ' + m + '. Either more rounds or a different drill.', name + ': <b>todavía sin cambio</b> después de ' + c.n + ' vuelta' + (c.n === 1 ? '' : 's') + '. ' + b + ' → ' + m + '. O más vueltas, o otro ejercicio.'); }
    var n = P.rounds.length, run = n ? f(mean(P.rounds.map(function (x) { return x.v; }))) : '·';
    if (!n) return T(name + ': baseline ' + b + ', target ' + f(P.base.mean + P.target) + '. Your next ' + N + ' full rounds count.', name + ': base ' + b + ', objetivo ' + f(P.base.mean + P.target) + '. Cuentan tus próximas ' + N + ' vueltas completas.');
    return T(name + ': baseline ' + b + ', target ' + f(P.base.mean + P.target) + ', so far ' + run + ' strokes a round after ' + n + ' of ' + N + ' rounds.', name + ': base ' + b + ', objetivo ' + f(P.base.mean + P.target) + ', hasta ahora ' + run + ' golpes por vuelta después de ' + n + ' de ' + N + ' vueltas.'); }
  function saySpread(P, es, T) { var a = function (x) { return Math.abs(x).toFixed(1); }, miss = a(P.base.mean), g = a(P.base.goalMiss), tgt = a(-P.base.mean - P.target), n = P.rounds.length;
    if (P.closed) { var c = P.closed, m = c.mean == null ? '·' : a(c.mean);
      if (c.verdict === 'real') return T('<b>Real change: a tighter game.</b> Your typical miss from your average went ' + miss + ' → ' + m + ' strokes over ' + c.n + ' rounds. Keep what you did there.', '<b>Cambio real: un juego más parejo.</b> Tu desvío típico de tu promedio pasó de ' + miss + ' a ' + m + ' golpes en ' + c.n + ' vueltas. Mantené lo que hiciste ahí.');
      if (c.verdict === 'worse') return T('<b>Wider</b> over these ' + c.n + ' rounds: ' + miss + ' → ' + m + ' strokes from your average. Something was different: ask yourself what.', '<b>Más disperso</b> en estas ' + c.n + ' vueltas: de ' + miss + ' a ' + m + ' golpes de tu promedio. Algo fue distinto: preguntate qué.');
      return T('<b>No change yet</b> after ' + c.n + ' round' + (c.n === 1 ? '' : 's') + ': ' + miss + ' → ' + m + ' strokes from your average. Either more rounds or a different habit.', '<b>Todavía sin cambio</b> después de ' + c.n + ' vuelta' + (c.n === 1 ? '' : 's') + ': de ' + miss + ' a ' + m + ' golpes de tu promedio. O más vueltas, u otro hábito.'); }
    var head = T('Your rounds miss your average by ' + miss + ' strokes, typically; a golfer at your goal level misses by ' + g + '. Target ' + tgt + '.', 'Tus vueltas se desvían de tu promedio ' + miss + ' golpes, típicamente; un golfista de tu nivel objetivo se desvía ' + g + '. Objetivo ' + tgt + '.');
    if (!n) return head + ' ' + T('Your next ' + N + ' full rounds count.', 'Cuentan tus próximas ' + N + ' vueltas completas.');
    return head + ' ' + T('So far ' + a(mean(P.rounds.map(function (x) { return x.v; }))) + ' after ' + n + ' of ' + N + ' rounds.', 'Hasta ahora ' + a(mean(P.rounds.map(function (x) { return x.v; }))) + ' después de ' + n + ' de ' + N + ' vueltas.'); }
  return { N: N, spreadBaseline: spreadBaseline, spreadValue: spreadValue, startSpread: startSpread, jobOf: jobOf, MIN_COST: MIN_COST, MIN_BASE: MIN_BASE, candidates: candidates, propose: propose, baseline: baseline, verdict: verdict, start: start, eligible: eligible, addRound: addRound, removeRound: removeRound, ready: ready, close: close, say: say };
});
