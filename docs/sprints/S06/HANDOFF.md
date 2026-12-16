# Technical handoff

InfraPulse · Team DevSpark · 16 December 2026 · Local QA only

## Start the existing build

The working directory is `C:\Users\sabee\Desktop\InfraPulse-Vendor-Work-Allocation-main\InfraPulse-Migrated`. The marked S05 QA database, migration history, operator profile and encrypted fixture credentials already exist on this computer. Use Windows PowerShell from that directory. Each server runs in its own terminal. If the local services already answer, reuse them.

```powershell
powershell -NoProfile -File .\scripts\DayOne.ps1 Vision
powershell -NoProfile -File .\scripts\DayOne.ps1 Serve
powershell -NoProfile -File .\scripts\DayOne.ps1 Web
```

Open http://127.0.0.1:4270/login. Check http://127.0.0.1:8182/api/health/setup and http://127.0.0.1:8115/health. The QA browser uses a same-origin proxy. The optional second API for concurrency is `powershell -NoProfile -File .\scripts\DayOne.ps1 Serve -Port 8183`.

From a private local terminal, `powershell -NoProfile -File .\scripts\DayOne.ps1 Keys -Role managera` displays the synthetic login and short-lived verification code. Substitute each alias below. Repeat for a fresh code when needed. Never paste terminal output into tickets, recordings or reports. Do not run Prepare, Orders, Book or the state-changing QA scenarios on the existing data.

## Rehearsal check
Before using the reserved slot, run `powershell -NoProfile -File .\scripts\DayOne.ps1 Walk` while all three services are running. This checks the existing reservation, manager login, vendor navigation from the corrected 40 m shift to its bill and the signed-out notice on 4270. After using that reservation, the availability assertion will need a new eligible slot. `powershell -NoProfile -File .\scripts\DayOne.ps1 Inspect` checks SQL and API totals on the saved scenario. The browser requires the operator’s synthetic credentials. The advancing clock is a separate QA action.

## Operator sequence

1. Use separate browser profiles. Sign in as `managera`. Open Projects, the Chennai project, Work zones, Vendors and Reviewed work orders. Look for EARTH, CABLE and SURFACE. Open Dispatch and daily progress from Work allocation, Work dependencies or the site summary.
2. Use `vendorb` or `vendorc` for a dependent record. Select the first CABLE or SURFACE assignment with status ACCEPTED. Check readiness. A missing predecessor receipt blocks dispatch. The manager can see the sequence. On the EARTH record with change revision 2, a signed hold is visible. The reserved example outside renewed validity was checked at its QA instant. A different QA date can show a window refusal first.
3. As `managera` select the reserved EARTH slot matching the displayed site date, 09:00–10:00 IST. Enter a decision reason, allocate once and verify. The QA clock is initially set to 09:01 IST on 28 December 2026, fixture day 12. This slot is for a manual demonstration. Use `plannera` to reserve another future interval on the same approved segment if needed. Existing approvals and grants expire independently of the site clock.
4. In `vendora` open My Work, choose the new record, accept and check readiness. To demonstrate a stale readiness decision, have the manager freeze it. Start must fail. Clear the hold as manager, reload and recheck. Start as vendor. Run the clock advance command below before selecting Pause with a reason. While paused the site remains occupied.
5. The local test clock is file-driven. Use `powershell -NoProfile -File .\scripts\DayOne.ps1 Advance -Minutes 5` between actions on this sandbox only. Resume, advance again, then submit 2 m with the crew, delay, plant, batch and weather. Keep the clock before 10:00. In `leada` open /operations/execution, select the same assignment and confirm or return the report. As vendor, reload, correct to 1 m and reload the lead session. Confirm again. Check that only 1 m counts. Submit for inspection. Clear physical occupancy separately under Reservations with the assigned lead after site clearance. Do not use the QA clock in a real project.
6. For the saved 40 m case use /operations/delivery. Filter by VERIFY or choose the assignment with confirmed quantity 40. Inspect the advisory images and lab results as `engineera`. `reviewera` handled supplementary evidence and appeal. `roada` recorded the receiving decision against the successor. A second missing predecessor was then added to prove refusal.
7. The measurement and invoice are already signed in this record. Follow the decision history from engineering measurement to vendor acknowledgement, lead check, issuer certificate, vendor draft and submission, issuer certification and finance preparation. `issuera` and `sponsora` are independent. Net ₹76,000 is simulated. Do not reverse the saved demo solely to refresh the screen.
8. Visit /community in a separate signed-out browser. Use the public notice and an inside point such as longitude 80.2704, latitude 13.08008. Keep the opaque issue reference private. Inspect the scoped case from the manager delivery screen. Only synthetic cases are appropriate.

For another unattended rehearsal use fresh QA slots and unique references. The harness tracks successful operations and refuses to pass a reused record as a new browser execution. The checkpoint includes source only. Rebuilding on another machine also requires an authorised fresh database, configuration, models and operator secrets.

## Continuation
The original isolated /operations/dispatch journey is still separate. The connected path uses /operations/execution and /operations/delivery. Continue with the existing SQL records and keep checked-in history intact. The S07 capture path needs a physical camera, permission denial and locked offline restart test. S09 needs the mixed-zone receiver reversal matrix. S10 needs rates and rounding signed by the business. S15 needs verified closures, later excavation and repair reinspection. S16 remains a release gate. See SPRINT_01_TO_16.md for the integrated assessment.

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.
