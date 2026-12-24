# Improvement projects (DMAIC inside the app) — design

Status: approved by the founder 2026-12-24 ("do all") and built the same day: projects.js, design/test_projects.js, harness check 5, the Improve card, save and delete hooks. Decision 5 of the Lean Six Sigma review (2026-12-23).

## Intent
Golfimbul already measures (strokes gained, control charts, six numbers) and already prescribes (biggest leak, drills). What it does not do is close the loop: pick one thing, work on it for a fixed number of rounds, and say at the end whether it changed. A golfer who does not close that loop practices what feels wrong, not what costs strokes, and never learns whether practice worked. The improvement project is that loop, run one at a time, with DMAIC underneath and golf on top. The golfer never sees the words DMAIC, Define, Measure, Analyze, Improve or Control.

## Goals
- One active project per golfer. Starting a new one closes the current one with a verdict.
- The project is proposed by the app, from numbers the golfer already has, never typed from scratch.
- A fixed window: 8 rounds of 18 holes logged with shots (the sample gate the rest of the app uses). The golfer sees "round 3 of 8", never a date.
- One verdict at the end, in the three words the stage logic already supports: real change, no change yet, worse.
- Nothing in the project changes a number shown elsewhere: the project reads the same metric series the charts read.

## Non-goals
- No daily tasks, reminders or streaks. Golfimbul is post-round.
- No coach approval flow. A coach sees the project on the student page (read-only) in a later step.
- No project history screen in version 1: the last closed project is shown as one line on the Improve page; older ones stay in the profile data for later.

## Anti-goals
- A project that reports "real change" on noise. The verdict uses the same one-sided sigma rules and the same 8-round gate as the report, and the harness has to show a false "real change" rate at or under 10% on stable golfers before anything ships.
- A project that blames the golfer. "Worse" is stated with the same wording the report uses for a bad round: outside the normal range, something was different.

## The golfer's view

### Where
Improve page, above the drills. One card.

### Card states
1. **No project**, enough data (8 full logged rounds, a leak with a per-round cost): proposes one.
   > Work on **approach from 100–150 yd** for your next 8 rounds. It costs you **1.4 strokes a round** against your goal. Closing half of that is **0.7 strokes**: from 88 to 87. — [Start] [Pick another]
   "Pick another" lists the other leaks with their cost (the rows boardCalc already has). The target is always half the gap to the benchmark, rounded to 0.1, never editable: an editable target invites a number nobody measured.
2. **No project**, not enough data: one line, same copy pattern as the gates elsewhere: "Projects start at 8 rounds logged with shots. You have 5."
3. **Running**: name, round N of 8, the baseline value, the target value, the running value from the project's rounds, the drill the project carries (the drill DRILLS.suggest gives for that leak), and a "Close early" link (verdict "no change yet" if fewer than 8 rounds).
4. **Closed**, last verdict, one line with a "Start the next one" button:
   - real change: "Approach 100–150: **real change**. 1.4 → 0.5 strokes a round over 8 rounds. Keep what you did there."
   - no change yet: "Approach 100–150: **no change yet** after 8 rounds. 1.4 → 1.2. Either more rounds or a different drill."
   - worse: "Approach 100–150: **worse** over these 8 rounds. 1.4 → 1.9. Something was different: ask yourself what."

Words: the measurement standard's vocabulary. "Real change" only when the one-sided test passes; "no change yet" is the default; "worse" when the one-sided test fails in the wrong direction. Spanish: "cambio real", "todavía sin cambio", "peor".

## Underneath (DMAIC, not shown)

| Phase | What the code does | Where it already exists |
|---|---|---|
| Define | Leak = the first row of `boardCalc()` (grouped by part of the game) with its worst sub-row (`worst.lbl`), cost per round `per`, benchmark `BC.ref`. Target = per / 2. Window = 8 rounds. | `boardCalc`, `OPP.analyze` |
| Measure | Baseline = the strokes-gained per round of that sub-row over the last 20 full logged rounds at start, frozen on the project record with its mean and one-sided sigma (`sideSigma`). | `OPP.analyze` rows, `sideSigma` |
| Analyze | Not a phase for the golfer. The drill chosen is `DRILLS.suggest(rounds,1)` filtered to the leak's situation key, shown as the project's drill. | `DRILLS.suggest`, `situation` |
| Improve | The golfer plays and logs. Each saved round appends its value of the project metric to the project record (the round id and the value, nothing else). | save flow (`saveLoggedRounds` caller) |
| Control | At 8 rounds (or close early): mean of the 8 project values vs baseline. real change = improvement ≥ 2 × baseline sigma / √8 and ≥ 0.3 strokes; worse = decline by the same amount; else no change yet. The same rule the stage logic uses, applied once at the end, never per round. | `sideSigma`, stage logic in `segLimits` |

## Data
On the profile, synced like the rest of `PROF` (one key, light):
```
PROF.project = {
  id, startedAt (date of the first eligible round), leak:{grp, key, lbl:[en,es]}, ref,
  base:{mean, sigma, n, from, to},  target,
  rounds:[{id, date, v}],            // appended at save, max 8
  drill: id,
  closed:{at, verdict:'real'|'none'|'worse', mean}   // absent while running
}
PROF.projectsDone = [ ...closed project records without rounds ]   // history, not shown in v1
```
Nothing new goes to the server beyond this key inside the existing prefs payload. A coach reads it from the same profile.

## Rules that resolve ambiguity
- A round saved while a project runs counts only if it is 18 holes, logged with shots, and dated after the project started. Imported rounds never count: they carry no per-shot values.
- Deleting a counted round removes it from `rounds` and the count goes back.
- Changing the goal handicap mid-project does not change the project's baseline or target (they are frozen); the card says "against the goal you had when you started".
- Switching language only changes the labels.
- A closed project's verdict never changes afterwards, even if later rounds move.
- The project card never shows a per-round value as a verdict: between rounds it shows only the running mean with "N of 8".

## Approaches considered
1. **Project as a note the golfer writes** (name a goal, tick it later). Rejected: no measurement, no verdict, nothing the app can judge.
2. **Project proposed from the leak, judged by the stage logic at the end (chosen).** Reuses every calculation that exists, adds one record and one card, and the verdict is defensible by the measurement standard.
3. **Continuous projects on every metric at once** (a dashboard of all leaks with trend arrows). Rejected: more numbers with more false alarms, and it contradicts "one thing at a time", which is the point.

## Verification before shipping
- `design/test_stats.js`: unit tests for `projectPropose(rows)`, `projectVerdict(base, values)` with fixed inputs (real / none / worse / fewer than 8).
- `design/harness.js`: a stable golfer through 8-round projects: false "real change" ≤ 10%, false "worse" ≤ 10%; a golfer who improves by 1 sigma in the leak: "real change" ≥ 70% at 8 rounds.
- e2e: start a project, log 8 rounds, see the verdict card; delete a counted round and see the count fall; coach sees it read-only (later step).

## Effort
About two days of work after approval: the two functions and their tests, the card and copy in both languages, the save-flow hook, the harness check.
