"""Builds the guide pages (one English and one Spanish page per topic) from the content below.
Run from the repo root:  python design/build_articles.py   (build_staging.py runs it too).
Each page: its own URL, the EN/ES pair linked for search engines, the founder as author, and a FAQ that matches the questions on the page."""
import io, os, json, html

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://golfimbul.com'
UPDATED = '2026-12-21'
AUTHOR = {"@type": "Person", "@id": SITE + "/about#guido", "name": "Guido Sargiotto", "url": SITE + "/about", "jobTitle": "Founder of Golfimbul"}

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
     ('h2', 'What each level looks like'),
     ('p', 'The benchmarks Golfimbul uses, by the score a golfer usually shoots:'),
     ('table', [['Golfer who shoots', 'Greens in regulation a round', 'Half the shots from 150 yd in the fairway finish within'], ['71 (PGA Tour pro)', '11.6', '23 ft'], ['80', '7.0', '42 ft'], ['90', '3.9', '56 ft'], ['100', '1.9', '73 ft']]),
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
     ('h2', 'Cómo se ve cada nivel'),
     ('p', 'Las referencias que usa Golfimbul, según el score que suele hacer un golfista:'),
     ('table', [['Golfista que hace', 'Greens en regulación por vuelta', 'La mitad de los tiros desde 150 yd en fairway termina a menos de'], ['71 (profesional del PGA Tour)', '11,6', '23 pies'], ['80', '7,0', '42 pies'], ['90', '3,9', '56 pies'], ['100', '1,9', '73 pies']]),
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
     ('h2', 'A real round, counted'),
     ('p', 'A 73 on a par 72, from the founder\'s own rounds. Seven Tiger 5 mistakes, all on four holes:'),
     ('table', [['Hole', 'Par', 'Score', 'Tiger 5 mistakes'], ['1', '4', '7', '3-putt, double bogey or worse, bogey with a short iron'], ['3', '5', '7', 'Bogey on a par 5, bogey with a short iron'], ['16', '5', '6', 'Bogey on a par 5'], ['17', '3', '4', 'Blown easy save']]),
     ('p', 'Those four holes cost 7 over par. The other fourteen were played in 6 under. The round was not lost by a lack of birdies.'),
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
     ('h2', 'Una vuelta real, contada'),
     ('p', 'Un 73 en un par 72, de las vueltas del fundador. Siete errores Tiger 5, todos en cuatro hoyos:'),
     ('table', [['Hoyo', 'Par', 'Score', 'Errores Tiger 5'], ['1', '4', '7', '3 putts, doble bogey o peor, bogey con un hierro corto'], ['3', '5', '7', 'Bogey en par 5, bogey con un hierro corto'], ['16', '5', '6', 'Bogey en par 5'], ['17', '3', '4', 'Salvada fácil perdida']]),
     ('p', 'Esos cuatro hoyos costaron 7 sobre el par. Los otros catorce se jugaron en 6 bajo el par. La vuelta no se perdió por falta de birdies.'),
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
     ('h2', 'A real example'),
     ('p', 'The founder\'s score to par over 79 rounds. For the first 23 rounds the average was <b>+4.8</b>, with limits from −6.8 to +16.4: on a par 72, a 70 and an 86 were the same game. Then came eight rounds in a row better than +4.8 (−2, −5, +3, +2, +3, +1, +1, +4). That run was the signal. The chart redrew the limits, and the average over the 56 rounds since is <b>+2.3</b>.'),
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
     ('h2', 'Un ejemplo real'),
     ('p', 'El score contra el par del fundador en 79 vueltas. En las primeras 23 el promedio fue <b>+4,8</b>, con límites de −6,8 a +16,4: en un par 72, un 70 y un 86 eran el mismo juego. Después vinieron ocho vueltas seguidas mejores que +4,8 (−2, −5, +3, +2, +3, +1, +1, +4). Esa racha fue la señal. El gráfico volvió a dibujar los límites, y el promedio de las 56 vueltas desde entonces es <b>+2,3</b>.'),
     ('h2', 'Por qué una línea de tendencia engaña'),
     ('p', 'Una línea de tendencia siempre apunta a algún lado, aunque sea puro ruido. Un gráfico de control solo habla cuando hay evidencia, y cuando ocurre un cambio real redibuja tus límites desde ese punto.'),
    ],
    'faq': [
     ('¿Cuántas vueltas necesita un gráfico de control?', 'Unas 8 vueltas dan un primer juego de límites; cerca de 20 los estabilizan.'),
     ('¿Sirve para algo más que el score?', 'Sí. El mismo gráfico sirve para strokes gained, putts, greens en regulación o errores Tiger 5.'),
    ],
    'cta': 'Golfimbul dibuja un gráfico de control para cada estadística con tus propias vueltas y te dice cuándo un cambio es real.',
   }}},
 {'en': 'how-golfimbul-works', 'es': 'como-funciona-golfimbul',
  'page': {
   'en': {
    'title': 'How Golfimbul works: the method, the formulas and its limits',
    'h1': 'How Golfimbul works',
    'desc': 'The charts, the formulas, how often they are wrong, how practice priorities are ranked, and a worked example with real rounds.',
    'lead': 'What Golfimbul computes, with the formulas, the assumptions, a worked example from <b>79 real rounds</b>, and the places where it can be wrong.',
    'blocks': [
     ('h2', 'The question it answers'),
     ('p', 'After a round you want to know one thing: <b>did my game change, or was that an ordinary day?</b> Golfimbul answers it with the control charts used in industry for a century, built from your own rounds.'),
     ('h2', 'The chart and its limits'),
     ('p', 'Each number (score to par, strokes gained, greens, putts) gets an <b>individuals chart</b>: one point per round, in order. Three values are drawn:'),
     ('ul', ['<b>Average</b> = the mean of the rounds in the current stage.',
             '<b>Average moving range</b> = the mean of the differences between consecutive rounds.',
             '<b>Limits</b> = average ± 2.66 × average moving range. (2.66 is 3 ÷ 1.128, the standard constant for consecutive pairs.)']),
     ('p', 'Example: rounds of 10, 12, 11, 13, 12 give an average of 11.6, consecutive differences of 2, 1, 2, 1 (mean 1.5), and limits of 11.6 ± 3.99: <b>7.61 to 15.59</b>.'),
     ('h2', 'What counts as a change'),
     ('ul', ['<b>One round beyond a limit.</b>', '<b>Eight rounds in a row</b> on the same side of the average.', '<b>Three of four rounds</b> closer to a limit than to the average.']),
     ('p', 'When one of these happens, a new stage starts and the limits are worked out again from the rounds that follow. Everything else is ordinary variation.'),
     ('h2', 'Too few rounds'),
     ('table', [['Rounds logged', 'What you see'], ['Under 5', 'Your numbers, no limits'], ['5 to 11', 'Provisional limits, drawn dotted'], ['8 or more', 'Changes start to be reported'], ['12 or more', 'Full limits']]),
     ('p', 'Eight rounds is a practical minimum, not a guarantee. Limits from few rounds are wide and move as rounds are added.'),
     ('h2', 'Rare events use a different chart'),
     ('p', '3-putts, double bogeys, bogeys on par 5s and penalties are small counts, mostly 0, 1 or 2 a round. Ordinary limits fail there, so these use a <b>running tally</b> (CUSUM): each round adds how many more you had than usual, or subtracts how many fewer. A sustained drift either way is reported.'),
     ('h2', 'How often it is wrong'),
     ('p', 'We simulated 10,000 golfers with 20 rounds on the chart, then 8 to 12 more:'),
     ('table', [['Situation', 'Result'], ['A real change of 2 standard deviations, found within 12 rounds', '99 in 100'], ['No change at all, yet a signal within 8 rounds', '13 in 100']]),
     ('p', 'So a signal is strong evidence, not proof. One that holds over the next rounds is real; one that disappears was luck. Golf scores are lopsided (a blow-up is easier than a career round), so false signals fall mostly on the bad side: treat a single bad round beyond the limit as worth a look, not as a verdict.'),
     ('h2', 'Strokes gained'),
     ('p', '<b>Strokes gained = expected strokes before − expected strokes after − 1</b>, for every shot, from its lie and its distance to the hole. The expected strokes come from published averages for the benchmark you choose, from a PGA Tour pro to a 100-shooter. Because it is measured shot by shot, it compares across courses better than the score does.'),
     ('h2', 'How practice priorities are ranked'),
     ('p', 'Each skill (for example approach shots from 150 to 200 yards) is scored by <b>strokes lost a round</b> against your goal: how often you face it × how much you lose each time. Skills are ranked by that number, largest first. A few always carry most of the loss, and those are the ones Improve gives you drills for.'),
     ('h2', 'A worked example: 79 real rounds'),
     ('p', 'The founder\'s own rounds, September 2025 to December 2026, against a scratch golfer.'),
     ('table', [['Around the green', 'Rounds', 'Average a round', 'What the chart said'],
                ['Stage 1', '1 to 15', '−0.92', 'The weakest part of the game'],
                ['Stage 2', '16 to 42', '+1.47', 'Eight in a row above the old average: a real gain of 2.4 strokes'],
                ['Stage 3', '43 to 79', '+0.55', 'One round beyond the limit: part of the gain was given back']]),
     ('p', 'The eight rounds that confirmed the gain: +1.24, +0.94, +2.45, +0.57, +2.47, +3.37, +1.64, +3.42, against an old average of −0.92.'),
     ('p', 'The score followed: an average of <b>+4.8</b> over the first 23 rounds, then eight in a row better, and <b>+2.3</b> over the 56 rounds since.'),
     ('h2', 'Known limits'),
     ('ul', ['<b>You log the shots.</b> A wrong lie or distance gives a wrong number. The scorecard cross-check catches missing strokes, not a wrong distance.',
             '<b>Score to par is not adjusted</b> for course difficulty or weather. A run on an easier course can look like an improvement. Strokes gained is less affected.',
             '<b>Benchmarks are averages</b> for a level of golfer, not a specific person.',
             '<b>The charts describe, they do not explain.</b> They say that something changed and when. Why is for you and your coach.']),
     ('h2', 'How it is checked'),
     ('p', 'Every release runs 31 automated checks: the limits against arithmetic done by hand, each change rule, the strokes-gained arithmetic, and the simulation above.'),
     ('h2', 'Recent changes'),
     ('ul', ['<b>December 19, 2026.</b> Faster loading. Automated checks on the statistics. A round that cannot be right now asks before it is saved.',
             '<b>December 18, 2026.</b> Full-screen charts with zoom. Round report shows each hole in the logging table.',
             '<b>December 17, 2026.</b> Guides on strokes gained, the Tiger 5 and control charts, in English and Spanish.']),
    ],
    'faq': [
     ('Do the charts assume my scores follow a bell curve?', 'No. The limits come from the differences between your consecutive rounds and work for lopsided data, but false signals are then more frequent on the bad side.'),
     ('Why eight rounds?', 'It is the fewest rounds at which a run of eight can exist and the limits start to be useful. They are provisional until about 12 rounds.'),
     ('Can a signal be wrong?', 'Yes. In our simulation 13 in 100 golfers whose game had not changed saw a signal within eight rounds. A signal that holds over the next rounds is real.'),
    ],
    'cta': 'Log a round and see your own chart. The first limits appear after five rounds.',
   },
   'es': {
    'title': 'Cómo funciona Golfimbul: el método, las fórmulas y sus límites',
    'h1': 'Cómo funciona Golfimbul',
    'desc': 'Los gráficos, las fórmulas, cada cuánto se equivocan, cómo se ordenan las prioridades de práctica, y un ejemplo con vueltas reales.',
    'lead': 'Qué calcula Golfimbul, con las fórmulas, los supuestos, un ejemplo con <b>79 vueltas reales</b>, y los lugares donde se puede equivocar.',
    'blocks': [
     ('h2', 'La pregunta que responde'),
     ('p', 'Después de una vuelta querés saber una sola cosa: <b>¿cambió mi juego, o fue un día cualquiera?</b> Golfimbul lo responde con los gráficos de control que la industria usa hace un siglo, armados con tus propias vueltas.'),
     ('h2', 'El gráfico y sus límites'),
     ('p', 'Cada número (score contra el par, strokes gained, greens, putts) tiene un <b>gráfico de individuales</b>: un punto por vuelta, en orden. Se dibujan tres valores:'),
     ('ul', ['<b>Promedio</b> = la media de las vueltas de la etapa actual.',
             '<b>Rango móvil promedio</b> = la media de las diferencias entre vueltas consecutivas.',
             '<b>Límites</b> = promedio ± 2,66 × rango móvil promedio. (2,66 es 3 ÷ 1,128, la constante estándar para pares consecutivos.)']),
     ('p', 'Ejemplo: vueltas de 10, 12, 11, 13, 12 dan un promedio de 11,6, diferencias consecutivas de 2, 1, 2, 1 (media 1,5), y límites de 11,6 ± 3,99: <b>de 7,61 a 15,59</b>.'),
     ('h2', 'Qué cuenta como un cambio'),
     ('ul', ['<b>Una vuelta más allá de un límite.</b>', '<b>Ocho vueltas seguidas</b> del mismo lado del promedio.', '<b>Tres de cuatro vueltas</b> más cerca de un límite que del promedio.']),
     ('p', 'Cuando pasa alguna de estas, empieza una etapa nueva y los límites se vuelven a calcular con las vueltas que siguen. Todo lo demás es variación normal.'),
     ('h2', 'Pocas vueltas'),
     ('table', [['Vueltas cargadas', 'Qué ves'], ['Menos de 5', 'Tus números, sin límites'], ['De 5 a 11', 'Límites provisorios, en línea punteada'], ['8 o más', 'Se empiezan a informar los cambios'], ['12 o más', 'Límites completos']]),
     ('p', 'Ocho vueltas es un mínimo práctico, no una garantía. Los límites con pocas vueltas son anchos y se mueven al sumar vueltas.'),
     ('h2', 'Los eventos raros usan otro gráfico'),
     ('p', 'Los 3 putts, los dobles bogeys, los bogeys en par 5 y las penalidades son conteos chicos, casi siempre 0, 1 o 2 por vuelta. Ahí los límites comunes fallan, así que usan una <b>cuenta acumulada</b> (CUSUM): cada vuelta suma cuántos tuviste de más, o resta cuántos de menos. Se informa una deriva sostenida para cualquiera de los dos lados.'),
     ('h2', 'Cada cuánto se equivoca'),
     ('p', 'Simulamos 10.000 golfistas con 20 vueltas en el gráfico, y después de 8 a 12 más:'),
     ('table', [['Situación', 'Resultado'], ['Un cambio real de 2 desvíos estándar, detectado en 12 vueltas', '99 de 100'], ['Ningún cambio, y aun así una señal en 8 vueltas', '13 de 100']]),
     ('p', 'Por eso una señal es evidencia fuerte, no una prueba. La que se sostiene en las vueltas siguientes es real; la que desaparece fue suerte. Los scores de golf son asimétricos (es más fácil una vuelta desastrosa que la mejor de tu vida), así que las señales falsas caen sobre todo del lado malo: una sola vuelta mala fuera del límite merece una mirada, no un veredicto.'),
     ('h2', 'Strokes gained'),
     ('p', '<b>Strokes gained = golpes esperados antes − golpes esperados después − 1</b>, para cada tiro, según su lie y su distancia al hoyo. Los golpes esperados salen de promedios publicados para la referencia que elijas, desde un profesional del PGA Tour hasta quien hace 100. Como se mide tiro por tiro, se compara entre canchas mejor que el score.'),
     ('h2', 'Cómo se ordenan las prioridades de práctica'),
     ('p', 'Cada habilidad (por ejemplo, approach de 150 a 200 yardas) se mide en <b>golpes perdidos por vuelta</b> contra tu objetivo: cuántas veces la enfrentás × cuánto perdés cada vez. Las habilidades se ordenan por ese número, de mayor a menor. Unas pocas concentran casi toda la pérdida, y para esas Mejorar te da ejercicios.'),
     ('h2', 'Un ejemplo: 79 vueltas reales'),
     ('p', 'Las vueltas del fundador, de septiembre de 2025 a diciembre de 2026, contra un golfista scratch.'),
     ('table', [['Alrededor del green', 'Vueltas', 'Promedio por vuelta', 'Qué dijo el gráfico'],
                ['Etapa 1', '1 a 15', '−0,92', 'La parte más floja del juego'],
                ['Etapa 2', '16 a 42', '+1,47', 'Ocho seguidas arriba del promedio anterior: una mejora real de 2,4 golpes'],
                ['Etapa 3', '43 a 79', '+0,55', 'Una vuelta más allá del límite: se devolvió parte de la mejora']]),
     ('p', 'Las ocho vueltas que confirmaron la mejora: +1,24, +0,94, +2,45, +0,57, +2,47, +3,37, +1,64, +3,42, contra un promedio anterior de −0,92.'),
     ('p', 'El score acompañó: un promedio de <b>+4,8</b> en las primeras 23 vueltas, después ocho seguidas mejores, y <b>+2,3</b> en las 56 vueltas desde entonces.'),
     ('h2', 'Límites conocidos'),
     ('ul', ['<b>Los tiros los cargás vos.</b> Un lie o una distancia mal cargados dan un número equivocado. El control contra la tarjeta detecta golpes faltantes, no una distancia mal puesta.',
             '<b>El score contra el par no se ajusta</b> por dificultad de la cancha ni por el clima. Una racha en una cancha más fácil puede parecer una mejora. Strokes gained se ve menos afectado.',
             '<b>Las referencias son promedios</b> de un nivel de golfista, no de una persona.',
             '<b>Los gráficos describen, no explican.</b> Dicen que algo cambió y cuándo. El porqué es tuyo y de tu coach.']),
     ('h2', 'Cómo se controla'),
     ('p', 'Cada versión corre 31 controles automáticos: los límites contra cuentas hechas a mano, cada regla de cambio, la aritmética de strokes gained, y la simulación de arriba.'),
     ('h2', 'Cambios recientes'),
     ('ul', ['<b>19 de diciembre de 2026.</b> Carga más rápida. Controles automáticos de las estadísticas. Una vuelta que no puede estar bien ahora pregunta antes de guardarse.',
             '<b>18 de diciembre de 2026.</b> Gráficos a pantalla completa con zoom. El informe de la vuelta muestra cada hoyo en la tabla de carga.',
             '<b>17 de diciembre de 2026.</b> Guías sobre strokes gained, los Tiger 5 y los gráficos de control, en inglés y en español.']),
    ],
    'faq': [
     ('¿Los gráficos suponen que mis scores siguen una campana?', 'No. Los límites salen de las diferencias entre tus vueltas consecutivas y funcionan con datos asimétricos, pero entonces las señales falsas son más frecuentes del lado malo.'),
     ('¿Por qué ocho vueltas?', 'Es la menor cantidad con la que puede existir una racha de ocho y los límites empiezan a servir. Son provisorios hasta unas 12 vueltas.'),
     ('¿Una señal puede estar equivocada?', 'Sí. En nuestra simulación, 13 de cada 100 golfistas cuyo juego no había cambiado vieron una señal en ocho vueltas. La que se sostiene en las vueltas siguientes es real.'),
    ],
    'cta': 'Cargá una vuelta y mirá tu propio gráfico. Los primeros límites aparecen a las cinco vueltas.',
   },
  }},
 {'en': 'golfimbul-vs-golf-stats-apps', 'es': 'golfimbul-vs-apps-de-estadisticas-de-golf',
  'page': {
   'en': {
    'title': 'Golfimbul compared with golf stats apps: what each kind does',
    'h1': 'Golfimbul compared with golf stats apps',
    'desc': 'Sensor systems, GPS apps, analytics tools and Golfimbul: what each one does, what it costs, and what Golfimbul does not do.',
    'lead': 'Most golf stats products answer <b>where you lose strokes</b>. Golfimbul adds a second question: <b>did your game really change, or was it a good week?</b> Here is how the kinds of product differ, including what Golfimbul does not do.',
    'blocks': [
     ('h2', 'Four kinds of product'),
     ('table', [['Kind', 'How shots get in', 'Typical cost (US, December 2026)', 'What you get'],
                ['Sensor and watch systems', 'Sensors on the clubs or a watch; you correct what it missed', 'US$250 to US$800 of hardware, some with a yearly fee', 'Automatic tracking, GPS distances, strokes gained'],
                ['GPS and social apps', 'GPS on the phone; strokes gained in the top tier', 'Around US$100 a year for the tier with strokes gained', 'Distances, scoring, side games, strokes gained'],
                ['Analytics tools', 'You enter the shots, or import them', 'US$55 to US$300 a year', 'Strokes gained against a benchmark, practice suggestions'],
                ['Golfimbul', 'You enter lie and distance in a table, after or during the round', 'Free; paid plans from about US$4.92 a month', 'Strokes gained, Tiger 5, control charts, process compliance, practice priorities']]),
     ('h2', 'What only Golfimbul does, as far as we found'),
     ('ul', ['<b>Tells a real change from a good week.</b> Control charts with limits from your own rounds. We reviewed the public pages of 13 products in December 2026 and found none that describes a method for this.',
             '<b>Measures the process, not only the result.</b> One tap a shot records whether you followed your own process, and what skipping it costs you.',
             '<b>Built in Spanish and English.</b> Most analytics tools are English only.',
             '<b>No hardware.</b> A scorecard and a pencil are enough on the course.']),
     ('h2', 'What Golfimbul does not do'),
     ('ul', ['<b>No GPS and no distances on the course.</b> Keep your watch or rangefinder for that.',
             '<b>No automatic shot tracking.</b> Logging a round takes 5 to 15 minutes, depending on how much detail you choose.',
             '<b>No app in the App Store or Google Play.</b> It runs in the browser and can be added to the phone\'s home screen.',
             '<b>No swing analysis, no video.</b>']),
     ('h2', 'Which one fits you'),
     ('ul', ['You want distances and automatic tracking, and do not mind correcting shots afterwards: a <b>sensor or watch system</b>.',
             'You want GPS, scoring and games with friends: a <b>GPS app</b>.',
             'You want to know what to practice and whether it is working, and you will spend ten minutes on a round to find out: <b>Golfimbul</b>.']),
     ('p', 'They also combine: many golfers keep a GPS watch on the course and log the round in Golfimbul afterwards.'),
     ('h2', 'About this page'),
     ('p', 'Prices and features of other products change. The figures here are ranges we collected from their public pages in December 2026; check each product for its current offer.'),
    ],
    'faq': [
     ('Do I need a GPS watch to use Golfimbul?', 'No. You need the lie and the distance to the hole of each shot, which you can read from the course markers, a rangefinder or a watch you already own.'),
     ('Can I bring my rounds from another product?', 'Yes, as far as your data allows. Golfimbul imports rounds from a shot-by-shot spreadsheet and from Garmin exports.'),
    ],
    'cta': 'Log one round and see what a control chart of your own game looks like.',
   },
   'es': {
    'title': 'Golfimbul frente a las apps de estadísticas de golf: qué hace cada tipo',
    'h1': 'Golfimbul frente a las apps de estadísticas de golf',
    'desc': 'Sistemas con sensores, apps con GPS, herramientas de análisis y Golfimbul: qué hace cada uno, cuánto cuesta, y qué no hace Golfimbul.',
    'lead': 'Casi todos los productos de estadísticas de golf responden <b>dónde perdés golpes</b>. Golfimbul suma una segunda pregunta: <b>¿tu juego cambió de verdad, o fue una buena semana?</b> Así se diferencian los tipos de producto, incluido lo que Golfimbul no hace.',
    'blocks': [
     ('h2', 'Cuatro tipos de producto'),
     ('table', [['Tipo', 'Cómo entran los tiros', 'Costo típico (EE. UU., diciembre de 2026)', 'Qué te da'],
                ['Sistemas con sensores y relojes', 'Sensores en los palos o un reloj; corregís lo que no detectó', 'US$250 a US$800 de equipo, algunos con cuota anual', 'Registro automático, distancias por GPS, strokes gained'],
                ['Apps con GPS y red social', 'GPS en el teléfono; strokes gained en el plan más alto', 'Cerca de US$100 por año en el plan con strokes gained', 'Distancias, score, juegos, strokes gained'],
                ['Herramientas de análisis', 'Cargás los tiros, o los importás', 'US$55 a US$300 por año', 'Strokes gained contra una referencia, sugerencias de práctica'],
                ['Golfimbul', 'Cargás lie y distancia en una tabla, después o durante la vuelta', 'Gratis; planes pagos desde unos US$4,92 por mes', 'Strokes gained, Tiger 5, gráficos de control, cumplimiento del proceso, prioridades de práctica']]),
     ('h2', 'Lo que solo hace Golfimbul, hasta donde encontramos'),
     ('ul', ['<b>Distingue un cambio real de una buena semana.</b> Gráficos de control con límites tomados de tus propias vueltas. Revisamos las páginas públicas de 13 productos en diciembre de 2026 y no encontramos ninguno que describa un método para esto.',
             '<b>Mide el proceso, no solo el resultado.</b> Un toque por tiro registra si seguiste tu propio proceso, y cuánto te cuesta saltearlo.',
             '<b>Hecho en español y en inglés.</b> La mayoría de las herramientas de análisis están solo en inglés.',
             '<b>Sin equipo.</b> En la cancha alcanza con una tarjeta y un lápiz.']),
     ('h2', 'Lo que Golfimbul no hace'),
     ('ul', ['<b>No tiene GPS ni distancias en la cancha.</b> Para eso, seguí usando tu reloj o tu telémetro.',
             '<b>No registra los tiros automáticamente.</b> Cargar una vuelta lleva de 5 a 15 minutos, según el detalle que elijas.',
             '<b>No está en el App Store ni en Google Play.</b> Funciona en el navegador y se puede agregar a la pantalla de inicio del teléfono.',
             '<b>No analiza el swing ni usa video.</b>']),
     ('h2', 'Cuál te sirve'),
     ('ul', ['Querés distancias y registro automático, y no te molesta corregir tiros después: un <b>sistema con sensores o reloj</b>.',
             'Querés GPS, score y juegos con amigos: una <b>app con GPS</b>.',
             'Querés saber qué practicar y si está funcionando, y le dedicás diez minutos a una vuelta para saberlo: <b>Golfimbul</b>.']),
     ('p', 'También se combinan: muchos golfistas usan un reloj con GPS en la cancha y cargan la vuelta en Golfimbul después.'),
     ('h2', 'Sobre esta página'),
     ('p', 'Los precios y funciones de otros productos cambian. Las cifras de acá son rangos que tomamos de sus páginas públicas en diciembre de 2026; consultá la oferta actual de cada producto.'),
    ],
    'faq': [
     ('¿Necesito un reloj con GPS para usar Golfimbul?', 'No. Necesitás el lie y la distancia al hoyo de cada tiro, que podés leer en las marcas de la cancha, con un telémetro o con el reloj que ya tengas.'),
     ('¿Puedo traer mis vueltas de otro producto?', 'Sí, hasta donde lo permitan tus datos. Golfimbul importa vueltas desde una planilla tiro por tiro y desde las exportaciones de Garmin.'),
    ],
    'cta': 'Cargá una vuelta y mirá cómo se ve un gráfico de control de tu propio juego.',
   },
  }},
]

T = {'en': {'q': 'Questions', 'try': 'Try it with Golfimbul', 'btn': 'Start free', 'home': '/', 'by': 'By', 'upd': 'Updated', 'more': 'More guides'},
     'es': {'q': 'Preguntas', 'try': 'Probalo con Golfimbul', 'btn': 'Empezá gratis', 'home': '/es', 'by': 'Por', 'upd': 'Actualizado', 'more': 'Más guías'}}
DATE = {'en': 'December 21, 2026', 'es': '21 de diciembre de 2026'}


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

# the guides hub: one page listing every guide, linked from the menu (English /guides, Spanish /guias)
HUB = {'en': ('guides', 'Golf guides: strokes gained, Tiger 5, control charts | Golfimbul', 'Guides', 'Short, plain guides to the ideas behind Golfimbul: strokes gained, the Tiger 5, control charts and how the method works.', 'process-driven-golf', 'What is Process-Driven Golf?', 'Golf analyzed as a process: find what costs strokes, change it, and check that the change was real.'),
       'es': ('guias', 'Guías de golf: strokes gained, Tiger 5, gráficos de control | Golfimbul', 'Guías', 'Guías cortas y simples sobre las ideas detrás de Golfimbul: strokes gained, los Tiger 5, los gráficos de control y cómo funciona el método.', 'golf-guiado-por-procesos', '¿Qué es el golf guiado por procesos?', 'El golf analizado como un proceso: encontrar qué cuesta golpes, cambiarlo, y comprobar que el cambio fue real.')}
for lang in ('en', 'es'):
    slug, title, h1, desc, pslug, pname, pdesc = HUB[lang]
    alt = ''.join('<link rel="alternate" hreflang="%s" href="%s/%s">' % (l, SITE, HUB[l][0]) for l in ('en', 'es')) + '<link rel="alternate" hreflang="x-default" href="%s/guides">' % SITE
    items = ''.join('<li><a href="/%s"><b>%s</b></a><br>%s</li>' % (tp[lang], html.escape(tp['page'][lang]['h1']), html.escape(tp['page'][lang]['desc'])) for tp in TOPICS)
    items += '<li><a href="/%s"><b>%s</b></a><br>%s</li>' % (pslug, html.escape(pname), html.escape(pdesc))
    io.open(os.path.join(root, slug + '.html'), 'w', encoding='utf-8').write(
        '<!DOCTYPE html><html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        '<title>' + html.escape(title) + '</title><meta name="description" content="' + html.escape(desc) + '"><link rel="canonical" href="' + SITE + '/' + slug + '">' + alt +
        '<meta property="og:title" content="' + html.escape(title) + '"><meta property="og:description" content="' + html.escape(desc) + '"><meta property="og:image" content="' + SITE + '/og-golfimbul-v2.jpg"><meta property="og:url" content="' + SITE + '/' + slug + '">'
        '<link rel="icon" href="/golfimbul-icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/legal.css"><style>.ghub{list-style:none;padding:0}.ghub li{padding:16px 0;border-bottom:1px solid var(--line);line-height:1.5}.ghub a{font-size:19px}</style></head>'
        '<body><header class="lg"></header><main><h1>' + html.escape(h1) + '</h1><p>' + html.escape(desc) + '</p><ul class="ghub">' + items + '</ul></main><footer class="lg"></footer><script src="/legal.js"></script></body></html>\n')
print('hub: guides, guias')
