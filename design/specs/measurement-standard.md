# Measurement standard: what a number may claim

Every number Golfimbul shows a golfer must meet this page. design/harness.js measures the rates below on simulated golfers
whose game did not change; design/build_staging.py runs it and fails the build when a rate leaves its band.

## 1. Every number has a source
- A benchmark row says where it comes from (Broadie, Shot Scope, our own rounds) or carries "approx." in the tooltip.
- A hard-coded constant that stands in for missing data (a fallback) hides the sentence it would fill, it never fills it.

## 2. Sample gates
| Number | Shown from | Labelled provisional until |
|---|---|---|
| Averages and strokes gained per category | 3 rounds | 8 rounds |
| Control limits and stages | 8 rounds (12 for tee and short game tiles) | 12 rounds |
| Forecast | 5 full rounds | 12 rounds |
| Par line step verdict | 20 holes reaching that step | - |
| Per-shot leak lists | 8 shots in the band | 20 shots |

## 3. Words allowed by evidence
| Evidence | Allowed words | Never |
|---|---|---|
| One round better than average by 1 sigma | "better than your average" | "a signal", "real" |
| One round beyond the one-sided 2-sigma odds | "unusually good (for you a 1-in-N day)" | "not luck", "proof" |
| A run of 8 on one side, or a point beyond the limits confirmed by the next rounds | "a real change", "a new stage" | "proof" |
| A forecast | "most likely", "8 times in 10" | "you will", "guaranteed", "the score you can count on" |

## 4. Accepted false-alarm rates (stable simulated golfer)
| Rate | Band |
|---|---|
| New stage on unchanged strokes gained, 40 rounds | at most 15% |
| New stage on unchanged counts near 1 a round, 40 rounds | at most 20% |
| Forecast 10-90 band coverage of the next round | 76% to 84% |
| "Your floor" (80th percentile) beaten by the next round | at least 75% |
| Per-shot level allowance summed over a typical round vs the published gap, any level | within 1 stroke |

## 5. Skewed metrics get one-sided sigmas
Score, penalties, three-putts, doubles and blown saves have a long bad tail and a short good tail. Their good-side distance is
measured with the sigma of the rounds better than the centre, the bad side with the sigma of the rounds worse. The report states
one-sided odds only.

## 6. Every entry shortcut is flagged
A putt entered with a length key (short, medium, long) is stored with its bucket, priced at the bucket's expected value and
never judged against a 3-ft rule. The round's data-quality note says how many shots were bucketed or guessed.
