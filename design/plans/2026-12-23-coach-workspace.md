# Coach workspace implementation plan

> Executed natively with superpowers:executing-plans, test first, one whole-branch review at the end.

**Goal:** give the coach a decision per student, the golfer's Statistics on the student's rounds, a comparison of all students, and a menu in the order Rounds, Statistics, Improve, Learn, Coach.
**Architecture:** `coach-core.js` holds every rule as pure functions, loaded by the app and required by `api/social.js`. The server sends light rounds plus a tally of shots by kind. The screens live in the Friends/Coach block of `index.html`; Statistics gets a view-only mode (`window.VIEWAS`).
**Spec:** `design/specs/2026-12-23-coach-workspace-design.md`

## Global constraints
- 8 rounds for any reading; eight in a row is a real change; one unusual round never decides. Settling: 10 rounds by default, 1 to 40.
- At least 8 shots for "what costs most"; at least 10 followed and 10 skipped for "swing or decision".
- English and Spanish; 320 px and up; keyboard; no meaning by colour alone; no new fonts.
- Coach-only data for accepted students only. Nothing about a student is stored on the coach's device.

## Review focus
1. Leaving a student's Statistics by any route shows the coach's own numbers again.
2. A student name or course with HTML in it never runs.
3. The coach as their own student, and two students with one name, never mix rounds.
4. Malformed or missing shots, 9-hole rounds, legacy `hl` rounds: no crash, no false reading.
5. Homework closed by the student still counts as a change that is settling.

## Tasks
### 1. Menu
`index.html` nav, phone bar, profile cards. Test `e2e/nav.js`: top menu text is exactly Rounds, Statistics, Improve, Learn, (Coach); phone bar Rounds, Statistics, +, Improve, Learn; Ideas and Processes open from Profile; no Ideas in any menu.
### 2. Rules: `coach-core.js`, `design/test_coach.js`
`expected(lie,dist)`, `share(H)`, `holesOf(r)`, `tally(rounds,atgYd)->{n,k:{kind:[n,sg,yN,ySg,nN,nSg]}}`, `parts(rounds)->{n,level,plays,weak}|null`, `costly(tally,part,level)->{kind,perRound,loss}|null`, `process(tally,part)->{y,n,verdict}|null`, `holds(tasks,rounds)`, `range(values)->{n,m,lo,hi}`, `decide({rounds,tasks,tally,signal})->{d,why,part,focus,n,hold,cost,proc}`, `together(list)`, `KINDS`, `taskPart(task,areaOf)`.
Test: `expected` and `share` equal the app's own functions on a grid; every row of the decision table; order between parts.
### 3. Server: `coachHome` adds `tally` and `atgYd`, sends open and done homework of the last year; `student` adds whitelisted `prefs`; `taskSave` accepts `part` and `settle`.
### 4. Statistics on a student: `STUDENTSTATS.open(student,tab)`, `.close()`.
### 5. Screens: week, teach together, student page, compare, homework part and settling time.
### 6. Full checks, screenshots in both languages and widths, independent review, fixes.
