# Lean Six Sigma Analysis: Golfimbul (concepts, calculations, website, mission)

Date 2026-12-23. Method: code and copy reading plus simulation of the app's own functions on random data
(three parallel audits: calculations, golfer process, mission and website). No usage data exists yet,
so cycle times are estimates and defect rates are simulated. Line numbers refer to index.html unless named.

## Current State
- Process: a golfer logs a round shot by shot, gets a report, and over 8+ rounds a control chart says
  whether their game changed. Mission (about.html): "We make golfers better by analyzing their game
  as a process." Vision: "To become the standard for how golfers improve."
- Key metric the product promises: a true verdict ("you changed" / "just a day") with few false alarms.
- Baseline: repository one month old, 77 commits, no README, no usage metrics, no calibration log.
  App's own claim: 5–14 min to log a round (LOGLVL.mins, 3219); about 90–110 taps for an 85.

## Waste Identification (TIMWOOD + unused talent)
| Waste | Found? | Description | Impact |
|---|---|---|---|
| Transportation | Y | Rounds live in localStorage and on the server; imported and logged copies of the same round are matched only on date + exact score (2226, 2669), so an 84 imported and logged as 85 counts twice in every chart | H |
| Inventory | Y | Dead code shipped to every phone: old logger `#addsec` (1089), 11 functions with no caller (boardHTML, gameHTML, bigChart, sigHTML, renderPriority, limitChip, openSec, mergeHIH, pClub, pinCfgCourse, saveYover); an onboarding wizard never opened (openNow 8295, no caller); copy duplicated in index.html, es.html, staging.html, lean.html | M |
| Motion | Y | The golfer answers the same questions twice: fit quiz answers (gs-fit) are saved and never used, then asked again in Profile (291, 9962); tournament / handicap flags asked at setup and again on the scorecard (4215); round inputs asked before every round (3930) | M |
| Waiting | Y | Course requests and password resets are done by hand ("a few days", 8441; "usually the same day", 10018); a Free golfer opening Statistics sees only "Change my plan" with no next action (7736) | M |
| Over-production | Y | Scorecard photo promised on the landing (lean.html:931) but the reader only works for Golfimbul's own card and shows "Upcoming feature" without an API key (6362); "Most picked" badge on Plus hard-coded (7743); founding offer states a year on the landing and six months in the app (365 in api/_lib.js:106 vs 7219, 7738) | H |
| Over-processing | Y | Setup strip cannot be closed until 7 steps are done, including a 15-character "why" (8903–8946); Save refuses a round without a lesson text (4821) although the edit path writes "·" for you (6344); gross score pre-filled with a guess and compared as if real (3626, 4878) | H |
| Defects | Y | See the calculation defects below: per-shot level credits over-count, floor mislabelled, three-key putts stored as exact feet, "not luck" wording, stage splits on stable data, benchmark guesses shown as facts | H |
| Unused talent | Y | Golfers' own words (why they play, what they learned) are collected and never fed back into any decision; coach notes have no home | L |

## Calculation defects (Six Sigma: measurement validity), worst first
1. **Per-shot strokes gained credits a golfer for hitting more shots** (sg-levels.js:33, used at 1861, 4298, 5570, 5601). Credits are scaled to a fixed 77-shot round, so a 25-handicap earns about 39 strokes of credit against 29 published; a 15 about 23 against 19. Live hole SG and the "biggest leak" flatter weak golfers and disagree with sgView (1886). Founder's decision (2026-12-23): option 1 now, option 2 later. Option 1: size the per-shot allowance on the shot count a golfer of that level actually hits, scale each round's summed allowances to BENCH_GAP, and label per-shot "vs your level" numbers as an estimate. Option 2: real expected-strokes tables by lie and distance per level, from published amateur numbers and our own logged shots once there are a few thousand per level; then the allowance goes away and strokes gained vs level is computed the standard way.
2. **"Your floor: the score you can count on" is false** (forecast.js:36, 50; shown at 6445). It is the 12th best of 20, so about 40% of rounds are worse; under 12 rounds it is the worst score. Fix: one percentile (80th) worded "you beat this 8 times in 10".
3. **Three-key putt lengths stored as exact feet with no flag** (11360). "Short" is stored as 4 ft, so tap-ins always fail the par line's "within 3 ft" step (2143) and are priced as 4-footers. Fix: store a bucket flag, price buckets at their expected value, count "short" as inside 3 ft.
4. **The round report's good-side claim rests on symmetric limits** (4022, 4016). The chart's limits are the same distance up and down, so under the chart a 2-sigma good day is as rare as a 2-sigma bad day, and "the good limit is far harder to reach" has no number behind it. The founder's point stands for golf itself: scores and mistake counts are skewed (a bad day has no floor, a good day has a ceiling), so a good 2-sigma day really is rarer. Fix: one-sided sigmas (upper from rounds above the centre, lower from rounds below) for score, penalties, 3-putts and doubles; then the report states the real one-sided odds ("for you a 1-in-80 day"). With 10 metrics one unusual result is expected, so the wording is "unusually good; twice in a row and it is real".
5. **Stable games get split into new stages** (1307–1360). One point outside re-founds the baseline. Simulated false splits on unchanged data: 9% at 20 rounds and 34% at 40 (normal); 24% and 61% for counts averaging 1 a round. Fix: let runs move the baseline, flag single points only; for low counts require a run of 8.
6. **Benchmark guesses shown as facts** (BSTAT 10851–10853; tooltip 10866 "average of golfers at your level"). Penalties, short misses and 3+ from 40 are rounded anchors with no source. Fix: a source per row, "approx." where there is none.
7. **"Blown easy saves" judged against a different definition**: benchmark at 40 yd (10853), metric at the user's 10–50 yd setting (3107) or "double chip" mode (3141); design doc says 70. Founder's decision: keep the distance configurable for now; the right cut-off is a question for Scott Fawcett (see below). Until then, label the six-numbers comparison with the distance it uses.
8. **Forecast overclaims**: holes drawn independently, so no good/bad days; the 10–90 band covered 72–75% in simulation with a 3–4 stroke day effect; uses par only, not rating or slope; no provisional label at 5 rounds. Fix: day effect from the variance of past totals; "on this course's pars"; provisional under 12.
9. **Par line verdicts on a handful of holes** (2165–2170): the 20-hole gate counts all holes, not those reaching the step; "+X strokes" uses a hard-coded 1.3 fallback (2169). Fix: require reach ≥ 20 per step; hide "worth" on the fallback.
10. **Two gap models for one handicap** (1857–1858): goal 15 → 1.06×(H+5) = 21.2 strokes; level 15 → 19.0. Fix: interpolate BENCH_GAP for custom handicaps.

Questions for Scott Fawcett (decisions we should not take alone):
- Easy-save cut-off: the benchmark says 3+ shots from inside 40 yd; Shot Scope uses 70; the app lets the golfer set 10–50. Which distance defines "an easy save" for amateurs, and should it move with level?
- Per-shot strokes gained against a level without an amateur expected-strokes table: is distributing the published per-round gap over shots by distance and lie (sg-levels.js) an acceptable approximation until our own shot data can calibrate level tables, and where are his amateur tables available?
- One-sided control limits for skewed golf metrics (score, penalties, three-putts): does he see a better way to state "how rare was this good day" to an amateur?

Found sound: I-MR constants 2.66, 3.267, d2 1.128; run-of-8 and 3-of-4 rules; CUSUM k=0.5, h=4; Tour SG formula; RTY as a product of conditional yields; WHS table, exceptional-score and cap rules; Tiger 5 exclusion of card-only rounds; the 8-round limits gate and the 8/12 tile gate.

## Process defects (Lean), worst first
1. Changing course or tee in setup rebuilds the round and silently resets date, holes, mode, inputs and typed score (switchTo 4859).
2. Finishing a hole logs the predicted next shot if untouched, with no "predicted" mark (3898–3902).
3. Gross score pre-filled with a guess can pass as the real card (3626, 4878).
4. Setup strip and lesson text block saving (8903–8946, 4821).
5. Duplicate import + log (2226, 2669).
6. Save failure reports "Saved" and drops the draft (2646, 4842, 4853).
7. Dead code and a wizard never opened (above).

## Website and mission defects, worst first
1. **Privacy page is false**: it says a public link shows "never your shots, notes, lessons" (privacy.html:36, privacidad.html:36); shareLink sends the shots (hl), the lesson, the inputs and the history (~7667–7679; api/social.js ~301–325). Verified in code. Notes do stay private.
2. **Founding offer contradicts itself**: landing and server say a year (lean.html:836, 978; _lib.js:106), the app says six months (7219, 7738, 7746, 7769). Verified.
3. **Scorecard photo oversold** (lean.html:931) and the outside AI provider is missing from "Services we rely on" (privacy.html:37).
4. **"Proves when a change is real"** (lean.html:834) contradicts Settings: a signal "is not proof", 1 in 8 unchanged golfers sees a false signal within 8 rounds (4935), and the value "We prove what we claim".
5. **60-day cap on free Pro missing from pricing copy** (lean.html:978 vs _lib.js:97): a golfer playing three times a month loses Pro before round 8, where the proof arrives.
6. **"Prove it" is paid but unlabelled where promised** (Method section, "From eight rounds"; lock at 7725, 5477).
7. **Two sign-up stories**: "Start free, a minute" (854) vs "Opening to a few golfers at a time" on the shared report, the referral channel (6054, 9164).
8. **Jargon before meaning**: strokes gained, Tiger 5, median leave, process compliance undefined at first use (lean.html:873, 912, 969); "1 sigma / ±2σ" in reports (2457, 4022, 4033).
9. **"Most picked" on Plus with no data** (7743). Kicker text #b89a52 on cream at about 2.4:1 contrast (lean.html:183, 534).
10. **Lite sells "Link to your coach"** (7712) that the server gives free (social.js:123); "Strokes gained" vs "Golpes ganados" inconsistent in Spanish.

Mission fit: logging, strokes gained, Tiger 5, control charts, priorities, lessons and coach tools serve the mission. Friends and the share image serve reach, not the mission. The mission names the method, not the golfer's result; the hero question "Did you get better, or just have a good day?" states the value better. Plus and Pro sell founder time, not analysis.

## Root Cause Analysis (5 Whys on the top waste: numbers presented with more certainty than they have)
1. Why does the report say "not luck" and the floor "the score you can count on"? Because copy was written for emotional impact before the statistic's error rate was computed.
2. Why was the error rate not computed? Because no feature ships with a calibration check (forecast hit rate, false-signal rate on stable data).
3. Why no calibration check? Because the test suites check that code matches intent, not that intent matches reality (no simulated-golfer tests of false-alarm rates).
4. Why? Because there is no definition of "done" for a statistic beyond "tests pass and it looks right".
5. Why? Because the product has no written standard for what a number may claim at each sample size. **Root cause: no measurement-system standard.** Everything else (benchmarks without sources, two gap models, fixed 77-shot round) follows from it.

## Improvement Plan (DMAIC)
| Phase | Action | Owner | Timeline |
|---|---|---|---|
| Define | Write the measurement standard: for every number shown, its source, its sample gate, the words allowed at each confidence ("unusual" / "likely real" / "real"), and the false-alarm rate it accepts. One page. | Founder + Claude | 1 day |
| Measure | design/harness.js (done 2026-12-23): stable simulated golfers through the shipped code. Baseline: false stage split on unchanged strokes gained 11% at 20 rounds, 38% at 40; on counts near 1 a round 23% and 60%; a round with at least one metric 2 sigma better on a stable golfer 20%; per-shot allowance over the published gap +0.8 (80s) to +10.6 strokes (100s); forecast 10-90 band 76.5%; "your floor" beaten only 60% of the time. | Claude | done |
| Analyze | Rank calculation defects by strokes of error × golfers affected: 1 (per-shot credits), 5 (stage splits), 2 (floor), 3 (putt buckets), 8 (forecast), 10 (gap models). | Claude | 0.5 day |
| Improve | Done 2026-12-23 on the branch (not yet published): defects 1–6, 8, 10 fixed with the harness as the gate (7 stays configurable, a question for Fawcett; 9 rebuilt as the par line "still in position for par"); copy aligned (privacy, year, "proves", 60 days, plan labels, join link); dead code and the unopened wizard removed; setup fields carried across a course or tee change; predicted shots marked and counted; lesson optional at save; setup strip closable, two required answers; estimated score labelled and never compared as a card; save failure keeps the draft; import+log duplicates on date and course count once; fit-quiz answers reach the profile; Free Statistics lock points to Improve; CUSUM gate text matches its gate. | Claude, founder's yes per publish | done |
| Control | Harness runs in build_staging.py (six checks, fails the build on regression); a data-quality note per round (bucketed putts, predicted shots accepted untouched); benchmark rows name their source. Still open: forecast logs each round's hit/miss and shows the hit rate; copy in one source file. Improvement projects built 2026-12-24 (design/specs/2026-12-23-improvement-projects-design.md): one leak, eight rounds, one verdict; harness: false "real change" 6%, false "worse" 7%, a 1-sigma gain read as real 78%. | Claude | ongoing |

## Opportunities (value the product earns but does not state or use)
1. "Compared with your own normal, not only other golfers" and "If nothing changed, we say so" on the landing.
2. "No sensors, no watch, no GPS" is only on the comparison page.
3. Forecast calibration shown to the golfer ("the last 9 of 10 rounds landed in the band") proves the forecast and the method.
4. "±" beside every strokes-gained leak; a data-quality score per round.
5. Rare-event charts (holes between penalties) for counts near 1 a round, where I-MR limits clamp at 0.
6. Default course and tee to the last round; drop gross score when hole scores are entered; ask tournament and handicap flags once.
7. 14-day full refund (refund.html) stated on the landing, not only the weaker monthly guarantee.
8. Feed "what I learned" and "why you play" back into the report and the drill choice: they are collected and unused.

## Decisions taken with the founder (2026-12-23)
1. Per-shot strokes gained vs level: fix the scaling now and label it an estimate; real level tables later.
2. Good-side wording: one-sided sigmas for skewed metrics (score, penalties, three-putts, doubles); the report states the real one-sided odds.
3. Easy-save distance stays configurable; question for Scott Fawcett.
4. Par line: redefine the steps as "still in position for par after each shot" (in play; on the green or inside 30 yd at shot par-2; holed or inside 3 ft at shot par-1; holed at shot par). Output becomes "par or better". Every step keeps a sample; the 20-hole gate per step stays.
5. Improvement projects (DMAIC inside the app, never named to the golfer): one project at a time; Define = biggest leak + next-level target + 8 rounds; baseline frozen at start; drills as Improve; the stage logic as Control with three verdicts (real change, no change yet, worse). Own design doc after the fixes below.

Order of work: measurement standard; chart and report fixes (1, 2, 3, 4, 5, 10) with the harness as gate; website contradictions; par-line steps; improvement projects.

## Expected Impact
- False "your game changed" verdicts on a stable game at 40 rounds: 34% → under 10% (stage splits on runs only).
- Per-shot SG total vs published gap for a 25 handicap: 39 vs 29 → within 1 stroke.
- Forecast 10–90 band coverage: about 73% → 80% ± 3 (day effect added, hit rate shown).
- Golfer inputs to save a round: 4 blocking fields → 0 (score, lesson, setup strip, round inputs optional).
- Copy contradictions on the public site: 6 → 0 (privacy, year, photo, proves, 60 days, plan labels).
