# Four-day presentation

InfraPulse · 16 December 2026 · Synthetic data only

## Start here

Use [the current login](http://127.0.0.1:4281/login). This is the field build, separate from the earlier demo on port 4270. Work from `C:\Users\sabee\Desktop\InfraPulse-Vendor-Work-Allocation-main\InfraPulse-Migrated`. The preloaded QA records are the result of authenticated actions. The presentation reopens those decisions. Only exercise new writes on unused synthetic records.

For a private login, run `powershell -NoProfile -File .\scripts\DayOne.ps1 Keys -Role vendora`. Substitute the alias for each day. The command displays a test address, password and short-lived verification factor. Refresh the factor before signing. Keep credentials off the projector and use independent browser profiles.

## One connected record

Use assignment **WA-cece1854c4f2** on all four screens. Filter Delivery by assignment code. The browser evidence follows this same record. Assignment names in the original Day 1 notes belong to a different test.

1. **Dispatch and progress.** Sign in as `vendora`, open [Dispatch](http://127.0.0.1:4281/operations/execution) and choose the assignment. Expand Progress history. Follow the superseded 3 m observation, the corrected 2 m and the lead confirmation. Open Evidence, inspection and bills.
2. **Inspection.** As `reviewera` open [Delivery](http://127.0.0.1:4281/operations/delivery). Locate Visual fail, supplementary views, failed density, appeal, reassessment and the new test. The signed field review used 84.99, 92 and 85 in order. It required a replacement and a passing density of 95. FastAPI analysed synthetic images and returned indeterminate advice. The independent reviewer provided the scores.
3. **Accounts.** As `sponsora` inspect the same record. The ₹4,000 invoice retained ₹200. Show the ₹1,800 simulated instruction, settlement and reversal. The outstanding owner balance is ₹3,800. As `managera` show the separate ₹45,000 supplier balance and six eligible hire hours. The earlier 40 m case has a separate ₹76,000 simulated net credit.
4. **Handover and recovery.** As `managera` inspect Open decisions and Mapped cases. Open the transfer record, maintenance defect, repair, independent reinspection, resident feedback and reopened issue. Use [Community](http://127.0.0.1:4281/community) in a signed-out profile. A case needs its private proof. The browser cannot recover a lost proof. Use `roada` for the receiving decision on the downstream assignment.

## Rehearse without rebooking

Run `powershell -NoProfile -File .\scripts\DayOne.ps1 Showcase` for the four-role readback. `Queue` checks the dashboard and export. `Walk` checks the available manual reservation, keyboard navigation and the separate saved 40 m case. `Inspect` checks the project and SQL audit record. The local test date is 28 December 2026 at 09:01 IST. A 09:00–10:00 reserved slot was available at verification. `Walk` depends on it remaining unused. The cold restart and financial scenarios create records and require a fresh challenge or fixture.

## Restart only when needed

Existing local QA profile and sandbox are required. From the project folder, run each service in a separate Windows PowerShell terminal. Skip a service that already answers.

```powershell
powershell -NoProfile -File .\scripts\DayOne.ps1 Vision
powershell -NoProfile -File .\scripts\DayOne.ps1 Serve
powershell -NoProfile -File .\scripts\DayOne.ps1 Web
```

Use port 8196 for [API health](http://127.0.0.1:8196/api/health/setup) and 8115 for [vision](http://127.0.0.1:8115/health). A second QA API on 8197 is required only for fresh race trials. Use `Serve -Port 8197`. The SQL restore script intentionally refuses an existing restore target. Do not repeat the fixture creation, approval, revocation or settlement scripts on the populated example.
