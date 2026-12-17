"""Builds the guide pages (one English and one Spanish page per topic) from the content below.
Run from the repo root:  python design/build_articles.py   (build_staging.py runs it too).
Each page: its own URL, the EN/ES pair linked for search engines, the founder as author, and a FAQ that matches the questions on the page."""
import io, os, json, html

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://golfimbul.com'
UPDATED = '2026-12-17'
AUTHOR = {"@type": "Person", "name": "Guido Sargiotto", "url": SITE + "/about", "jobTitle": "Founder of Golfimbul"}

# Each topic: slug per language, then the page in each language.
# Blocks: ('h2', text) · ('p', html) · ('ul', [html, ...]) · ('table', [[cells], ...])  (first row is the header)
TOPICS = [
 {'en': 'what-is-strokes-gained', 'es': 'que-es-strokes-gained',
  'page': {
   'en': {
    'title': 'What is strokes gained? A plain guide for amateur golfers',
    'h1': 'What is strokes gained?',
    'desc': 'Strokes gained shows where you win and lose strokes: off the tee, approach, around the green and putting. How it works, with real numbers.',
    'lead': '<b>Strokes gained</b> measures every shot against what a benchmark golfer needs from the same spot. Your score says <b>what</b> happened; strokes gained says <b>where</b>.',
    'blocks': [
     ('h2', 'Every spot on the course has a number'),
     ('p', 'From any lie and distance, golfers of a given level need a known number of strokes, on average, to hole out. From 8 feet on the green, a PGA Tour pro needs 1.50. From 130 yards in the fairway, 2.88. From the tee of a 400-yard par 4, 3.99.'),
     ('h2', 'The formula'),
     ('p', '<b>Strokes gained = expected before − expected after − 1.</b> Hole that 8-footer and you gain 0.50 (1.50 − 0 − 1). Two-putt it and you lose 0.50. Drive the 400-yard hole to 130 yards in the fairway and you gain 0.11 (3.99 − 2.88 − 1).'),
     ('h2', 'Four numbers per round'),
     ('p', 'Add every shot and you get four numbers: <b>off the tee</b>, <b>approach</b>, <b>around the green</b> and <b>putting</b>. The most negative one is where your strokes go, and where practice pays first.'),
     ('h2', 'Longer is not always better'),
     ('p', 'Distance gains strokes, but strokes gained counts where the ball <b>finishes</b>. On the same 400-yard par 4, PGA Tour tables:'),
     ('table', [['Tee shot finishes in', 'Driver (leaves 130 yd)', '3-wood (leaves 170 yd)'], ['Fairway', '+0.11', '−0.04'], ['Rough', '−0.12', '−0.28'], ['Penalty area', '−1.20', 'out of reach']]),
     ('p', 'If a hazard in reach catches 1 drive in 5, the driver averages −0.21 a hole and the 3-wood −0.11. Choose the club by the trouble and how often you find it, not by how far it goes.'),
     ('h2', 'Pick a benchmark near your level'),
     ('p', 'Against a PGA Tour pro almost every amateur shot loses strokes, which hides the pattern. Compare yourself with golfers one level above you: a 15 handicap learns more against a 10 than against a pro.'),
    ],
    'faq': [
     ('Do I need sensors to track strokes gained?', 'No. You need the lie and the distance to the hole of every shot. You can write them on the scorecard and log them after the round.'),
     ('How many rounds until strokes gained is useful?', 'One round already shows where the strokes went. Around 8 rounds you know your normal range, and a real change can be told apart from a good or bad day.'),
    ],
    'cta': 'Golfimbul works out your strokes gained from lie and distance, against the benchmark you choose, from a PGA Tour pro to a 25 handicap.',
   },
   'es': {
    'title': '¿Qué es strokes gained? Guía simple para golfistas amateurs',
    'h1': '¿Qué es strokes gained?',
    'desc': 'Strokes gained (golpes ganados) muestra dónde ganás y perdés golpes: salida, approach, alrededor del green y putt. Cómo funciona, con números reales.',
    'lead': '<b>Strokes gained</b> (golpes ganados) mide cada tiro contra lo que necesita un golfista de referencia desde el mismo lugar. Tu score dice <b>qué</b> pasó; strokes gained dice <b>dónde</b>.',
    'blocks': [
     ('h2', 'Cada lugar de la cancha tiene un número'),
     ('p', 'Desde cualquier lie y distancia, los golfistas de un nivel necesitan en promedio una cantidad conocida de golpes para embocar. Desde 8 pies en el green, un profesional del PGA Tour necesita 1,50. Desde 130 yardas en el fairway, 2,88. Desde el tee de un par 4 de 400 yardas, 3,99.'),
     ('h2', 'La fórmula'),
     ('p', '<b>Strokes gained = esperado antes − esperado después − 1.</b> Si embocás ese putt de 8 pies ganás 0,50 (1,50 − 0 − 1). Si hacés dos putts perdés 0,50. Si el drive del par 4 de 400 yardas deja 130 yardas en el fairway, ganás 0,11 (3,99 − 2,88 − 1).'),
     ('h2', 'Cuatro números por vuelta'),
     ('p', 'Sumá todos los tiros y te quedan cuatro números: <b>salida</b>, <b>approach</b>, <b>alrededor del green</b> y <b>putt</b>. El más negativo es adonde se van tus golpes, y donde la práctica rinde primero.'),
     ('h2', 'Más largo no siempre es mejor'),
     ('p', 'La distancia gana golpes, pero strokes gained cuenta dónde <b>termina</b> la pelota. En el mismo par 4 de 400 yardas, tablas del PGA Tour:'),
     ('table', [['La salida termina en', 'Driver (deja 130 yd)', 'Madera 3 (deja 170 yd)'], ['Fairway', '+0,11', '−0,04'], ['Rough', '−0,12', '−0,28'], ['Área de penalidad', '−1,20', 'fuera de alcance']]),
     ('p', 'Si un hazard al alcance atrapa 1 de cada 5 drives, el driver promedia −0,21 por hoyo y la madera 3 −0,11. Elegí el palo por el peligro y cuán seguido lo encontrás, no por cuánto pega.'),
     ('h2', 'Elegí una referencia cerca de tu nivel'),
     ('p', 'Contra un profesional del PGA Tour casi todos los tiros de un amateur pierden golpes, y eso esconde el patrón. Comparate con golfistas un nivel arriba tuyo: un hándicap 15 aprende más contra un 10 que contra un profesional.'),
    ],
    'faq': [
     ('¿Necesito sensores para medir strokes gained?', 'No. Necesitás el lie y la distancia al hoyo de cada tiro. Podés anotarlos en la tarjeta y cargarlos después de la vuelta.'),
     ('¿Cuántas vueltas hacen falta para que sirva?', 'Una vuelta ya muestra adónde se fueron los golpes. Cerca de la vuelta 8 conocés tu rango normal, y un cambio real se distingue de un día bueno o malo.'),
    ],
    'cta': 'Golfimbul calcula tus strokes gained con el lie y la distancia, contra la referencia que elijas, de un profesional del PGA Tour a hándicap 25.',
   }}},
 {'en': 'tiger-5-golf', 'es': 'tiger-5-en-golf',
  'page': {
   'en': {
    'title': 'Tiger 5 in golf: the five mistakes that cost you strokes',
    'h1': 'Tiger 5: the five mistakes that cost you strokes',
    'desc': 'The Tiger 5 are five avoidable mistakes: 3-putts, double bogeys, bogeys on par 5s, bogeys with a short iron and blown easy saves. How to count them and cut them.',
    'lead': 'The <b>Tiger 5</b> are five mistakes that cost strokes without bad luck. Tiger Woods and his coach counted them; the goal was not more birdies, it was fewer gifts.',
    'blocks': [
     ('h2', 'The five'),
     ('ul', ['<b>3-putts.</b> Two putts should be the floor, not the goal.', '<b>Double bogey or worse.</b> One bad hole undoes three good ones.', '<b>Bogey on a par 5.</b> The easiest holes, played as hard ones.', '<b>Bogey with a 9-iron or less in your hands.</b> A scoring club and still a bogey.', '<b>Blown easy save.</b> Three or more from around the green.']),
     ('h2', 'Tiger’s own yardstick'),
     ('p', 'As the story is told, if the five added up to six or fewer over the four rounds of a tournament, he would win it. That is about one and a half a round, for the best player in the world. Count yours for a round and compare.'),
     ('h2', 'One hole can count twice'),
     ('p', 'A wedge to 25 feet, then three putts for a 5 on a par 4, is two mistakes: a 3-putt, and a bogey with a short iron in your hands.'),
     ('h2', 'Why it works for amateurs'),
     ('p', 'You do not need to hit it better to score better. You need to stop paying for the same five mistakes every round. They are easy to count from a scorecard and the shots, and they shrink with decisions, not swing changes.'),
    ],
    'faq': [
     ('Can I count the Tiger 5 from a scorecard?', 'Partly. A scorecard shows doubles and par-5 bogeys. The other three need the shots: putts, the club on the approach and the shots around the green.'),
     ('How many Tiger 5 mistakes is normal for an amateur?', 'It depends on the level. Track your own count round by round and watch whether it really comes down, rather than comparing one round with a tour player.'),
    ],
    'cta': 'Golfimbul counts your Tiger 5 every round and shows, on a control chart, whether the count is really coming down.',
   },
   'es': {
    'title': 'Tiger 5 en golf: los cinco errores que te cuestan golpes',
    'h1': 'Tiger 5: los cinco errores que te cuestan golpes',
    'desc': 'Los Tiger 5 son cinco errores evitables: 3 putts, doble bogey, bogey en par 5, bogey con hierro corto y salvadas fáciles perdidas. Cómo contarlos y bajarlos.',
    'lead': 'Los <b>Tiger 5</b> son cinco errores que cuestan golpes sin mala suerte de por medio. Tiger Woods y su entrenador los contaban: el objetivo no era hacer más birdies, era regalar menos.',
    'blocks': [
     ('h2', 'Los cinco'),
     ('ul', ['<b>3 putts.</b> Dos putts tienen que ser el piso, no la meta.', '<b>Doble bogey o peor.</b> Un mal hoyo deshace tres buenos.', '<b>Bogey en par 5.</b> Los hoyos más fáciles, jugados como difíciles.', '<b>Bogey con hierro 9 o menos en la mano.</b> Un palo para hacer score y aun así un bogey.', '<b>Salvada fácil perdida.</b> Tres o más desde alrededor del green.']),
     ('h2', 'La vara de Tiger'),
     ('p', 'Según se cuenta, si los cinco sumaban seis o menos en las cuatro vueltas de un torneo, lo ganaba. Eso es cerca de uno y medio por vuelta, para el mejor jugador del mundo. Contá los tuyos en una vuelta y compará.'),
     ('h2', 'Un hoyo puede contar dos veces'),
     ('p', 'Un wedge a 25 pies y después tres putts para un 5 en un par 4 son dos errores: 3 putts, y un bogey con un hierro corto en la mano.'),
     ('h2', 'Por qué sirve para amateurs'),
     ('p', 'No necesitás pegarle mejor para hacer mejor score. Necesitás dejar de pagar por los mismos cinco errores en cada vuelta. Se cuentan fácil con la tarjeta y los tiros, y bajan con decisiones, no con cambios de swing.'),
    ],
    'faq': [
     ('¿Puedo contar los Tiger 5 con la tarjeta?', 'En parte. La tarjeta muestra dobles y bogeys en par 5. Los otros tres necesitan los tiros: los putts, el palo del approach y los tiros alrededor del green.'),
     ('¿Cuántos errores Tiger 5 son normales para un amateur?', 'Depende del nivel. Seguí tu propia cuenta vuelta a vuelta y mirá si baja de verdad, en lugar de comparar una vuelta con un jugador del tour.'),
    ],
    'cta': 'Golfimbul cuenta tus Tiger 5 en cada vuelta y te muestra, en un gráfico de control, si la cuenta baja de verdad.',
   }}},
 {'en': 'control-charts-golf', 'es': 'graficos-de-control-golf',
  'page': {
   'en': {
    'title': 'Control charts for golf: did you improve or just have a good day?',
    'h1': 'Control charts for golf',
    'desc': 'A control chart tells a real change in your golf from a good or bad day. How the limits are drawn from your own rounds, and the three signals that matter.',
    'lead': 'A <b>control chart</b> tells you whether your golf really changed or you just had a good day. It draws limits from your own rounds; only what falls outside them is news.',
    'blocks': [
     ('h2', 'Your scores always vary'),
     ('p', 'A 78 and an 84 can come from exactly the same game. Golf is a process, and every process varies. The question is not whether a round was good, but whether it was outside your normal.'),
     ('h2', 'How the limits are drawn'),
     ('p', 'Take your rounds in order. The middle line is your average. The limits sit at the average plus and minus 2.66 times the average gap between one round and the next (the moving range). This is the XmR chart, used for decades to run any process, from factories to hospitals.'),
     ('h2', 'Three signals of a real change'),
     ('ul', ['A round outside the limits.', 'Eight rounds in a row on the same side of your average.', 'Three of four rounds in a row close to the same limit.']),
     ('p', 'Everything else is noise. Do not change your swing because of one bad round, and do not celebrate a new level after one good one.'),
     ('h2', 'Why a trend line misleads'),
     ('p', 'A trend line always points somewhere, even through pure noise. A control chart only speaks when the evidence is there, and when a real change happens it redraws your limits from that point on.'),
    ],
    'faq': [
     ('How many rounds does a control chart need?', 'About 8 rounds give a first set of limits; around 20 make them steady.'),
     ('Can I use it for things other than score?', 'Yes. The same chart works for strokes gained, putts, greens in regulation or Tiger 5 mistakes.'),
    ],
    'cta': 'Golfimbul draws a control chart for every stat from your own rounds and tells you when a change is real.',
   },
   'es': {
    'title': 'Gráficos de control para golf: ¿mejoraste o tuviste un buen día?',
    'h1': 'Gráficos de control para golf',
    'desc': 'Un gráfico de control separa un cambio real en tu golf de un día bueno o malo. Cómo se dibujan los límites con tus propias vueltas y las tres señales que importan.',
    'lead': 'Un <b>gráfico de control</b> te dice si tu golf cambió de verdad o si solo tuviste un buen día. Dibuja límites con tus propias vueltas; solo lo que cae afuera es noticia.',
    'blocks': [
     ('h2', 'Tus scores siempre varían'),
     ('p', 'Un 78 y un 84 pueden salir exactamente del mismo juego. El golf es un proceso, y todo proceso varía. La pregunta no es si una vuelta fue buena, sino si estuvo fuera de tu normalidad.'),
     ('h2', 'Cómo se dibujan los límites'),
     ('p', 'Tomá tus vueltas en orden. La línea del medio es tu promedio. Los límites están en el promedio más y menos 2,66 veces la diferencia promedio entre una vuelta y la siguiente (el rango móvil). Es el gráfico XmR, que se usa hace décadas para gestionar cualquier proceso, de fábricas a hospitales.'),
     ('h2', 'Tres señales de un cambio real'),
     ('ul', ['Una vuelta fuera de los límites.', 'Ocho vueltas seguidas del mismo lado de tu promedio.', 'Tres de cuatro vueltas seguidas cerca del mismo límite.']),
     ('p', 'Todo lo demás es ruido. No cambies el swing por una mala vuelta, y no festejes un nivel nuevo después de una buena.'),
     ('h2', 'Por qué una línea de tendencia engaña'),
     ('p', 'Una línea de tendencia siempre apunta a algún lado, aunque sea puro ruido. Un gráfico de control solo habla cuando hay evidencia, y cuando ocurre un cambio real redibuja tus límites desde ese punto.'),
    ],
    'faq': [
     ('¿Cuántas vueltas necesita un gráfico de control?', 'Unas 8 vueltas dan un primer juego de límites; cerca de 20 los estabilizan.'),
     ('¿Sirve para algo más que el score?', 'Sí. El mismo gráfico sirve para strokes gained, putts, greens en regulación o errores Tiger 5.'),
    ],
    'cta': 'Golfimbul dibuja un gráfico de control para cada estadística con tus propias vueltas y te dice cuándo un cambio es real.',
   }}},
]

T = {'en': {'q': 'Questions', 'try': 'Try it with Golfimbul', 'btn': 'Start free', 'home': '/', 'by': 'By', 'upd': 'Updated', 'more': 'More guides'},
     'es': {'q': 'Preguntas', 'try': 'Probalo con Golfimbul', 'btn': 'Empezá gratis', 'home': '/es', 'by': 'Por', 'upd': 'Actualizado', 'more': 'Más guías'}}
DATE = {'en': 'December 17, 2026', 'es': '17 de diciembre de 2026'}


def block(b):
    k, v = b
    if k == 'h2':
        return '<h2>' + html.escape(v) + '</h2>'
    if k == 'p':
        return '<p>' + v + '</p>'
    if k == 'ul':
        return '<ul>' + ''.join('<li>' + x + '</li>' for x in v) + '</ul>'
    if k == 'table':
        head = '<tr>' + ''.join('<th>' + html.escape(c) + '</th>' for c in v[0]) + '</tr>'
        rows = ''.join('<tr>' + ''.join('<td>' + html.escape(c) + '</td>' for c in r) + '</tr>' for r in v[1:])
        return '<table class="gtbl"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>'
    raise ValueError(k)


def strip(h):
    import re
    return html.unescape(re.sub(r'<[^>]+>', '', h))


def page(topic, lang):
    P = topic['page'][lang]
    t = T[lang]
    url = SITE + '/' + topic[lang]
    alt = ''.join('<link rel="alternate" hreflang="%s" href="%s/%s">' % (l, SITE, topic[l]) for l in ('en', 'es'))
    alt += '<link rel="alternate" hreflang="x-default" href="%s/%s">' % (SITE, topic['en'])
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "headline": P['h1'], "description": P['desc'], "inLanguage": lang, "url": url, "author": AUTHOR,
         "publisher": {"@type": "Organization", "name": "Golfimbul", "url": SITE + "/", "logo": {"@type": "ImageObject", "url": SITE + "/icons/icon-512.png"}},
         "datePublished": UPDATED, "dateModified": UPDATED, "image": SITE + "/og-golfimbul-v2.jpg"},
        {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in P['faq']]}]}
    others = ''.join('<li><a href="/%s">%s</a></li>' % (o[lang], html.escape(o['page'][lang]['h1'])) for o in TOPICS if o is not topic)
    body = ''.join(block(b) for b in P['blocks'])
    faq = '<h2>' + t['q'] + '</h2>' + ''.join('<h3>' + html.escape(q) + '</h3><p>' + html.escape(a) + '</p>' for q, a in P['faq'])
    return ('<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<title>' + html.escape(P['title']) + ' | Golfimbul</title>'
            '<meta name="description" content="' + html.escape(P['desc']) + '">'
            '<link rel="canonical" href="' + url + '">' + alt +
            '<meta property="og:title" content="' + html.escape(P['title']) + '"><meta property="og:description" content="' + html.escape(P['desc']) + '">'
            '<meta property="og:url" content="' + url + '"><meta property="og:image" content="' + SITE + '/og-golfimbul-v2.jpg"><meta property="og:type" content="article">'
            '<meta property="og:locale" content="' + ('es_AR' if lang == 'es' else 'en_US') + '"><meta name="twitter:card" content="summary_large_image">'
            '<link rel="icon" href="/golfimbul-icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/legal.css">'
            '<style>.gtbl{width:100%;border-collapse:collapse;margin:12px 0}.gtbl th,.gtbl td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:right}.gtbl th:first-child,.gtbl td:first-child{text-align:left}'
            '.gby{color:var(--soft);font-size:13px;margin:0 0 18px}.gcta{margin:30px 0 10px;padding:18px 20px;border:1px solid var(--line);border-radius:14px;background:var(--paper)}'
            '.gcta a.go{display:inline-block;margin-top:10px;padding:10px 18px;border-radius:11px;background:var(--pine);color:#fff;text-decoration:none;font:700 12px var(--cond);letter-spacing:.08em;text-transform:uppercase}</style>'
            '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + '</script>'
            '</head><body><header class="lg"><a href="' + t['home'] + '" class="brand"><img src="/golfimbul-icon.svg" alt="">Golfimbul</a></header><main>'
            '<h1>' + html.escape(P['h1']) + '</h1>'
            '<p class="gby">' + t['by'] + ' <a href="/about">Guido Sargiotto</a> · ' + t['upd'] + ' ' + DATE[lang] + '</p>'
            '<p class="lead">' + P['lead'] + '</p>' + body + faq +
            '<div class="gcta"><b>' + t['try'] + '</b><p>' + html.escape(P['cta']) + '</p><a class="go" href="' + t['home'] + '">' + t['btn'] + '</a></div>'
            '<h2>' + t['more'] + '</h2><ul>' + others + '<li><a href="/' + ('golf-guiado-por-procesos' if lang == 'es' else 'process-driven-golf') + '">' + ('¿Qué es el golf guiado por procesos?' if lang == 'es' else 'What is Process-Driven Golf?') + '</a></li></ul>'
            '</main><footer class="lg"></footer><script src="/legal.js"></script></body></html>\n')


def sitemap_entries():
    out = []
    for tp in TOPICS:
        alt = ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s/%s"/>' % (l, SITE, tp[l]) for l in ('en', 'es'))
        for l in ('en', 'es'):
            out.append('  <url><loc>%s/%s</loc><lastmod>%s</lastmod>\n    %s</url>' % (SITE, tp[l], UPDATED, alt))
    return '\n'.join(out)


for tp in TOPICS:
    for lang in ('en', 'es'):
        io.open(os.path.join(root, tp[lang] + '.html'), 'w', encoding='utf-8').write(page(tp, lang))
print('guides:', ', '.join(tp[l] for tp in TOPICS for l in ('en', 'es')))
