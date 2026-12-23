# The best statistics app for amateurs: design (Dec 23, 2026)

Intent: the founder asked for the best shot predictor, statistics analysis, charts, UX and UI for
amateurs, in the whole app. Research: `2026-12-23-best-amateur-stats-app-research.md`. These are
the calls made to build it; the founder said "do all", so they are stated here and built in order.

## Goals
Every number tied to a real per-handicap benchmark and to the golfer's own sample size; a caddie
that says club and aim from hand-logged shots; a score forecast before the round and a luck check
after; one sentence first on every screen; faster logging; phone-first charts.

## Non-goals (for now)
Hole maps and GPS (nothing is logged by position). Dark mode: 586 fixed colours in app.css plus
inline colours in index.html; it is a separate project and is noted as such. Sensors.

## Calls
1. **Level tables.** Seven levels stay (Tour, scratch, 5, 10, 15, 20, 25). The strokes between a
   level and the Tour per round stay as published (`BENCH_GAP`, which already reproduces Broadie's
   totals). What changes is the shape by distance: the gap per shot grows with distance (Stagner:
   a scratch is 1.9× likelier than a 20 to hit from 100 yd, 4.9× from 200). Tee: gap grows with
   hole length (Broadie: a 90-golfer's tee baseline rises 0.66 per 100 yd against the Tour's
   0.41). Approach: weight 0.6 at 50 yd to 1.4 at 200 yd, 1.0 at the typical 125 yd. Around the
   green: flat. Putting: a table per level built from published make percentages (0–3 ft, 3–6,
   6–9, 18–24) and putts per round, so a 3-footer and a 20-footer are priced per level, not by
   one shift. Lives in `sg-levels.js` (`window.SGL`), with `design/test_levels.js`. Round totals
   per category match `BENCH_GAP` within 0.1 (test).
2. **Sample gate.** Every tile and verdict says "over N rounds". Under 8 rounds no verdict (tiles
   show the number, no flag, no "needs attention"); off the tee and around the green need 12.
3. **Caddie** (`caddie.js`, `window.CADDIE`). Per club from logged shots: shots, median carry,
   lateral bias and SD (signed `dispYd`), miss shares. Tee decision per hole length: expected
   strokes of each club = P(fairway)·E(fw, left) + P(rough)·E(rough, left) + P(penalty)·(E(tee
   re-hit)+1), with a corridor of 32 yd fairway and the golfer's own penalty share off the tee with
   that club; aim = minus the bias. Needs 12 shots per club. Shown in Clubs ("Caddie") and as one
   line on the hole while logging.
4. **Forecast** (`forecast.js`, `window.FORECAST`). Monte Carlo (2000 rounds) per hole from the
   golfer's own score distribution by par (last 20 full rounds), on the course's par list.
   Outputs expected score, 10–90 % range, P(break 80/90/100), floor (average of the worst 12
   of the last 20, Stagner's anti-handicap). Shown on Rounds before logging and in the report
   ("expected 84, you shot 80: happens 1 round in 6").
5. **Six numbers** (Overview): troublesome tee shots, driving distance, greens, holes with two or
   more shots inside 70 yd, three-putts, missed putts inside 5 ft, each against "to break 100 /
   90 / 80", thresholds taken from the level rows (`BSTAT`) and level tables. Beside the full tree.
6. **Dot cloud per club** in Clubs: one dot per shot, colour by outcome, last 20 / 50 / all.
7. **Sentence first.** Overview opens with one sentence: biggest leak against the benchmark, its
   cost, the drill. Number second, chart third. Pieces exist (`boardCalc`, `suggest`).
8. **Logging.** Option: first-putt length in three keys (short ≤5 ft, medium 6–20, long 21+) on
   the pad; finishing a round flags holes whose shots do not match the card score, with undo.
9. **Charts.** Direct labels, no legends on phones, one chart with a selector where there were
   several, colour never alone (shape or label with it).

## Order
1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. Each step: failing test, code, all suites, commit; publish on
the founder's yes at steps 2, 4, 6 and 9.
