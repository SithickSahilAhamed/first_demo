# Sprint 02 verification

## 14 December 2026, opening review

Guarded SQL Server 2022 sandbox only. S01 reports recovered and verified. Results below distinguish the original observations from the retests.

## BR-02 implementation

PASS Angular production build with Leaflet warning. PASS Release API zero warnings after renaming the policy class conflicting with Milestones.cs. Generated 20261214160528_LegalParties via EF. Rehearsal and live results follow.

## BR-02 QA

PASS host --dry-run and --rehearse-new exited 0. LegalParties applied, reverted to 20261214140510_ScopedDelegations and reapplied before S02 writes. PASS node tests/parties.mjs exit 0. Two simultaneous normalised requests yielded exactly 200 and 409. Rejected a leading-zero PIN and past validity, missing member, expired invitation after five seconds, wrong user and party, token replay, blank proof, stale version, premature requalification and direct allocation without verified proof or during suspension. One open case after two suspensions. Documented resolution returned to awaiting proof.

## BR-28a QA

PASS --dry-run and --rehearse-new exit 0 applied assurance, rolled back to LegalParties and reapplied before business writes. PASS --s02-check confirmed in-transaction visibility of a synthetic hold plus success event, both absent after rollback and hash mismatch for altered in-memory content. PASS tests/assurance.mjs and tests/parties.mjs sequential run exit 0. Script tested concurrent sequences and the resulting global chain.

## EN-02 design and first run

PASS fresh S01 copy A at 390 CSS px against QA, 35/35 including the wildcard. Historical 33/34 overflow and exact 65/181 px excess NOT REPRODUCED. The S01 header already wrapped. Controlled measurement on the new layout found a 364 px header scroll width increasing to 442 px without wrapping. For a deliberately long project option the select ended at 361 px with constraints vs 1512 px with constraints disabled. This demonstrates sensitivity to intrinsic width. It cannot attribute exact historical numbers to an archived build.

First updated run passed 185 document-width and route checks plus six scenarios. Visual review found a FAIL inside the capture dialog despite zero document excess. A broad flex-wrap rule split the vertical panel into columns. Excluded column flex containers, made short layouts scroll vertically and added explicit internal width assertions. The retest below supersedes this first check.

## Compatibility and operating boundaries

Environment is Windows, local SQLEXPRESS, SQL Server 16.0.1220.3, catalog InfraPulse_S01_Sandbox with the S01-v1 ownership marker. A guarded read via sqlcmd found seven applied migrations, 74 application tables and 200 foreign keys with zero disabled or untrusted. At the first audit snapshot, 97 global events, 97 distinct sequence numbers, maximum sequence 97 and head 97. Later tests append events.

| Table | Foreign keys | Indexes including PK | Enabled triggers |
| --- | ---: | ---: | ---: |
| access_parties | 2 | 4 | 0 |
| access_grants | 6 | 8 | 0 |
| party_qualifications | 5 | 7 | 0 |
| party_memberships | 2 | 4 | 0 |
| party_decisions | 2 | 3 | 1 |
| continuity_cases | 3 | 4 | 0 |
| audit_events | 1 | 13 | 1 |
| record_holds | 4 | 5 | 0 |

The QA dry run and built-in --rehearse-new checks validated this exact target before schema changes. Neither the legacy transfer script nor restart-check.py was run. They remain outside this sprint.

## Final integrated regression

14 December 2026. Console log in `C:\Users\sabee\AppData\Local\InfraPulse Recovery 02\final02.log`. This record contains results from a single combined run. Earlier package checks above are separate runs.

| Command or script | Outcome | Observed checks |
| --- | --- | --- |
| `powershell -NoProfile -File scripts/Verify.ps1 -Full -SprintTwo` | PASS 0 | Orchestrator completed including shutdown and restart |
| `npm.cmd run build`, `npm.cmd test`, `npm.cmd run startup` | PASS 0 | Angular production output, Leaflet CommonJS warning. 128 executions across 12 files, including legacy overlapping tests. Offline visible login and retry. Two old tests expecting invented confidence were replaced by pixel-hash and no-score tests |
| `..\.venv\Scripts\python.exe -m pytest -q` in ai-service using repository venv | PASS 0 | 22 tests, Starlette TestClient deprecation warning. No change to AI models |
| `dotnet build backend -c Release -o backend/bin/S01/net10.0` | PASS 0 | Zero warnings and errors. S01 is the verifier’s Release output label |
| `dotnet ef migrations has-pending-model-changes --project backend --configuration S01 --no-build` | PASS 0 | No pending changes |
| Release host `--policy-check` and `--s02-check` | PASS 0 | Half-open grant intervals, QA fixture, synthetic rollback, tamper detection, eligible read-only and inspection accounts. Expired qualification denied and two reconciliation sweeps produced one case in a rolled-back transaction. Tests compiled into guarded CLI, no separate xUnit count |
| Specialist policy in tests/PolicyChecks.cs | PASS | Exact cumulative decimal boundary allowed. One cent above, sub-cent precision, missing order, wrong parent, cycle, wrong buyer, wrong category, wrong extent and one extra day refused |
| `node tests/parties.mjs` | PASS 0 | All earlier scenarios repeated plus specialist party B, prime A proposal, verifier self-review blocked, separate contract manager reviewed. PENDING and no order authority |
| `node tests/assurance.mjs` | PASS 0 | Same key, reordered equivalent JSON, conflicting content, hold enforcement, restricted release, scoped reader, concurrent sequence and integrity checks |
| `node tests/registration.mjs` and `node tests/routes.mjs` | PASS 0 | Public registration and edit did not elevate. 279 protected HTTP method and route pairs returned 401 without data. Six public pairs. Anonymous coverage does not establish record-level isolation for every handler |
| tests/access.mjs and tests/expiry.mjs | PASS 0 | Disabled user, refresh rotation, logout and replay, five roles, both vendors, scoped analytics, details, media, reports, actual 121-second proof wait |
| tests/startup.mjs and tests/browser.mjs | PASS 0 | Five Chromium contexts, production sign-in, retry, reload, sign-out, project isolation and four mobile sizes |
| `node tests/transitions.mjs` | PASS 0 | Denied self-review, stale and changed requests, file and export revocation, role removal, no alternate hold, sign/revoke race, one winner for overlapping grants |
| tests/startup.mjs with --handoff and --role-change | PASS 0 | Three separate sessions with an open decision and exactly one reassigned task. Old credentials lost access. Profile and private controls disappeared on role removal |
| Restart, tests/expiry.mjs --access, host --policy-check --verify | PASS 0 | Expired access token rotated. SQL retained prior signatures and digest, task outcomes, repeated sweep and race invariant. Application restart only. Database service restart and full disaster recovery NOT RUN |
| `git diff --check` | PASS 0 | No whitespace errors. Git reported Windows line-ending conversion notices |


## Final mobile and SQL checks

After correcting the dialog layout, the first separate mobile runner failed before measuring routes. It assumed the readiness endpoint nested its QA flag under data. The endpoint returns the flag and readiness code at the top level. Correcting the test restored the guard. PASS on retest, exit 0, 185 route measurements plus 8 scenarios. Manual screenshot inspection confirmed the portrait capture controls and notes were inside the dialog.

A final change connected the vendor picker to the qualification service. PASS `npm.cmd run build -- --output-path dist/s02`, `npm.cmd test` (128/128 across 12 files) and `powershell -NoProfile -File scripts/VerifyMobile.ps1 -Bundle dist/s02/browser`, exit 0 each. A subsequent standard `npm.cmd run build` exited 0 and the JavaScript and CSS outputs matched the mobile build byte for byte. The full API and handoff tests preceded this last picker change. The mobile retest used the same Release API and included the updated picker.

| Width in CSS pixels | Component routes checked | Passed | Document overflow failures |
| ---: | ---: | ---: | ---: |
| 320 | 37 | 37 | 0 |
| 360 | 37 | 37 | 0 |
| 390 | 37 | 37 | 0 |
| 768 | 37 | 37 | 0 |
| 1366 | 37 | 37 | 0 |

Nine further scenarios passed. The picker excluded both unverified and specialist vendors in the fixture. An officer registered an organisation with step-up and verified it after reload. The officer preserved and released evidence through the second workspace. Long project text and keyboard navigation were exercised. Denied and unsupported location states passed in portrait with accessibility tree checks, language switch, dialog-width checks, rotation, retained draft and focus restoration. Final automated result 194/194. These are browser checks, not a measure of requirement completion.

MOBILE_MATRIX.csv contains 35 baseline records, 194 final records and three blocked human checks. Screenshot references resolve beneath `C:\Users\sabee\AppData\Local\InfraPulse Recovery 02`. All 229 referenced synthetic screenshots were found and nonempty. Screenshots and raw console logs stay local and outside the ZIP. The cause column identifies the furthest measured element or reports a fit. An element extending inside a scrolling region does not automatically indicate a page defect. This sample cannot certify every control, interaction or language.

Final guarded SQL snapshot at 21:59 local time showed 143 events and 143 distinct sequence numbers with head 143. All 16 hold events had operation, grant, party, correlation and both revisions. No active hold, duplicate open case, committed rollback event, untrusted foreign key or disabled check constraint was present. The immutable original signature remained. The test listeners on 8181 and 8182 were stopped. SQL Server was left running.
