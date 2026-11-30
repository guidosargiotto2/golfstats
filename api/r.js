// GET /r/<id>  (rewritten to /api/r?id=<id>) — the public page of a round a golfer chose to share.
// Shows only what was on the card, plus what Golfimbul is and how to ask for an account.
const L = require('./_lib');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sv = v => (v == null ? '' : v === 0 ? 'E' : (v > 0 ? '+' : '') + v);
const sg = v => (v == null ? '·' : (v > 0 ? '+' : '') + Number(v).toFixed(2));

function page(d, base) {
  const es = d.lang === 'es', T = (a, b) => (es ? b : a);
  const his = d.g === 'f' ? T('her', 'su') : d.g === 'm' ? T('his', 'su') : T('their', 'su');
  const stp = d.score != null && d.par != null ? d.score - d.par : null;
  const H = d.holes || [], full = H.length === 18;
  const cell = (par, sc) => { if (!par || !sc) return '<td>·</td>'; const k = sc - par; const cl = k <= -2 ? 'e' : k === -1 ? 'b' : k === 1 ? 'g' : k >= 2 ? 'd' : ''; return '<td><span class="' + cl + '">' + sc + '</span></td>'; };
  const half = (a, b, lbl) => { const hs = H.slice(a, b); const P = hs.reduce((s, h) => s + (h[0] || 0), 0), S = hs.reduce((s, h) => s + (h[1] || 0), 0);
    return '<table><tr><th>' + T('Hole', 'Hoyo') + '</th>' + hs.map((h, i) => '<th>' + (a + i + 1) + '</th>').join('') + '<th>' + lbl + '</th></tr>' +
      '<tr class="p"><td>Par</td>' + hs.map(h => '<td>' + (h[0] || '·') + '</td>').join('') + '<td>' + P + '</td></tr>' +
      '<tr><td>Score</td>' + hs.map(h => cell(h[0], h[1])).join('') + '<td><b>' + S + '</b></td></tr></table>'; };
  const card = full ? half(0, 9, T('Out', 'Ida')) + half(9, 18, T('In', 'Vuelta')) : (H.length ? half(0, H.length, 'Tot') : '');
  const stat = (l, v) => (v == null || v === '' ? '' : '<div class="st"><span>' + l + '</span><b>' + v + '</b></div>');
  const stats = [stat(T('Strokes gained', 'Strokes gained'), d.sg != null ? sg(d.sg) : null), stat(T('Off the tee', 'Desde el tee'), d.ott != null ? sg(d.ott) : null), stat('Approach', d.app != null ? sg(d.app) : null),
    stat(T('Around the green', 'Alrededor del green'), d.atg != null ? sg(d.atg) : null), stat('Putting', d.putt != null ? sg(d.putt) : null), stat('Putts', d.putts), stat(T('Greens in regulation', 'Greens en regulación'), d.gir != null ? d.gir + '/18' : null),
    stat('Fairways', d.fw != null && d.fwAtt ? d.fw + '/' + d.fwAtt : null), stat("Tiger 5", d.t5)].join('');
  const title = esc(d.name) + ' · ' + esc(d.score) + (stp != null ? ' (' + sv(stp) + ')' : '') + ' · ' + esc(d.course);
  const join = base + '/?join=1';
  return `<!doctype html><html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — Golfimbul</title><meta name="robots" content="noindex">
<meta property="og:title" content="${title}"><meta property="og:description" content="${esc(T(d.name + ' is using Golfimbul to improve ' + his + ' golf game. What are you waiting for?', d.name + ' usa Golfimbul para mejorar su golf. ¿Qué estás esperando?'))}">
<meta property="og:site_name" content="Golfimbul"><meta property="og:type" content="website">
<style>
:root{--pine:#0f3a2c;--cream:#f4efe2;--paper:#fffdf7;--sand:#b89a52;--clay:#c2502e;--fair:#1f7a4d;--ink:#20261f;--soft:#5c6357;--line:#e2ddcc;--serif:'Iowan Old Style','Palatino Linotype','Book Antiqua',Palatino,Georgia,serif;--cond:'Trebuchet MS','Gill Sans','Segoe UI',sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--ink);font-family:var(--cond)}
.w{max-width:860px;margin:0 auto;padding:28px 18px 60px}
.brand{font-family:var(--serif);font-size:22px;color:var(--pine);text-decoration:none;letter-spacing:.01em}
.k{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--sand);font-weight:700;margin:26px 0 4px}
h1{font-family:var(--serif);font-weight:600;font-size:30px;color:var(--pine);margin:0 0 4px;line-height:1.15}
.sub{color:var(--soft);font-size:15px}.big{font-family:var(--serif);font-size:64px;color:var(--pine);line-height:1}.big small{font-size:22px;color:var(--soft);margin-left:8px}
.top{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
.cardbox{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:14px;margin:18px 0;overflow-x:auto}
table{border-collapse:collapse;width:100%;margin:4px 0 10px;font-variant-numeric:tabular-nums}th,td{text-align:center;padding:7px 4px;font-size:15px;border-bottom:1px solid var(--line)}
th{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--soft)}td:first-child,th:first-child{text-align:left;color:var(--soft);font-size:12px;letter-spacing:.06em;text-transform:uppercase}
tr.p td{color:var(--soft)}td span{display:inline-block;min-width:26px;line-height:24px}td span.b{border:1.5px solid var(--pine);border-radius:50%}td span.e{border:3px double var(--pine);border-radius:50%}td span.g{border:1.5px solid var(--clay)}td span.d{border:3px double var(--clay)}
.sts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.st{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:10px 12px}.st span{display:block;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--soft)}.st b{font-size:22px;color:var(--pine)}
.cta{margin-top:30px;background:var(--pine);color:#fff;border-radius:18px;padding:26px 24px;position:relative;overflow:hidden}
.cta h2{font-family:var(--serif);font-weight:600;font-size:26px;margin:0 0 10px;line-height:1.2}.cta p{color:#d6e4da;font-size:16px;line-height:1.55;margin:0 0 10px;max-width:640px}
.cta ul{margin:6px 0 18px;padding-left:18px;color:#d6e4da;line-height:1.6}.cta a.go{display:inline-block;background:var(--sand);color:var(--pine);font-weight:700;letter-spacing:.04em;text-decoration:none;padding:12px 20px;border-radius:12px;transition:transform .15s}
.cta a.go:hover{transform:translateY(-2px)}.cta:after{content:'';position:absolute;right:-60px;top:-60px;width:220px;height:220px;border-radius:50%;border:2px solid rgba(184,154,82,.35)}
.f{margin-top:22px;font-size:13px;color:var(--soft)}.f a{color:var(--soft)}
</style></head><body><div class="w">
<a class="brand" href="${base}">Golfimbul</a>
<div class="k">${T('A round, shared', 'Una vuelta compartida')}</div>
<div class="top"><div><h1>${esc(d.course)}</h1><div class="sub">${esc(d.name)} · ${esc(d.date)}${d.tee ? ' · ' + esc(d.tee) : ''}</div></div><div class="big">${esc(d.score)}${stp != null ? '<small>' + sv(stp) + '</small>' : ''}</div></div>
${card ? '<div class="cardbox">' + card + '</div>' : ''}
${stats ? '<div class="sts">' + stats + '</div>' : ''}
<div class="cta"><h2>${esc(T(d.name + ' is using Golfimbul to improve ' + his + ' golf game. What are you waiting for?', d.name + ' usa Golfimbul para mejorar su golf. ¿Qué estás esperando?'))}</h2>
<p>${T('Golfimbul turns every round you play into the truth about your game: where you really lose strokes, what is normal for you and what is not, and the one thing worth practicing next.', 'Golfimbul convierte cada vuelta que jugás en la verdad sobre tu juego: dónde perdés golpes de verdad, qué es normal para vos y qué no, y lo único que vale la pena practicar ahora.')}</p>
<ul><li>${T('Log a round shot by shot in minutes, from your phone or computer', 'Cargá una vuelta tiro por tiro en minutos, desde el celular o la compu')}</li><li>${T('Strokes gained for every shot, and your Tiger 5 mistakes', 'Strokes gained de cada tiro y tus errores Tiger 5')}</li><li>${T('Control charts that tell a bad day from a real change in your game', 'Gráficos de control que distinguen un mal día de un cambio real en tu juego')}</li></ul>
<a class="go" href="${join}">${T('Ask for an account →', 'Pedí una cuenta →')}</a></div>
<div class="f">${T('Shared by the golfer. Golfimbul is in an early demo, opening to a few golfers at a time.', 'Compartida por el golfista. Golfimbul está en una demo temprana y se abre a pocos golfistas por vez.')} <a href="${base}/privacy">${T('Privacy', 'Privacidad')}</a></div>
</div></body></html>`;
}

/* link previews (WhatsApp, iMessage) read these tags; people are sent on to the app, which shows the round exactly as the golfer sees it */
function shell(d, base, id) {
  const es = d.lang === 'es', T = (a, b) => (es ? b : a), his = d.g === 'f' ? 'her' : d.g === 'm' ? 'his' : 'their';
  const stp = d.score != null && d.par != null ? d.score - d.par : null;
  const title = esc(d.name) + ' · ' + esc(d.score) + (stp != null ? ' (' + sv(stp) + ')' : '') + ' · ' + esc(d.course);
  const desc = esc(T(d.name + ' is using Golfimbul to improve ' + his + ' golf game. What are you waiting for?', d.name + ' usa Golfimbul para mejorar su golf. ¿Qué estás esperando?'));
  const to = base + '/?r=' + encodeURIComponent(id);
  return '<!doctype html><html lang="' + (es ? 'es' : 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + ' — Golfimbul</title><meta name="robots" content="noindex">' +
    '<meta property="og:title" content="' + title + '"><meta property="og:description" content="' + desc + '"><meta property="og:site_name" content="Golfimbul"><meta property="og:type" content="website"><meta property="og:url" content="' + esc(base + '/r/' + id) + '">' +
    '<meta http-equiv="refresh" content="0;url=' + esc(to) + '"><script>location.replace(' + JSON.stringify(to) + ')</script></head><body style="background:#f6f2e7;font-family:Georgia,serif;color:#0f3a2c;padding:40px"><a href="' + esc(to) + '">' + title + '</a></body></html>';
}

module.exports = async (req, res) => {
  const id = String((req.query || {}).id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
  const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'golfimbul.vercel.app');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  try {
    if (!id || !L.hasDb()) throw 0;
    await L.init();
    const sql = L.db();
    const r = await sql`select data from gs_shares where id = ${id}`;
    if (!r.length) throw 0;
    const d = typeof r[0].data === 'string' ? JSON.parse(r[0].data) : r[0].data;
    res.setHeader('Cache-Control', 'public, max-age=300');
    if ((req.query || {}).json) { res.setHeader('Content-Type', 'application/json; charset=utf-8'); return res.status(200).send(JSON.stringify({ round: d })); }
    return res.status(200).send(shell(d, base, id));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).send('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Golfimbul</title><body style="font-family:system-ui;background:#f4efe2;color:#0f3a2c;padding:40px"><h1>This round is not available</h1><p><a href="' + base + '">Golfimbul</a></p></body>');
  }
};
