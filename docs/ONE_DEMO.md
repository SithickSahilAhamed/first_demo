# InfraPulse single-example demo

Open [the local demo](http://localhost:4282/login). Choose **Project manager** to see the project or **Contractor** to see the assignment. Select **Sign in**, then **My tasks** and **WA-001**. The assignment starts in Assigned status. No work was accepted and no payment was made during verification.

Chennai Underground Fibre has one contractor, Marina Civil Works, and a 120 m trench in George Town. The QA site clock is set to the reserved shift at 09:01 IST on 20 January 2027. The dashboard uses the computer date. The default demo has four sign-in choices.

| Role | Main responsibility |
| --- | --- |
| Project manager | Assign work and follow progress |
| Contractor | Accept WA-001 and submit progress with photos |
| Site supervisor | Check access and confirm or return progress |
| Field engineer | Inspect the evidence and record measurements |

The other eight specialist accounts remain available in the full QA configuration. To use them, stop the running demo and launch `powershell -NoProfile -File scripts/OneDemo.ps1 Serve -AllRoles`. Restart without the switch to return to four roles. This changes which accounts may receive a demo sign-in ticket. It does not grant extra permissions or remove project approvals.

The original permit edition, approval records and document authors support the same example. The 90-day QA grants expire independently of the site clock.

## Start after restarting Windows

Run from InfraPulse-Migrated in PowerShell. The existing database persists between runs.

```powershell
powershell -NoProfile -File scripts/OneDemo.ps1 Serve
```

The standalone API serves the compiled frontend on port 4282. It uses Windows authentication to local SQL Server Express, database `InfraPulse_OneDemo`. The launcher uses the existing Windows QA vault for verification and a separate signing key. If the vision service is needed, start `powershell -NoProfile -File scripts/DayOne.ps1 Vision` in a separate terminal. The demo does not enable real payments.

## Rebuild or check

Stop the demo before rebuilding. Preserve the existing database.

```powershell
. ./scripts/Tools.ps1
dotnet build backend/InfraPulse.csproj --no-restore -c OneExample
npm.cmd run build -- --output-path dist/one-demo
powershell -NoProfile -File scripts/OneDemo.ps1 Check
```

With the server running, `node tests/one-demo.mjs` checks the original starting state of this example. It signs in across the four MVP roles and opens the relevant registers. When using the full QA configuration, run `node tests/one-demo.mjs --all-roles` for all 12 accounts. It does not submit business decisions. The starting-state assertions will change if you accept or complete work.

## Original QA environment

The generated port 4281 page forwards browser visits to port 4282. The QA API under 4281 remains connected to the original QA database. Tests for the full fixture should run with the original page restored.

```powershell
powershell -NoProfile -File scripts/OneDemoLink.ps1 Restore
```

Use `OneDemoLink.ps1 Enable` to reapply forwarding while the single example is running. The previous generated entry page is saved in `dist/field/before-one-demo.html`. A fresh build of the old frontend may also replace its redirect.

The one-time `Prepare` action has already run. It requires the original marked S05 synthetic test fixture and the selected unstarted shift, with matching EF migrations. It refuses to replace an already populated example. No production data, session tokens, source password hashes or historical audit chain were transferred.
