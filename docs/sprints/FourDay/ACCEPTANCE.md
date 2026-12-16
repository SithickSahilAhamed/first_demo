# Sprint 06 cumulative check

InfraPulse · 16 December 2026 · Synthetic data only

**15 PASS, 0 FAIL, 1 BLOCKED and 4 NOT RUN** across the twenty cases. This combines recorded checks from the previous controlled run with the new field tests. It is not a complete single-build rerun. A partially exercised scenario is NOT RUN when required variants remain outstanding.

| Case | Result | Observation | Evidence |
|---|---|---|---|
| S06-01 | PASS | Missing, self, duplicate, late, reversed and cyclic requests failed. An invalid replacement kept the original link, revision and start. | Profile, Checks and Review |
| S06-02 | PASS | 20 opposing-edge trials stayed acyclic. One cleared predecessor plus another unresolved predecessor blocked the successor. | Profile, Repeat and Active |
| S06-03 | NOT RUN | First authorised excavation started. Invalid order and changed map denied. Missing stage and superseded order pair was not fully replayed. | Pilot, Check and Spatial |
| S06-04 | NOT RUN | New direct PUT and PATCH both returned 422. No start before receipt or after objection. The complete paving and rework matrix still needs exercise. | Joint |
| S06-05 | PASS | Cross-PIN races, segment and zone checks, A1 renewal versus A2, expiry and valid first start. | Spatial and Check |
| S06-06 | PASS | 20 independent start races including a duplicate participant in 19. Forced rollback, changed payload and replay checked. | Race and Repeat |
| S06-07 | PASS | Expiry and hold denials carried remedies. Hold cleared. Same Earth5 then started and paused with actual intervals. | Check and Race |
| S06-08 | NOT RUN | A withdrawal replay generated one site task, retained occupancy and froze the downstream item. Restart preserved the resulting records. Restart while notification delivery is interrupted remains open. | Joint, StateBefore, Restart-StateAfter |
| S06-09 | PASS | Simultaneous commands produced start first with a response task. A withdrawal committed before a cached start denied entry. Withdrawal during a pause denied stale resume. | Active, BeforeClaim and Boundary |
| S06-10 | PASS | Verbal, self and unsigned refused. Revision one declined. Claim against the same record had no positive entitlement. Signed limit stayed 120 m. | Profile, ClaimAttempt and Delta |
| S06-11 | PASS | In a separate synthetic award the new 48 m order failed revalidation until the revised permit arrived. Exactly 8 m was added. The original demonstration hold remains intact. | Cap, Amend2, Release |
| S06-12 | PASS | The earlier split requests and duplicate decision remained blocked or idempotent. A new 9 m excess could not be approved against the 8 m addition. | Review, Release |
| S06-13 | NOT RUN | Scoped phone brief and revised drawing were exercised separately. Live replacement in an already open phone brief remains unverified. | Walk, Amend2 |
| S06-14 | PASS | Interrupted shift persisted with batch, equipment, crew, weather, obstruction, unit and handover. Negative and wrong unit submissions failed. | Pilot, Browser and Race |
| S06-15 | PASS | 10:15–10:45 and 23:50–00:10 pauses recorded 30 and 20 minutes. Reversed time and duplicate pause refused. | Checks, Race and Delta |
| S06-16 | PASS | Stale resume refused after withdrawal. Assigned lead acknowledged and resolved the task after renewal. Resume preserved the first start. | Boundary |
| S06-17 | PASS | 42 m against an actual 40 m BOQ was held as a discrepancy. A direct confirmation returned 422. Both versions remain after correction to 40 m. No payment generated. | Cap |
| S06-18 | PASS | Earlier self, stale and competing review checks plus a signed request rejected with 403 after lead revocation. The revoked request used a previously confirmed isolated shift. No extra receipt or state change. | Race, Revoked |
| S06-19 | PASS | The field API restarted. The assignment, scoped notices, report revisions, original digests, booking and site time comparison matched. The vendor opened the saved bill again in Chromium. | StateBefore, Restart-StateAfter, Restart-Walk |
| S06-20 | BLOCKED | Six browser widths and keyboard controls checked. Physical phone, full accessibility assessment and 50-user infrastructure unavailable. No p95 claim. | end-Queue, Restart-Walk |

Earlier observations are included under qa-evidence/s06/day1/observations.txt. The field run is under qa-evidence/field/observations.txt. BR-10 and T10 have SQL, browser and handover controls with the remaining variants above. BR-24a and T24 include a positive amended-order test. The original 12 m proposal worth ₹24,000 was refused. The separate 8 m amendment was validated against a replacement order. BR-11 and T11 cover interrupted shifts and correction. U03 is scoped to the earlier race and permit checks. U04 is browser-only. U10 includes the independent cost appeal and time decision.
