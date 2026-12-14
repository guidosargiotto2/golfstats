// Reads a photo of a Golfimbul printed scorecard into shots, hole by hole.
// The photo goes to the vision model for reading and is not stored anywhere by Golfimbul.
// Needs ANTHROPIC_API_KEY in the project's environment; until it is there, ready() is false and nothing is sent.
// Optional: SCAN_MODEL (model id).

const MODEL = () => process.env.SCAN_MODEL || 'claude-sonnet-5-5';
const ready = () => !!process.env.ANTHROPIC_API_KEY;
const LIMIT = 6;   // photos per player per day

const LIES = ['tee', 'fw', 'rough', 'sand', 'rec', 'putt'];
const DISP = ['ok', 'L', 'R', 'S', 'G', 'SL', 'SR', 'GL', 'GR'];
const READ = ['DL', 'D', 'DR', 'L', 'F', 'R', 'UL', 'U', 'UR'];

function prompt(ctx) {
  const es = ctx.lang === 'es';
  const clubs = (ctx.clubs || []).slice(0, 20).map(c => `${c.label} = ${c.code}`).join(', ');
  return `You are reading a photo of a golf scorecard filled in by hand. It is a Golfimbul card. The current card is A4 landscape, folded in half: holes 1-9 on the left half, 10-18 on the right half; the photo may show the whole sheet or only one half, with fold creases. Older cards are A4 portrait, holes 1-9 on top and 10-18 below. Columns are holes; take each hole number from the printed header row and return only the holes visible in this photo. Rows are "Shot 1" to "Shot ${ctx.rows || 8}", then "Score". The card is written in ${es ? 'Spanish' : 'English'}.

Each shot cell has, on top, where the shot was played from plus the distance to the hole:
- T tee, F fairway, R rough, ${es ? 'B bunker (sand)' : 'S sand'}, X recovery: distance in ${ctx.units === 'm' ? 'meters' : 'yards'}.
- G green (a putt): distance in feet.
- Shot 1 is always the tee shot; its cell comes printed with the hole length, so only club and miss are written there. Use null for its dist.
- "T" alone in a later row means a shot played again from the tee (after out of bounds): {"lie":"tee","dist":null}.
${ctx.comp ? '- A small box in the top-right corner may carry a tick (process followed) or a cross (not followed).\n' : ''}${ctx.club ? `- Bottom-left box: the club. The player's labels and their codes: ${clubs || 'Dr, 3W, 5W, 3H, 4i-9i, PW, GW, SW, LW, Pt'}.\n` : ''}${ctx.disp && ctx.disp !== 'off' ? `- Dispersion box: where the ball finished against the target. ${es
    ? 'I left, D right, C short, L long, CI short-left, CD short-right, LI long-left, LD long-right, a tick = on target.'
    : 'L left, R right, S short, LO long, SL short-left, SR short-right, LL long-left, LR long-right, a tick = on target.'} A number next to it is how far it missed.${ctx.disp === 'tee' ? ' Among full shots only the tee shot uses it (left or right).' : ''}\n` : ''}${ctx.putt && ctx.putt !== 'off' ? `- On putts (G) the miss box says where a MISSED putt finished, with no number: ${ctx.putt === 'speed' ? (es ? 'C short or L long (past the hole).' : 'S short or LO long (past the hole).') : 'the same letters as above (long is G in disp).'} Return it in disp.\n` : ''}${ctx.putt === 'full' ? `- On putts over 3 ft the club box holds the START LINE instead of a club: a tick = the putt started on the golfer's line, a cross = it did not. Return "line": true or false (null if empty), and club null.\n` : ''}${ctx.read ? `- Read box (putts only): slope and break. ${es
    ? 'S uphill, B downhill, I breaks left, D breaks right (BI = downhill, breaking left); P or a dash = flat and straight (return F).'
    : 'U uphill, D downhill, L breaks left, R breaks right (DL = downhill, breaking left); F or a dash = flat and straight.'}\n` : ''}
${ctx.flag ? `- Row "${es ? 'Bandera' : 'Flag'}" (under the stroke index): one small square per hole, a 3 x 3 grid drawn as the green, the front of the green at the BOTTOM of the square. A dot or mark in one of the nine cells is where the flag was. Return "pin": "F" for the bottom row (front), "M" middle row, "B" top row (back); and "pinSide": "L" left column, "C" middle column, "R" right column. Both null if the square is empty.\n` : ''}Empty shot rows mean the hole was finished with fewer shots. "Score" is the strokes on the hole; "PU" in the Score cell means the golfer picked up without finishing: return "pu":true and score null for that hole.
A shot cell holding only "P" is a penalty stroke, not a shot: return it as {"lie":"pen","n":1}; "2P" is {"lie":"pen","n":2}. Example, out of bounds off the tee: Shot 1 "371" (with its miss), Shot 2 "P", Shot 3 "T371".
The header may have Player, Course, Date, Tees and Playing handicap, printed or handwritten.

Return ONLY a JSON object, no prose, in this exact shape:
{"date":"YYYY-MM-DD or null","course":"text or null","tee":"text or null","holes":[{"n":1,"score":4,"pen":0,"unsure":false,"pin":"F|M|B or null","pinSide":"L|C|R or null","pu":false,"shots":[{"lie":"tee|fw|rough|sand|rec|putt|pen","dist":372,"club":"code or null","disp":"ok|L|R|S|G|SL|SR|GL|GR or null","dispYd":null,"read":"DL|D|DR|L|F|R|UL|U|UR or null","line":null,"comp":true,"unsure":false}]}]}

Rules:
- Use the codes above exactly: long is "G" in disp (so long-left is "GL"); flat and straight read is "F"; comp is true for a tick, false for a cross, null if empty.
- Include only the holes that have something written. Keep shots in order, top to bottom.
- Never invent a value. If a cell cannot be read with confidence, give your best reading and set "unsure":true on that shot; if a whole hole is doubtful set "unsure":true on the hole.
- dist is a number only (no letters). If the tee cell is blank, use null for its dist.`;
}

const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : null; };

function clean(j) {
  const out = { date: null, course: null, tee: null, holes: [] };
  if (!j || typeof j !== 'object') return out;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(j.date || ''))) out.date = j.date;
  if (j.course) out.course = String(j.course).slice(0, 80);
  if (j.tee) out.tee = String(j.tee).slice(0, 30);
  const seen = {};
  (Array.isArray(j.holes) ? j.holes : []).slice(0, 18).forEach(h => {
    const n = num(h && h.n, 1, 18); if (!n || seen[n]) return; seen[n] = 1;
    const raw = (Array.isArray(h.shots) ? h.shots : []).slice(0, 16), shots0 = [];
    /* a P row is a penalty stroke: it goes on the shot before it, the way the logger keeps penalties */
    raw.forEach(s => { if (s && (s.lie === 'pen' || /^\s*\d?\s*P\s*$/i.test(String(s.dist || '')))) { const k = num(s.n, 1, 2) || 1, prev = shots0[shots0.length - 1]; if (prev) prev.__pen = (prev.__pen || 0) + k; } else shots0.push(s); });
    const shots = shots0.slice(0, 14).map((s, i) => {
      if (!s) return null;
      const lie = LIES.includes(s.lie) ? s.lie : (i === 0 ? 'tee' : null); if (!lie) return null;
      const o = { lie, dist: num(s.dist, 1, lie === 'putt' ? 150 : 700) };
      if (s.club) o.club = String(s.club).slice(0, 4);
      if (DISP.includes(s.disp)) o.disp = s.disp;
      const dy = num(s.dispYd, 1, 150); if (dy && o.disp && o.disp !== 'ok') o.dispYd = dy;
      if (lie === 'putt' && READ.includes(s.read)) o.read = s.read;
      if (lie === 'putt' && (s.line === true || s.line === false)) o.line = s.line;
      if (s.comp === true || s.comp === false) o.comp = s.comp;
      if (s.__pen) o.pen = s.__pen;
      if (s.unsure || (o.dist == null && i > 0)) o.unsure = true;
      return o;
    }).filter(Boolean);
    const ho = { n, score: num(h.score, 1, 20), pen: shots.reduce((t, x) => t + (x && x.pen || 0), 0), unsure: !!h.unsure, shots };
    if (h.pu === true) { ho.pu = true; ho.score = null; }
    if (['F', 'M', 'B'].includes(h.pin)) { ho.pin = h.pin; ho.pinSide = ['L', 'C', 'R'].includes(h.pinSide) ? h.pinSide : 'C'; }
    out.holes.push(ho);
  });
  out.holes.sort((a, b) => a.n - b.n);
  return out;
}

async function read(dataUrl, ctx) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) { const e = new Error('bad-image'); e.code = 400; throw e; }
  if (m[2].length > 4200000) { const e = new Error('image-too-big'); e.code = 413; throw e; }
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL(), max_tokens: 6000, messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
      { type: 'text', text: prompt(ctx || {}) }] }] })
  });
  if (!r.ok) { const e = new Error('reader-failed'); e.code = 502; e.detail = r.status; throw e; }
  const j = await r.json();
  const txt = ((j.content || []).filter(c => c.type === 'text').map(c => c.text).join('') || '');
  const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
  let parsed = null; try { parsed = JSON.parse(txt.slice(a, b + 1)); } catch (e) {}
  if (!parsed) { const e = new Error('unreadable'); e.code = 422; throw e; }
  return clean(parsed);
}

module.exports = { ready, read, clean, prompt, LIMIT };
