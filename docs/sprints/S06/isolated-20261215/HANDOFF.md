# Operator handoff

InfraPulse-Migrated • Sprint 06 • 15 December 2026 • Isolated demonstration on SQL Server 2022

Use Windows PowerShell in the migrated repository. The tested machine has Windows integrated access to the local SQL Server 2022 SQLEXPRESS instance, the repository .dotnet SDK 10.0.405, restored EF dependencies, Node 22, npm packages and installed Chrome. Ports 8266 and 4266 must be free for a new launch. Keep the React reference separate.

```powershell
Set-Location "$HOME\Desktop\InfraPulse-Vendor-Work-Allocation-main\InfraPulse-Migrated"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Seed
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Serve
```

In a second terminal in the same directory run the web server.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Web
```

Open http://127.0.0.1:4266/login and use the alias with @demo.invalid. Retrieve one credential locally in a private PowerShell window. Never include that output in a report.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Password -Alias nila
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Verify
```

For an untouched run, stop only those QA servers first. Run the following in place of Seed. It archives the local operator file and makes a new uniquely named database. Previous data stays intact. Then start Serve and Web again. Do not drop or reseed a shared database.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Reset
```

On a fresh dataset the following changes QA business records and saves screenshots under qa-evidence/s06. Keep the same operator file and Windows user. The original seeded start windows are intentionally finite. Reset creates new relative dates.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Sprint06.ps1 Test
python scripts/s06-reports.py
```

Do not run Test as a read-only health check. Use Verify for that. Each launch generates a new signing key. Sign in again after a restart.

The checkout started at e95201a with local changes. This is an isolated QA implementation. Live starts remain closed. Sprint 05 site code and a spatial migration arrived during the run. The demonstration uses its own segment package and booking data, without an approved live work-order snapshot, issuing-authority permit or full production spatial decision. No production readiness claim follows from these tests.

There is no independent technical release, receiving-party approval, certification, claim or settlement result in this dataset. Zero records at those stages are deliberate. No financial instruction, message or site image was sent externally.
