# Sprint 06 acceptance record

InfraPulse · Team DevSpark · 16 December 2026 · Local QA only

PASS 11, FAIL 0, BLOCKED 2, NOT RUN 7. A partial scenario with outstanding variants is reported as NOT RUN. BLOCKED indicates a missing external prerequisite. A passing component within such a row is named independently.

| Test | Outcome | Observed scope and gap | Evidence section |
|---|---|---|---|
| S06-01 | PASS | Missing, self, duplicate, late, reversed and cyclic requests failed. An invalid replacement kept the original link, revision and start. | Profile, Checks and Review |
| S06-02 | PASS | 20 opposing-edge trials stayed acyclic. One cleared predecessor plus another unresolved predecessor blocked the successor. | Profile, Repeat and Active |
| S06-03 | NOT RUN | First authorised excavation started. Invalid order and changed map denied. Missing stage and superseded order pair was not fully replayed. | Pilot, Check and Spatial |
| S06-04 | NOT RUN | Cable and restoration blocked via UI, start and PATCH. Positive receipt used a separate first-activity follow-on. Exact rework and PUT matrix incomplete. | Tour2 and Proof |
| S06-05 | PASS | Cross-PIN races, segment and zone checks, A1 renewal versus A2, expiry and valid first start. | Spatial and Check |
| S06-06 | PASS | 20 independent start races including a duplicate participant in 19. Forced rollback, changed payload and replay checked. | Race and Repeat |
| S06-07 | PASS | Expiry and hold denials carried remedies. Hold cleared. Same Earth5 then started and paused with actual intervals. | Check and Race |
| S06-08 | NOT RUN | Transitive freeze and idempotent active response proved separately. Combined release revocation with notification restart outstanding. | Profile and Active |
| S06-09 | PASS | Simultaneous commands produced start first with a response task. A withdrawal committed before a cached start denied entry. Withdrawal during a pause denied stale resume. | Active, BeforeClaim and Boundary |
| S06-10 | PASS | Verbal, self and unsigned refused. Revision one declined. Claim against the same record had no positive entitlement. Signed limit stayed 120 m. | Profile, ClaimAttempt and Delta |
| S06-11 | BLOCKED | 8 m signed and held. No separately approved increased replacement order exists in the fixture. | Profile |
| S06-12 | PASS | Duplicate decision returned the same receipt, revision 1 refused. Concurrent 5 m and 6 m proposals against the 8 m hold both returned 409. No changed limit, confirmation or payment. Only the held case was available. | Profile and Review |
| S06-13 | NOT RUN | Phone brief and separate contractor access exercised. Replacement drawing during open brief remains. | Mobile and Chain |
| S06-14 | PASS | Interrupted shift persisted with batch, equipment, crew, weather, obstruction, unit and handover. Negative and wrong unit submissions failed. | Pilot, Browser and Race |
| S06-15 | PASS | 10:15–10:45 and 23:50–00:10 pauses recorded 30 and 20 minutes. Reversed time and duplicate pause refused. | Checks, Race and Delta |
| S06-16 | PASS | Stale resume refused after withdrawal. Assigned lead acknowledged and resolved the task after renewal. Resume preserved the first start. | Boundary |
| S06-17 | NOT RUN | 42 returned to 40 with revision history. The signed limit here was 120 m. Exact excess against a 40 m limit remains. | Race |
| S06-18 | NOT RUN | Self and stale review refused. One competing review succeeded. No active reviewer revocation race. | Race |
| S06-19 | NOT RUN | API restarts matched the selected SQL state and scoped totals. A second comparison included the later decision journal. Full browser alert and time-zone comparison on restart remains open. | Reopen2, Backdrop and Final |
| S06-20 | BLOCKED | Emulated widths and action reachability passed. No authorised 50-user load rig, physical phone or comprehensive keyboard audit. | Mobile and Browser |

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.

## Evidence reading guide

The controlled demo passed. S06-12 covers parallel requests against a signed hold. Eligibility after a funded amendment remains blocked under S06-11. No forbidden start or duplicate durable effect was observed in the exercised paths. A 409 or 422 on a negative test is expected. Endpoint coverage cannot establish every record-level policy. The remaining 7 incomplete scenarios are classified as NOT RUN even where individual assertions passed.

See REGRESSION_REPORT.md for commands and build details, SPRINT_01_TO_16.md for the three persistence samples, DISPATCH_RESULTS.csv for SQL trials and MOBILE_MATRIX.csv for browser widths. No authorised load run or p95 is available. The supplementary camera test used a test PNG. No physical phone was present. No full handover, calibrated automated quality result, production finance or recovery sign-off is implied.
