# Sprint 05 verification

15 December 2026. InfraPulse-Migrated. Isolated synthetic QA only.

## Executed checks

15 December 2026, synthetic records in the authorised S05 database only. Tests use real .NET processes, SQL Server and browser builds. A file clock only works in QA on the named database. It affects site business instants, while authentication continues to use the real clock.

| Command or step | Exit | Result |
|---|---:|---|
| dotnet build backend -c Release -o backend/bin/Site/net10.0 --no-restore | 0 | PASS, zero warnings and errors |
| npm.cmd run build | 0 | PASS, Angular production bundle |
| npm.cmd test -- --maxWorkers=2 --minWorkers=1 | 0 | PASS, 138 tests in 13 files |
| .venv/Scripts/python.exe -m pytest -q from ai-service using parent venv | 0 | PASS, 35 tests, one existing warning |
| dotnet ef migrations has-pending-model-changes --project backend --configuration Site --no-build | 0 | PASS, no model differences |
| scripts/Sprint05.ps1 -Setup | 0 | PASS, four approved orders using parser and SQL |
| node tests/routes.mjs in S05 QA | 0 | PASS, 350 protected method/path probes out of 357 total |
| SQL migration rehearsal | 0 | PASS, see DATABASE_AND_ROLLBACK.md |

## Corrections during execution

- The first fixture expected a 2 m buffer to include a roughly 3.2 m gap. The approved geometry was retained as an outside control. A detached 5 m policy case runs separately on SQL Server.
- The first same-site trial persisted exactly one booking but failed its response assertion. The API used the wrong case for the manager field. Corrected JSON naming and reran.
- One client timed out. A first repeat crossed midnight into a prior fixture interval, so both writers correctly declined. Those trials remain FAIL. The next trial used a fresh slot. Client timeout increased from 45 to 120 seconds. This does not establish a service-level latency guarantee.
- EF could not translate a nested grant query during validation. The live grants query is now composed before the filter. The pending record stayed unverified. The rerun validated the negative case before signing. A duplicate test submission returned 409 and the test resumed using that existing pending record.
- The geography edge case is described in the database report. Rechecked the A1-only renewal, A2 denial, partial coverage denial and signed original. See PERMIT_MATRIX.csv.

## Acceptance evidence from tests/s05.mjs

| Scenario | Outcome | Observed behaviour |
|---|---|---|
| S05-01 | PASS | Different authorities shared J1. Same-PIN street remained available. Count unchanged after preview. |
| S05-02 | PASS | Whole-zone mode substitution denied, empty range refused and touching schedules accepted. Actual uncleared crew blocked the successor. SQL geometry tested at 2 and 5 m, the latter in the isolated rule test. |
| S05-03 | PASS | 20 complete same-area, 20 cross-PIN and 20 disjoint trials after fixes. One winner for each conflict. Disjoint controls committed twice. Three earlier failed trials retained. |
| S05-04 | PASS | Operation replay on the other API returned the same ID. Changed reuse returned 409. Failure after audit flush returned 503. Zero success receipts, audit rows or orphan keys for the aborted write. |
| S05-05 | PASS | Both moves received 409 in 20 crossing trials. SQL checked original starts, statuses and revisions. |
| S05-06 | PASS | Planner split denied. Wrong contractor, duplicate and uncovered scope rejected. Manager split retained both parent links. Stale revisions failed. New dual-approved boundary invalidated the open form with 422. A positive cross-vendor transfer remains untested. |
| S05-07 | PASS | With periodic site processing disabled, the next crew received UNCLEARED immediately. Two separate worker launches produced one overrun task. |
| S05-08 | PASS | Occupied cancellation and missing clearance evidence refused. One physical release. Repeated release refused. PREDECESSOR remained after release. |
| S05-09 | PASS | Missing issuer, scope, signed file and reversed dates refused. Pending did not validate. Authorised download matched the input SHA-256. |
| S05-10 | PASS | Prior signed bytes still readable after renewal. A1 passed with both types. A2, FULL, wrong vendor and PAVING denied. |
| S05-11 | PASS | 08:59 denied, 09:00 allowed, 11:59 allowed and 12:00 denied in Asia/Kolkata. 22:00 and 01:00 allowed, 02:00 denied. Missing utility and expired range blocked. |
| S05-12 | PASS | Replayed withdrawal yielded one task, occupation persisted, resume and fresh start denied. Two expiry worker launches produced one task at midnight. |
| S05-13 | PASS | 20 serial outcomes. Ten starts blocked and ten valid starts followed by one task each. SQL checked permit-use joins, statuses, tasks and audit. A second stale prepared HTTP request failed each time. Direct legacy status denied. This is protocol-level stale-client evidence. |
| S05-14 | PASS | Retrospective event, response and end time persisted. Early reassessment denied. Expiry alone failed to restore access. Manager reassessment allowed a new checked resume. |
| S05-15 | PASS | A prepared command failed after revocation. Conflict responses excluded competing identifiers and amount. Protected downloads denied to both planners and vendors. Legacy validate, create, PUT, PATCH, cancellation and release exercised. PUT and cancellation used out-of-scope requests. |
| S05-16 | PASS | After stopping both processes and relaunching, independent manager, lead and vendor reads matched pre-stop hashes for bookings, history, permit versions, tasks, incidents, notices and scopes plus receipt count. Database service left running. |

The suite used recoverable checkpoints. A PASS summary during a resumed run may cover earlier completed assertions. The 103 rows in CONCURRENCY_RESULTS.csv contain each individual trial once. Trial suffixes distinguish repeats. Results list the first and second writer in command order. Committed rows count successful controlled commands, not every side effect. Each attempt used two fresh operation IDs and a barrier after preparing both proofs. There were no internal retry loops. Three earlier failed attempts required fresh trials. No SQL double bookings matched the same-order or common-feature overlap query and no repeated physical release was found.

SQL reconciliation produced one overrun, one expiry response, one resolved emergency response and 11 withdrawal responses including the standalone resolved case. The conservative successor queue included 104 future bookings in the synthetic load test. These are separate predecessor holds, not 104 duplicate overrun responses. Owner review of the notification horizon and safe re-planning is needed before field use.

## Browser, service and test limitations

PASS. tests/startup.mjs --s05 with the production bundle via the local proxy completed 35 measurements across seven routes at 320, 360, 390, 768 and 1280 CSS pixels. Each recorded zero document overflow. The browser also exercised a 640 CSS pixel layout on a 1280 physical pixel surface using device scale factor 2 on each route. This is browser emulation. A preliminary CSS root zoom assertion failed and was replaced with the media-query-aware emulation. Native device testing and a manual browser menu zoom audit remain NOT RUN.

A missing argument in the timeline initially prevented rendering. Fixed by obtaining the order from the component properties. An interrupted legacy-page navigation reached login on a previous attempt. The final test used independent sessions, waited for actual page content and validated the paths. The unlinked detail fixture received a scoped 404 for the register and displayed no inferred clearance. Initial unauthenticated refresh calls return 400 before login. The test did not count redirects as page passes.

The planner used keyboard and step-up verification for a real advisory, reservation and new conflict preview. A lead checked permit denial, reopened the A1 renewal and saw the resolved withdrawal and emergency log. The legacy matrix covers opening details and following the register link. The extra stale-browser case held the occupation form open during a separately authenticated withdrawal. A selector for a named form initially timed out. Locating its actual button allowed the request to run. PASS 422, English and Tamil denial, booking remained RESERVED, followed by separate manager cancellation. See stale-denied.png in the screenshots archive.

The production build returned exit 0 when run directly. A PowerShell stderr wrapper had previously treated the existing Leaflet CommonJS warning as fatal. Vitest and pytest both exited 0. The repository has no separate .NET test project. The QA CLI --site-check exercised the .NET interval, working-hour, common-key and SQL metric checks. The SQL and HTTP checks ran through the Node scripts. A standalone .NET test assembly and external penetration or load testing were NOT RUN.

T08 PASS and T09 PASS in the controlled fixture. U03 scoped cases PASS. Full U03 BLOCKED by later graph, dispatch and receiving requirements. No independent sign-off or production readiness claim.

## Final rerun

PASS scripts/Sprint05.ps1 -Client -Check -Anonymous, exit 0. Rechecked the trial count, permit expectations, SQL buffer and interval checks, then saved a new checkpoint incorporating the browser writes. PASS scripts/Sprint05.ps1 -Reopen, exit 0 in a newly started API. Identical scoped hashes and receipt count. The earlier successful restart comparison was also retained. No SQL Server service restart was necessary for this application restart check.
