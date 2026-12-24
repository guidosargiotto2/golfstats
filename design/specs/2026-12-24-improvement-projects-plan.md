# Improvement projects: implementation plan (2026-12-24)

Spec: design/specs/2026-12-23-improvement-projects-design.md. Approved by the founder ("do all").

Files
- `projects.js` (new): pure logic, node-testable like forecast.js. propose, candidates, baseline, verdict, start, addRound, removeRound, ready, close, say. N = 8 rounds, MIN_COST = 0.3 strokes a round, verdict threshold max(0.3, 2·sd/√n).
- `design/test_projects.js` (new): unit tests, run by build_staging.py.
- `design/harness.js`: false "real change" and false "worse" on stable golfers ≤ 10% each; a 1-sigma improvement read as real ≥ 70%.
- `index.html`: loads projects.js; Improve page card (propose / running / closed) above the suggested drills; handlers data-proj; save flow appends the round's value of the leak (OPP.analyze on that one round); PROF.project / PROF.projectsDone synced like the rest of PROF.
- `app.css`: .prjCard styles. `sw.js`: shell adds /projects.js.

Tasks, in order, each test-first: 1 logic + tests; 2 harness check; 3 card and handlers; 4 save hook; 5 e2e (start, 8 rounds, verdict); 6 publish with the founder's yes.
