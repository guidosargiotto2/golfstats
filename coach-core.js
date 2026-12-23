/* The coach's rules, in one place: used by the app (window.COACHCORE) and by the server (api/social.js).
   No screens and no database here, only numbers in and a decision out. Checked by design/test_coach.js, which also
   fails if the strokes gained tables below ever differ from the ones in index.html. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.COACHCORE = make(); })(this, function () {
  'use strict';
  const LG=[[10,null,2.2,2.4,2.41,3.35],[15,null,2.3,2.5,2.47,3.38],[20,null,2.4,2.57,2.53,3.4],[25,null,2.45,2.64,2.59,3.43],[30,null,2.5,2.69,2.67,3.45],[35,null,2.55,2.74,2.76,3.48],[40,null,2.6,2.78,2.82,3.5],[45,null,2.62,2.82,2.9,3.53],[50,null,2.65,2.85,2.98,3.55],[55,null,2.67,2.88,3.07,3.58],[60,null,2.7,2.91,3.15,3.6],[65,null,2.72,2.92,3.17,3.63],[70,null,2.73,2.93,3.19,3.65],[75,null,2.74,2.95,3.22,3.68],[80,null,2.75,2.96,3.24,3.7],[85,null,2.77,2.97,3.24,3.73],[90,null,2.78,2.99,3.23,3.75],[95,null,2.79,3.01,3.23,3.78],[100,2.92,2.8,3.02,3.23,3.8],[105,2.93,2.81,3.03,3.23,3.8],[110,2.95,2.83,3.04,3.22,3.8],[115,2.97,2.84,3.06,3.21,3.8],[120,2.99,2.85,3.08,3.21,3.78],[125,2.99,2.86,3.09,3.21,3.78],[130,2.97,2.88,3.11,3.21,3.78],[135,2.97,2.9,3.13,3.22,3.78],[140,2.97,2.91,3.15,3.22,3.8],[145,2.97,2.93,3.17,3.23,3.8],[150,2.99,2.95,3.19,3.25,3.8],[155,2.99,2.97,3.21,3.26,3.8],[160,2.99,2.98,3.23,3.28,3.81],[165,3.01,3,3.25,3.3,3.81],[170,3.02,3.03,3.27,3.33,3.81],[175,3.04,3.06,3.29,3.36,3.81],[180,3.05,3.08,3.31,3.4,3.82],[185,3.07,3.11,3.34,3.43,3.83],[190,3.09,3.13,3.37,3.47,3.84],[195,3.11,3.16,3.4,3.51,3.86],[200,3.12,3.19,3.42,3.55,3.87],[210,3.14,3.26,3.48,3.62,3.89],[220,3.17,3.32,3.53,3.7,3.92],[230,3.21,3.39,3.6,3.77,3.95],[240,3.25,3.45,3.64,3.84,3.97],[250,3.35,3.52,3.69,3.88,4],[260,3.45,3.58,3.74,3.93,4.03],[270,3.55,3.63,3.78,3.96,4.07],[280,3.65,3.69,3.83,4,4.1],[290,3.68,3.74,3.87,4.02,4.15],[300,3.71,3.78,3.9,4.04,4.2],[320,3.79,3.84,3.95,4.12,4.31],[340,3.86,3.88,4.02,4.26,4.44],[360,3.92,3.95,4.11,4.41,4.56],[380,3.96,4.03,4.21,4.55,4.66],[400,3.99,4.11,4.3,4.69,4.75],[420,4.02,4.15,4.34,4.73,4.79],[440,4.08,4.2,4.39,4.78,4.84],[460,4.17,4.29,4.48,4.87,4.93],[480,4.28,4.4,4.59,4.98,5.04],[500,4.41,4.53,4.72,5.11,5.17],[520,4.54,4.85,4.85,5.24,5.3],[540,4.65,4.97,4.97,5.36,5.42],[560,4.74,5.05,5.05,5.44,5.5],[580,4.79,5.1,5.1,5.49,5.55],[600,4.82,5.13,5.13,5.52,5.58],[620,4.91,null,null,null,null],[640,5,null,null,null,null],[660,5.08,null,null,null,null]];
  const PT=[[1,1],[2,1],[3,1.04],[4,1.13],[5,1.23],[6,1.34],[7,1.42],[8,1.5],[9,1.56],[10,1.61],[11,1.65],[12,1.69],[13,1.72],[14,1.75],[15,1.78],[16,1.81],[17,1.83],[18,1.85],[20,1.87],[22,1.89],[25,1.93],[27,1.95],[30,1.98],[32,2],[35,2.02],[37,2.04],[40,2.06],[45,2.1],[47,2.12],[50,2.14],[55,2.18],[60,2.21],[65,2.25],[70,2.28],[75,2.31],[80,2.34],[85,2.37],[90,2.4],[100,2.44],[110,2.48]];
  const LIECOL = { tee: 1, fw: 2, rough: 3, sand: 4, rec: 5 }, PARTS = ['ott', 'app', 'atg', 'putt'];
  const MIN_ROUNDS = 8, SETTLE = 10, MIN_SHOTS = 8, MIN_PROCESS = 10, PER_ROUND = { ott: 14, app: 24, atg: 8, putt: 31 };

  function look(t, x, c) { let i = 0; while (i < t.length - 1 && t[i + 1][0] <= x) i++; const a = t[i], b = t[i + 1]; if (x <= a[0] || !b || a[c] == null || b[c] == null) return a[c]; return a[c] + (b[c] - a[c]) * (x - a[0]) / (b[0] - a[0]); }
  function expected(lie, dist) { if (lie === 'putt') return look(PT, dist, 1); const v = look(LG, dist, LIECOL[lie]); if (v != null) return v; const f = look(LG, dist, 2); return f != null ? f : look(LG, dist, 1); }
  /* how the strokes between two handicap levels split by part of the game */
  function share(H) { const lo = { ott: .29, app: .39, atg: .18, putt: .14 }, hi = { ott: .24, app: .39, atg: .17, putt: .20 }, t = Math.max(0, Math.min(1, ((+H || 0) - 6) / 14)), o = {}; PARTS.forEach(k => { o[k] = lo[k] + (hi[k] - lo[k]) * t; }); const s = PARTS.reduce((a, k) => a + o[k], 0); PARTS.forEach(k => { o[k] /= s; }); return o; }

  /* every kind of shot: its part of the game, its name, what to ask in the lesson, and the drills that answer it */
  const KINDS = {
    tee: { part: 'ott', cond: 't.gen', name: ['Tee shots on par 4s and 5s', 'Salidas en par 4 y par 5'], ask: ['Before you pull the club, which side can you not miss on?', 'Antes de sacar el palo, ¿de qué lado no podés errar?'] },
    a200: { part: 'app', cond: 'a.long', name: ['Approach from 200 yards or more', 'Approach desde 200 yardas o más'], ask: ['From here, do you play for the green or for the next shot?', 'Desde acá, ¿jugás al green o al tiro siguiente?'] },
    a150: { part: 'app', cond: 'a.long', name: ['Approach from 150 to 200 yards', 'Approach desde 150 a 200 yardas'], ask: ['From 170, what are you aiming at, and where is your usual miss?', 'Desde 170, ¿a qué apuntás y dónde está tu error habitual?'] },
    a100: { part: 'app', cond: 'a.short', name: ['Approach from 100 to 150 yards', 'Approach desde 100 a 150 yardas'], ask: ['How do you choose between two clubs from 130?', '¿Cómo elegís entre dos palos desde 130?'] },
    a50: { part: 'app', cond: 'a.wedge', name: ['Wedges from 50 to 100 yards', 'Wedges desde 50 a 100 yardas'], ask: ['How far does each wedge go when you do not make a full swing?', '¿Cuánto vuela cada wedge cuando no hacés el swing completo?'] },
    a20: { part: 'app', cond: 's.pitch', name: ['Pitches under 50 yards', 'Pitches de menos de 50 yardas'], ask: ['Where do you want the ball to land from 40 yards?', '¿Dónde querés que pique la pelota desde 40 yardas?'] },
    s20: { part: 'atg', cond: 's.pitch', name: ['Pitches from 30 yards and out', 'Pitches desde 30 yardas o más'], ask: ['Where do you want the ball to land from 40 yards?', '¿Dónde querés que pique la pelota desde 40 yardas?'] },
    s0: { part: 'atg', cond: 's.chip2', name: ['Chips from inside 30 yards', 'Chips desde menos de 30 yardas'], ask: ['Which club do you take first when you have green to work with, and why?', '¿Qué palo sacás primero cuando tenés green para trabajar, y por qué?'] },
    bk: { part: 'atg', cond: 's.bunker', name: ['Greenside bunker shots', 'Bunkers al lado del green'], ask: ['What are you trying to hit: the ball or the sand?', '¿A qué le querés pegar: a la pelota o a la arena?'] },
    p5: { part: 'putt', cond: 'p.short', name: ['Putts from 5 feet and in', 'Putts desde 5 pies o menos'], ask: ['When you miss a short one, is it the line or the speed?', 'Cuando errás uno corto, ¿es la línea o la velocidad?'] },
    p10: { part: 'putt', cond: 'p.mid', name: ['Putts from 6 to 10 feet', 'Putts desde 6 a 10 pies'], ask: ['How far past the hole should this putt finish if it misses?', 'Si este putt no entra, ¿cuánto se tiene que pasar?'] },
    p24: { part: 'putt', cond: 'p.mid', name: ['Putts from 11 to 21 feet', 'Putts desde 11 a 21 pies'], ask: ['What do you look at first: the slope or the distance?', '¿Qué mirás primero: la caída o la distancia?'] },
    p99: { part: 'putt', cond: 'p.lag', name: ['Putts from 22 feet and out', 'Putts desde 22 pies o más'], ask: ['How do you find the speed of a long putt before you hit it?', '¿Cómo encontrás la velocidad de un putt largo antes de pegarle?'] }
  };

  const num = x => (x === null || x === undefined || x === '' || isNaN(+x)) ? null : +x, arr = x => Array.isArray(x) ? x : [];
  const LIES = { t: 'tee', f: 'fw', r: 'rough', s: 'sand', x: 'rec', p: 'putt' }, SHORT = { te: 'tee', fw: 'fw', ro: 'rough', sa: 'sand', re: 'rec', pu: 'putt' };
  const shot = (lie, dist, pen, comp) => { dist = num(dist); return (lie === 'putt' || LIECOL[lie]) && dist > 0 ? { lie, dist, pen: num(pen) || 0, comp: comp === true || comp === 'y' ? true : comp === false || comp === 'n' ? false : null } : null; };
  /* the holes of a round, whichever way it is stored: logged (holes), club history (hl) or packed by the server (sh) */
  function holesOf(r) {
    if (!r || typeof r !== 'object') return [];
    let out = [];
    const put = (par, s) => { if (s.length && s.every(Boolean)) out.push({ par: num(par) || 4, s }); };   /* a hole with an unreadable shot cannot be priced: the whole hole stays out */
    if (Array.isArray(r.holes)) r.holes.forEach(h => { if (h && h.done !== false) put(h.par, arr(h.shots).filter(x => !(x && x.conf === false)).map(x => x && shot(x.lie, x.dist, x.pen, x.comp))); });
    if (!out.length && typeof r.sh === 'string') r.sh.split('|').forEach(t => { const i = t.indexOf(':'); if (i > 0) put(t.slice(0, i), t.slice(i + 1).split(';').map(x => { const a = x.split(','); return shot(SHORT[a[0]], a[1], a[2], a[3]); })); });
    if (!out.length) arr(r.hl).forEach(row => { if (!Array.isArray(row) || typeof row[2] !== 'string') return; const c = String(row[3] || '').split(';'), s = [], re = /([tfrsxp])([\d.]+)(\*+)?/g; let m; while ((m = re.exec(row[2]))) s.push(shot(LIES[m[1]], m[2], m[3] ? m[3].length : 0, (c[s.length] || '').split('~')[4])); put(row[0], s); });
    return out;
  }
  function kindOf(s, i, par, atg) {
    const d = s.dist;
    if (s.lie === 'putt') return d <= 5 ? 'p5' : d <= 10 ? 'p10' : d < 22 ? 'p24' : 'p99';
    if (i === 0 && s.lie === 'tee' && par !== 3) return 'tee';
    if (d <= atg) return s.lie === 'sand' ? 'bk' : d > 30 ? 's20' : 's0';
    return d >= 200 ? 'a200' : d >= 150 ? 'a150' : d >= 100 ? 'a100' : d >= 50 ? 'a50' : 'a20';
  }
  /* shots by kind: [shots, strokes gained, shots with the process followed, their strokes gained, shots with it skipped, theirs, and the sum of squares of both groups, for their spread] */
  function tally(rounds, atgYd) {
    const atg = atgYd >= 10 && atgYd <= 100 ? +atgYd : 50, k = {}; let n = 0;
    arr(rounds).forEach(r => { const H = holesOf(r); if (!H.length) return; n++;
      H.forEach(h => h.s.forEach((s, i) => { const nx = h.s[i + 1], g = expected(s.lie, s.dist) - (nx ? expected(nx.lie, nx.dist) : 0) - 1 - s.pen, o = k[kindOf(s, i, h.par, atg)] = k[kindOf(s, i, h.par, atg)] || [0, 0, 0, 0, 0, 0, 0];
        o[0]++; o[1] += g; if (s.comp !== null && !(s.lie === 'putt' && s.dist <= 3)) { const j = s.comp ? 2 : 4; o[j]++; o[j + 1] += g; o[6] += g * g; } })); });
    Object.keys(k).forEach(x => { k[x] = k[x].map(v => Math.round(v * 1000) / 1000); });
    return { n, k };
  }

  const usable = rounds => arr(rounds).filter(r => r && r.date && (r.holesPlayed == null || r.holesPlayed >= 18)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).slice(-40);
  /* the last 20 full rounds that have shots: what the tally is made of, here and on the server */
  const recent = rounds => arr(rounds).filter(r => r && r.date && (r.holesPlayed == null || r.holesPlayed >= 18) && holesOf(r).length).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).slice(0, 20);
  const priced = R => R.filter(r => PARTS.every(k => num(r[k]) != null));
  /* each part of the game as the handicap it plays like, over the last 20 rounds with shots */
  function parts(rounds) {
    const R = priced(usable(rounds)).slice(-20); if (R.length < MIN_ROUNDS) return null;
    const m = {}; PARTS.forEach(k => { m[k] = R.reduce((a, r) => a + +r[k], 0) / R.length; });
    const level = -PARTS.reduce((a, k) => a + m[k], 0) / 1.06 - 5, sh = share(level), plays = {}; PARTS.forEach(k => { plays[k] = -m[k] / sh[k] / 1.06 - 5; });
    return { n: R.length, level, plays, order: PARTS.slice().sort((a, b) => plays[b] - plays[a]) };
  }
  /* the kind of shot, inside one part, that loses most each round against golfers of the same level */
  function costly(t, part, level) {
    if (!t || !t.n || !t.k) return null;
    const per = Math.max(0, 1.06 * (level + 5)) * share(level)[part] / PER_ROUND[part]; let best = null;
    Object.keys(t.k).forEach(k => { const o = t.k[k]; if (!KINDS[k] || KINDS[k].part !== part || o[0] < MIN_SHOTS) return; const loss = -(o[1] + per * o[0]) / t.n; if (loss >= .05 && (!best || loss > best.loss)) best = { kind: k, perRound: o[0] / t.n, loss }; });
    return best;
  }
  /* the same golfer with and without the process, inside one part. A gap is named only when it is at least twice its own margin of error,
     and 'swing' only when there are enough shots to rule out a gap that matters. Everything else is 'unclear'. A clue, not proof */
  function process(t, part) {
    if (!t || !t.k) return null; const s = [0, 0, 0, 0, 0];
    Object.keys(t.k).forEach(k => { if (KINDS[k] && KINDS[k].part === part) for (let i = 0; i < 5; i++) s[i] += t.k[k][i + 2] || 0; });
    if (s[0] < MIN_PROCESS || s[2] < MIN_PROCESS) return null;
    const y = s[1] / s[0], n = s[3] / s[2], gap = y - n, sd = Math.sqrt(Math.max(0, s[4] - s[0] * y * y - s[2] * n * n) / (s[0] + s[2] - 2)), err = 2 * sd * Math.sqrt(1 / s[0] + 1 / s[2]); return { y, n, followed: s[0] / (s[0] + s[2]), verdict: gap >= .05 && gap >= err ? 'decision' : gap < .05 && gap + err < .1 ? 'swing' : 'unclear' };
  }
  const METRIC = { ott: 'ott', fw: 'ott', app: 'app', gir: 'app', atg: 'atg', putt: 'putt', putts: 'putt', p3: 'putt' };
  function taskPart(t, areaOf) { const g = (t && t.target) || {}; if (g.part === 'none') return ''; if (PARTS.includes(g.part)) return g.part; if (METRIC[g.metric]) return METRIC[g.metric]; const a = g.drill && areaOf ? areaOf(g.drill) : ''; return PARTS.includes(a) ? a : ''; }
  const localDay = x => { const s = String(x || ''); if (s.length <= 10) return s; const d = new Date(s); return isNaN(d) ? s.slice(0, 10) : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  /* homework whose change is still settling: fewer rounds since it was given than the settling time */
  function holds(tasks, rounds, areaOf) {
    const R = usable(rounds), yearAgo = localDay(new Date(Date.now() - 365 * 864e5).toISOString());
    return arr(tasks).map(t => { const part = taskPart(t, areaOf), from = localDay(t && t.created); if (!part || !from || (t.status !== 'open' && !(t.status === 'done' && from >= yearAgo))) return null;   /* finished homework counts for a year */
      const of = num(t.target.settle) || SETTLE, played = R.filter(r => r.date > from).length; return played < of ? { part, played, of, title: t.title || '', from } : null; })
      .filter(Boolean).sort((a, b) => a.from < b.from ? 1 : a.from > b.from ? -1 : 0);
  }
  function range(values) {
    const v = arr(values).map(num).filter(x => x != null), n = v.length; if (!n) return { n, m: null, lo: null, hi: null };
    const m = v.reduce((a, b) => a + b, 0) / n; if (n < MIN_ROUNDS) return { n, m, lo: null, hi: null };
    let mr = 0; for (let i = 1; i < n; i++) mr += Math.abs(v[i] - v[i - 1]); mr /= n - 1; return { n, m, lo: m - 2.66 * mr, hi: m + 2.66 * mr };
  }
  /* one decision per student: a real step back, then a change still settling, then a real improvement, then the weakest stable part */
  function decide(o) {
    const R = usable(o.rounds), S = priced(R), P = parts(R); if (!P) return { d: 'data', have: S.length, need: MIN_ROUNDS - S.length };
    const H = holds(o.tasks, R, o.areaOf), held = k => H.some(h => h.part === k), sig = {}; PARTS.forEach(k => { sig[k] = o.signal(S.map(r => +r[k]), 0); });
    const run = good => P.order.filter(k => !held(k) && sig[k].k === 'run' && !!sig[k].good === good), worse = run(false), better = run(true);
    const done = (d, why, part, focus, x) => Object.assign({ d, why, part, focus, n: S.length, plays: P.plays[focus], cost: costly(o.tally, focus, P.level), proc: process(o.tally, focus) }, x);
    if (worse.length) return done('step', 'worse', worse[0], worse[0]);
    if (H.length) return done('hold', 'settling', H[0].part, H[0].part, { hold: H[0] });
    if (better.length) return done('reinforce', 'better', better[better.length - 1], P.order.filter(k => !better.includes(k))[0] || P.order[0]);
    return done('step', 'stable', P.order[0], P.order[0]);
  }
  /* students who lose most on the same kind of shot, leaving out anyone who should be left alone */
  function together(list) {
    const by = {}; arr(list).forEach(s => { if ((s.d.d === 'step' || s.d.d === 'reinforce') && s.d.cost) (by[s.d.cost.kind] = by[s.d.cost.kind] || []).push(s.u); });
    return Object.keys(by).filter(k => by[k].length > 1).map(kind => ({ kind, list: by[kind] })).sort((a, b) => b.list.length - a.list.length);
  }
  return { PARTS, KINDS, SETTLE, expected, share, holesOf, recent, tally, parts, costly, process, taskPart, holds, range, decide, together };
});
