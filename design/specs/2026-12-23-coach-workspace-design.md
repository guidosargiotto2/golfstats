# Coach workspace: design

## Why
The golfer reads "what is wrong with my game". The coach needs "what do I do with this student now". Same rounds, a different question.
Change takes time and brings more variation at first, so the page must also say when to leave a student alone.

## Goals
1. A student page that opens with the coach's decision, not sixteen equal boxes.
2. Full drill-down: the golfer's own Statistics screen, on the student's rounds, view only.
3. All students in one chart.
4. A weekly view: every student by the decision they need, and who can be taught together.

Not now: saved notes, the sendable history link (next project), messages to students. Must never happen: calling one bad round a failure, or a golfer seeing the coach's reading.

## Approaches
- **Drill-down. Chosen: reuse the Statistics screen.** A separate coach version gives freedom of layout but would drift from the golfer's.
- **Comparison. Chosen: one row per student** (rounds, average, normal range). One line per student tangles past four or five and hides consistency.
- **Recommendations. Chosen: a decision layer computed from rounds and homework already stored.** Repeating the golfer's advice adds nothing; free AI text could not be checked.

## The decision, per student
For each part of the game (tee, approach, around the green, putting), first match wins:

| Decision | When |
|---|---|
| Get data | fewer than 8 rounds logged shot by shot |
| Hold | this coach gave homework for that part and fewer than 10 rounds were played since. Shows "round 4 of 10; wider scores are expected" |
| Step in | eight rounds in a row on the worse side of the average |
| Reinforce | eight in a row on the better side: move on to the next part |
| Step in | the costliest part, stable: the same practice will give the same result |

The student shows one decision. Between parts: Step in for a real step back, then Hold, then Reinforce, then Step in for a stable costliest part. One unusual round never decides anything.
10 rounds is the default settling time; the coach can change it for each homework.

## What supports the decision
- **What costs most:** the kind of shot with the largest loss a round (shots a round x loss per shot). At least 8 shots.
- **Swing or decision?** Loss per shot with the process followed against skipped, for that part of the game. At least 10 of each; otherwise it says it is not known. A verdict is named only when the gap is larger than chance explains; otherwise it says the numbers do not say (added after review). Worded as a clue, not proof.
- **Homework that fits:** the drill library's first match for that situation, given in one tap.
- **Ask in the lesson:** one fixed question for each kind of shot, English and Spanish.

## Screens
- **Coach menu:** the week by decision, then "Teach them together" (two or more students with the same costliest kind of shot), then the current list, then Compare.
- **Student page:** name and facts that exist (empty ones are left out); decision block; one row per part of the game, opening Statistics there; goal; homework; rounds. The founder's brief stays, for the founder only, lower down.
- **Compare:** score, strokes gained, the four parts, Tiger 5, three-putts. Best first. A row opens the student.
- **Statistics while viewing a student:** a fixed bar with the name and "Back to Diego". The student's handicap sets the benchmark, never the coach's. Nothing can be saved. Leaving the screen always returns to the coach's own numbers.

## Limits
English and Spanish, 320 px and up, keyboard reachable, no meaning by colour alone. Shots are read only for the coach's accepted students. The weekly view is computed on the server so shots are not downloaded for everyone.
A coach's own student page and two students with the same name must not mix rounds.

## Left to the builder
Exact spacing, chart scales, wording of the questions, and test data.

## Changed after launch

- The week view and the list of everyone are one list: each student appears once, with the decision in the row, most urgent first. Columns nobody fills are not shown.
- "Teach them together" was removed at the owner's request. Homework is given from each student's page.
