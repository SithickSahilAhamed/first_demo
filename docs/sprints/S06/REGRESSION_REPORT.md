# Build and regression results

InfraPulse · Team DevSpark · 16 December 2026 · Local QA only

The Angular 20.3.36 production build passed. Leaflet retains the existing CommonJS optimisation warning. The .NET 10 Release build passed with zero warnings and errors. The model drift command found no differences. Vitest 3.2.7 passed 138 tests in 13 files. Python passed 40 with one Starlette TestClient deprecation warning. Playwright 1.66.0 exercised Chromium. The 383 anonymous probes comprised 382 protected responses and one disabled demo-credential endpoint.

S05 was exercised on fresh synthetic data, including S05-01 through S05-06 and S05-09 through S05-11 paths. The direct SQL buffer, boundary, shared-key and hour check passed. The booking harness persisted 80 paired trials, 20 each for same-area, cross-PIN, independent and crossing moves. Prior S05 100-trial and 16-scenario figures were not reused. The new start and graph tests are separate. The prior global sweep and full earlier release suite were not rerun on the populated copy.

## Build and test commands for reproduction from a configured project shell
```powershell
dotnet build backend -c Release --no-restore -o backend/bin/DayG/net10.0
dotnet ef migrations has-pending-model-changes --project backend --configuration DayG --no-build
npm.cmd run build -- --output-path dist/day
npm.cmd test -- --maxWorkers=2 --minWorkers=1
Push-Location ai-service
..\.venv\Scripts\python.exe -m pytest -q
Pop-Location
powershell -NoProfile -File scripts/DayOne.ps1 Routes
```

QA runner modes used included Prepare, Orders, Book, Pilot, Browser, Check, Race, Profile, Boundary, SpatialSeed, Spatial, Repeat, Tour, Mobile, Snapshot, Reopen, Chain, Proof, Portfolio, Checks, Active, Offline, Dress, Delta, Review, Backdrop, Final, Inspect and Walk. The earlier setup modes are single-use. Test aliases and random passwords are held outside source. Runs rely on the isolated QA clock, database marker, login and actual SQL persistence. The local browser harness blocks external HTTPS resources and masks sidebar, header, dialog and Leaflet regions in screenshots. No external tile-service claim is made.

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.
