# Sprint 05 handoff

15 December 2026. InfraPulse-Migrated. Isolated synthetic QA only.

## Result and scope

PASS for the controlled Sprint 05 demonstration of BR-08 and BR-09. The acceptance assertions and browser checks cover T08, T09 and the relevant portions of U03. Full U03 remains BLOCKED by later dependency, dispatch and receiving decisions. No field sign-off or production authorisation.

## Run from the InfraPulse-Migrated root on this workstation

Use PowerShell, the existing per-user QA vault, local .NET 10 tools, SQL Server 2022 Express, sqlcmd, Node, the installed frontend dependencies, Playwright Chromium and the repository Python virtual environment. The scripts use the current Windows user's protected synthetic setup. No secret is embedded in this archive. Close only conflicting test processes you own. The runner uses loopback ports 8182 and 8183 and the parser uses 8115 during setup.

The current S05 database is already provisioned and populated. Do not repeat setup or rollback. To inspect the persisted evidence, run the following from the project root. The first command builds the current code and compares the stored checkpoint. The second launches both test processes. Each test command should be run separately.

```powershell
powershell -NoProfile -File scripts/Sprint05.ps1 -Build -Reopen
powershell -NoProfile -File scripts/Sprint05.ps1 -Listen
```

While the listener is running, a separate PowerShell session can exercise the harness. The browser and stale-form checks write synthetic records. Recreate a checkpoint after those tests. The last command removes only the runner control file. Wait for both listeners to stop before Reopen.

```powershell
powershell -NoProfile -File scripts/Sprint05.ps1 -Client -Browser
powershell -NoProfile -File scripts/Sprint05.ps1 -Client -Stale
powershell -NoProfile -File scripts/Sprint05.ps1 -Client -Check -Anonymous
Remove-Item -LiteralPath (Join-Path $env:LOCALAPPDATA 'InfraPulse QA S05\running')
powershell -NoProfile -File scripts/Sprint05.ps1 -Reopen
```

Check resumes per-fixture assertions. It never treats an HTTP timeout as a successful conflict. It does not recreate 100 fresh races on a completed fixture. For a fresh rehearsal an operator must provide another authorised empty disposable environment, review the guarded database identity and migration baseline, and keep its local run directory separate. The original run used the QA bootstrap with --provision --site-install, then scripts/Sprint05.ps1 -Setup, -Check and a separate -Reopen. The guarded install is intentionally restricted to the disposable catalogue and the pre-seed migration sequence. Do not reuse the populated database for new fixture setup. Synthetic grants, source freshness and the protected vault are time and account dependent.

## Demonstration sequence

1. Open the WEST and EAST timelines in distinct planner sessions. Show J1 and the independent street. Preview the same free future window, book concurrently and inspect the single winner plus redacted manager guidance. Show the two retained originals from a crossing move in CONCURRENCY_RESULTS.csv.
2. Review the overrun queue and the predecessor hold after physical clearance. Reopen the booking history, separate site task and receipt. A receiver must still decide handover.
3. In the permit register compare the first ROAD version to A1-only renewal and required UTILITY coverage. Use PERMIT_MATRIX.csv for the precise test instants. The final QA clock has advanced past the original renewal.
4. Inspect the withdrawal response and the external emergency log. Show the separate reassessment and resume. Use stale-denied.png to illustrate a stale lead submission. Emergency response always proceeds outside this application.
5. Compare the browser evidence to the stored SQL state. Previously completed and expired cases are history. To replay time-sensitive actions use an authorised fresh fixture.

## Decisions before wider use

Confirm issuer and delegation policy, conditions interpretation, controlled-feature naming, emergency escalation and retention with the responsible authorities. The verifier checks signed originals manually. Evidence is synthetic. Test capacity and lock waiting under representative traffic. Review the broad predecessor notification horizon, expiry across missed windows and multi-site recovery before field operation. A wider dependency graph and dispatch remain later prerequisites. Formal receiving-party acceptance remains a later decision. No payment, live integration, historical import, remote push or deployment took place.
