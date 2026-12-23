/* The caddie: from the shots a golfer logs with a club and where they finished, each club's carry, bias and spread,
   and from those which club to take off the tee and where to aim. Used by the app (window.CADDIE) and by tests (node).
   The decision is DECADE's: expected strokes of each club = 1 + P(fairway)·E(fairway, what is left) + P(rough)·E(rough, left)
   + P(penalty)·(E(rough, left) + 1), where the fairway is a 32 yard corridor, the odds come from the club's own bias and
   spread (normal), the penalty share is the club's own off the tee, and E is the golfer's own level table (sg-levels.js).
   Aim = minus the bias: a club that pulls 9 yards is aimed 9 yards right of the middle. A club needs 12 tee shots to be judged. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./sg-levels.js')); else root.CADDIE = make(root.SGL); })(this, function (SGL) {
  var MIN = 12, HALF = 16;   /* shots a club needs; half the fairway corridor, yards */
  var num = function (x) { x = +x; return isFinite(x) ? x : null; };
  var norm = function (x) { var m = String(x || '').trim(), u = m.toUpperCase().replace(/\s+/g, ' '), r;
    if (/^(DR|D|DRIVER)$/.test(u) || /^DRIVER/.test(u)) return 'Dr'; if ((r = u.match(/^(\d+)\s*(W|WOOD)$/))) return r[1] + 'W'; if ((r = u.match(/^(\d+)\s*(H|HY|HYB|HYBRID)$/))) return r[1] + 'H';
    if ((r = u.match(/^(\d)\s*(I|IRON)?$/))) return r[1] + 'i'; if (/^(PW|P|PITCHING WEDGE)$/.test(u)) return 'PW'; if (/^(GW|AW|G|A|GAP WEDGE|APPROACH WEDGE)$/.test(u)) return 'GW';
    if (/^(SW|S|SAND WEDGE)$/.test(u)) return 'SW'; if (/^(LW|L|LOB WEDGE)$/.test(u)) return 'LW'; if ((r = u.match(/^(\d{2})°?$/))) return r[1] + '°'; if (/^(PT|PUTTER)$/.test(u)) return 'Pt'; return m; };
  var median = function (a) { if (!a.length) return null; var b = a.slice().sort(function (x, y) { return x - y; }), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; };
  var mean = function (a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : null; };
  var sdev = function (a) { if (a.length < 2) return null; var m = mean(a); return Math.sqrt(a.reduce(function (s, v) { return s + (v - m) * (v - m); }, 0) / (a.length - 1)); };
  /* where a shot finished, left (-) or right (+) of the target, from the miss the golfer typed; a diagonal miss (short-left, long-right) is split */
  function lateral(s) { var c = String(s.disp || ''), y = num(s.dispYd); if (c === 'ok') return 0; if (y == null) return null; var lr = /L$/.test(c) && c !== 'LO' ? -1 : /R$/.test(c) ? 1 : 0; if (!lr) return null; return lr * y * (/^(SL|SR|GL|GR|LL|LR)$/.test(c) ? 0.707 : 1); }
  /* each club from the rounds: tee shots on par 4s and 5s (carry, lateral finish, penalty), plus every full shot's carry */
  function bag(rounds) {
    var C = {};
    (rounds || []).forEach(function (r) { if (!r || !Array.isArray(r.holes)) return;
      r.holes.forEach(function (h) { if (!h || !Array.isArray(h.shots)) return; var S = h.shots.filter(function (x) { return x && x.conf !== false; });
        S.forEach(function (s, i) { if (!s || !s.club || s.lie === 'putt' || s.lie === 'rec') return; var c = norm(s.club); if (!c || c === 'Pt') return;
          var o = C[c] = C[c] || { club: c, n: 0, tee: 0, carries: [], lats: [], pens: 0, fw: 0, rough: 0, sand: 0 };
          o.n++; var nx = S[i + 1], d = num(s.dist), pen = (+s.pen || 0) > 0;
          if (d != null && nx && nx.lie !== 'tee' && !pen) { var left = nx.lie === 'putt' ? (num(nx.dist) || 0) / 3 : num(nx.dist); if (left != null && d - left > 0) o.carries.push(d - left); }
          if (i === 0 && s.lie === 'tee' && (+h.par || 4) !== 3) { o.tee++; if (pen) o.pens++; else if (nx) { if (nx.lie === 'fw') o.fw++; else if (nx.lie === 'sand') o.sand++; else o.rough++; }
            var lat = lateral(s); if (lat != null && !pen) o.lats.push(lat); } }); }); });
    var out = {};
    Object.keys(C).forEach(function (k) { var o = C[k]; if (!o.n) return;
      out[k] = { club: k, n: o.n, tee: o.tee, carry: median(o.carries), bias: o.lats.length >= 5 ? mean(o.lats) : 0, sd: o.lats.length >= 5 ? sdev(o.lats) : null, lats: o.lats.length, pen: o.tee ? o.pens / o.tee : 0, fwSeen: o.tee ? o.fw / o.tee : null }; });
    return out;
  }
  /* the normal distribution, for the odds of a corridor */
  function Phi(z) { var t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (((((1.330274 * t - 1.821256) * t + 1.781478) * t - 0.3565638) * t + 0.3193815) * t); return z > 0 ? 1 - p : p; }
  var SD0 = { Dr: 24, W: 18, H: 15, i: 13 };   /* the spread assumed until a club shows its own (5 typed misses) */
  function sdOf(o) { if (o.sd != null && o.sd > 2) return o.sd; var k = o.club === 'Dr' ? 'Dr' : /W$/.test(o.club) ? 'W' : /H$/.test(o.club) ? 'H' : 'i'; return SD0[k]; }
  function E(level, lie, d) { try { if (SGL && SGL.gap && SGL.gap[level]) return SGL.expected(level, lie, d, 4, 50); return SGL.expected('tour', lie, d, 4, 50); } catch (e) { return null; } }
  /* which club off the tee of a hole of this length, for a golfer of this level: every tee club with 12 shots, best first */
  function tee(B, yd, par, level) {
    yd = num(yd) || 400; var list = [];
    Object.keys(B || {}).forEach(function (k) { var o = B[k]; if (!o || o.tee < MIN || o.carry == null || /i$|°|W$|PW|GW|SW|LW/.test(k) && !/^(Dr|\dW|\dH)$/.test(k)) return;
      var sd = sdOf(o), bias = o.bias || 0, aim = Math.abs(bias) >= 3 && o.lats >= MIN ? -bias : 0, mu = bias + aim;   /* aimed to undo the bias, the pattern sits centred */
      var pFw = Phi((HALF - mu) / sd) - Phi((-HALF - mu) / sd), pPen = Math.min(0.6, o.pen), pRough = Math.max(0, 1 - pFw - pPen), left = Math.max(20, yd - o.carry);
      var eFw = E(level, 'fw', left), eRo = E(level, 'rough', left); if (eFw == null || eRo == null) return;
      var e = 1 + pFw * eFw + pRough * eRo + pPen * (eRo + 1);
      list.push({ club: k, n: o.tee, carry: Math.round(o.carry), left: Math.round(left), aim: Math.round(aim), bias: Math.round(bias), sd: Math.round(sd), pFw: pFw, pPen: pPen, e: e }); });
    list.sort(function (a, b) { return a.e - b.e; });
    var best = list[0] || null, second = list[1] || null;
    return { yd: yd, par: par, level: level, best: best, list: list, gain: best && second ? second.e - best.e : 0 };
  }
  /* one line for the golfer, in their language */
  function say(d, lang) { var es = lang === 'es', T = function (a, b) { return es ? b : a; }; if (!d || !d.best) return '';
    var b = d.best, dir = b.aim === 0 ? T('aim at the middle', 'apuntá al centro') : b.aim > 0 ? T('aim ' + b.aim + ' yd right of the middle', 'apuntá ' + b.aim + ' yd a la derecha del centro') : T('aim ' + (-b.aim) + ' yd left of the middle', 'apuntá ' + (-b.aim) + ' yd a la izquierda del centro');
    var s = b.club + ', ' + dir + ' (' + b.e.toFixed(2) + ' ' + T('strokes expected', 'golpes esperados') + (d.list[1] ? '; ' + d.list[1].club + ' ' + d.list[1].e.toFixed(2) : '') + ')';
    if (d.gain >= 0.03 && d.list[1]) s += '. ' + T('That is ' + d.gain.toFixed(2) + ' strokes a hole.', 'Son ' + d.gain.toFixed(2) + ' golpes por hoyo.');
    return s; }
  return { bag: bag, tee: tee, say: say, norm: norm, lateral: lateral, MIN: MIN, HALF: HALF };
});
