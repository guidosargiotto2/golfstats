# Research: the best statistics app for amateurs (Dec 23, 2026)

Four parallel studies: shot and score prediction, analysis and charts of the leading
products, UX/UI of golf and personal-data apps, and an inventory of what Golfimbul has.
Vendor pages are marketing; figures from search excerpts should be checked before being hard-coded.

## What Golfimbul already has (and the leaders do not)
- Shot-by-shot logging by hand with lie, distance, club, dispersion, read, start line, compliance; four logging levels; own number pad.
- Strokes gained from the shots with a Tour table shifted per level (scratch, 5, 10, 15, 20, 25), 'around the green' setting, net par.
- Process charts (XmR, CUSUM, stages, limits) and a round read against the golfer's own limits with sigma bands. Nobody else has this: every product compares to a population, not to the golfer's own normal.
- Tiger 5 mistakes, score lever (which mistake moves the score), putting pillars, dispersion with process price, drills library with weekly rotation, homework, coach workspace with decision rules.

## Gaps, ordered by value for an amateur
1. **Benchmarks per handicap are shifted Tour tables.** Shot Scope (74M shots) and Broadie give real anchors per level: GIR, proximity by band, make % by putt distance, 3-putts, scrambling, scoring by par. Replace the shifted table with level tables calibrated to those anchors; show "based on N rounds" and withhold verdicts under 8 rounds (24 for off the tee and around the green). Highest value: every number in the app depends on it.
2. **No aiming or club engine.** DECADE and Arccos Caddie: per-club pattern (carry, lateral SD, depth SD) + expected strokes by landing lie → best target. Golfimbul already logs club and miss direction; after ~30 shots per club it can say "driver, aim 12 yd left of centre: expected 4.05 vs 4.19 at the flag" and P(fairway / rough / penalty). Nobody does this from hand-logged data.
3. **No score forecast.** Per-hole Monte Carlo from the golfer's own hole-type distributions: expected score on this course, P(break 80/90/100), and the "anti-handicap" floor. Says before the round what a good day is, and after the round whether it was luck.
4. **Six-number barrier view.** Shot Scope 6's reduction (troublesome tee shots, distance, GIR, multiple shots inside 70 yd, three-putts, missed putts inside 5 ft) against "to break 90/80" thresholds, beside the full tree. The reviewers' praise is for the reduction, not the data.
5. **Per-club scatter dispersion** (one dot per shot, colour by outcome, last N shots) is the chart critics single out (Arccos 2026). Golfimbul has 50 % ellipses; the dot cloud with the aim engine on top is the step.
6. **One sentence per round, always.** "Biggest leak: approach 100–150 yd, −1.8 vs 15 hcp; practise X." Golfimbul has the pieces (score lever, findings, drills); the home screen should lead with the sentence, then the number, then the chart.
7. **Logging speed.** Target 6–8 taps on a par 4: bucketed first-putt length (short / medium / long) as an option, auto-advance, and a sign-off screen with mismatch flags and undo. Golfmetrics lost its users when entry got slower.
8. **Phone-first charts.** Direct labels, no legends, one chart with a switch instead of many, bars vs benchmark, sparkline for trend, colour + shape never colour alone, dark mode.

## Sources (selection)
Broadie 2011 strokes gained paper and amateur paper (Columbia); Shot Scope Data Report 2026; MyGolfSpy make % by handicap; Lou Stagner newsletters (targets, driver vs 3-wood, good approach benchmarks); Data Golf methodology; Arccos 2026 app update (GOLF.com, support articles); Golf Monthly scratch vs 10 vs 20; Numberfire SG stabilization; WHOOP and Oura design write-ups; Apple Design Awards 2024 (Gentler Streak); Shot Scope sign-off flow; 18Birdies help; Tangent putt entry.
