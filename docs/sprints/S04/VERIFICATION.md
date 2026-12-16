# Sprint 04 verification

15 December 2026 • InfraPulse-Migrated • authorised synthetic QA only.

## Baseline defect — reproduced
FastAPI TestClient multipart POST /api/v1/intelligence/extract-contract-requirements with agenda.txt containing the exact S04-02 prompt fixture returned HTTP 200, SUCCESS, two candidates, zero activation calls. Response included document name, detected type, count, preview, requirements, duration and version. No database was connected to this probe. Persistence of historical suggestions was not established. The fallback in contract_document_extractor.py and the ungrounded defaults in Contracts.cs and ContractUploadModal.js were present.

## First integrated run
The HTTP scenarios exercised current signed awards, agenda abstention, an injected timeout, independent signatures, protected originals, the 120 m BOQ, engineer and vendor decisions, specialist review, hold checks, stale writes and replay. All those assertions passed. The first restart comparison of a single unsorted JSON hash failed. Retest uses named register fields, preserves all values and keys and compares ordered SQL records independently. Browser evidence is recorded separately below.

## Final technical results

PASS for the 15 defined synthetic scenarios within the supported scope. This is separate from business approval. Evidence locations are relative to the Sprint 04 source overlay. The local QA runner stored logs and screenshots outside the repository, under %LOCALAPPDATA%\InfraPulse QA S04. See final.log, full.log, tests3.log and the mobile directory. Raw evidence is excluded from the report ZIP.

| Test | Result | Check and observed result |
|---|---|---|
| S04-01 | PASS | tests/s04.mjs replaced a drawing, checked the predecessor, received 409 from the older agreement PUT and rehashed both downloaded originals. |
| S04-02 | PASS | Exact agenda and two independent variants traversed FastAPI, the .NET term API and Angular. Zero candidates, zero active, visible manual-review reason. The legacy multipart route also returned zero for the exact agenda. See EXTRACTION_RESULTS.csv. |
| S04-03 | PASS | Blank, invalid UTF-8, unsupported extension, PDF signature and mislabeled bytes abstained. A test-only 11 second delay on loopback forced the real 10 second client deadline. HTTP 503 persisted FAILED without clauses. Retry succeeded. No OCR accuracy test. |
| S04-04 | PASS | Two supported proposals mapped exactly to their pages and text offsets, with zero active before review. The reviewer opened both highlights. Foreign reads returned 404. |
| S04-05 | PASS | Explicit zero survived. Unknown tolerance failed confirmation with 422. Sourced version three resolved it with 0.5. |
| S04-06 | PASS | Author was denied a reviewer command, revoked proof failed, stale confirmation returned 409. Seven dependency types were checked. Missing reconfirmation returned 409. The renewed signatures preserved earlier approval evidence. |
| S04-07 | PASS | Wrong winner, outdated map revision, invalid dates and superseded terms failed. Revocation after plan approval blocked issue. Valid matching prerequisites issued. |
| S04-08 | PASS | Parent was an accepted SQL order. One day beyond its end, wrong buyer, unrelated extent and cumulative INR 240,001 remained pending. INR 160,000 returned only the approved child projection. Replacement removed its availability. |
| S04-09 | PASS | Missing unit, wrong method, zero/overflow quantity, negative rate or tolerance, unknown tolerance, duplicate, currency and excess failed. 120 × INR 2,000 yielded INR 240,000. Signed edits returned 409. |
| S04-10 | PASS | Missing method returned 422 in Angular and HTTP with the incomplete-plan instruction. Missing unit, threshold, invalid engineer, cycle and view also failed. Restoring the test allowed independent approval. Retry left one milestone for the revision. |
| S04-11 | PASS | Concealment was denied through UI and API. Engineer correction and vendor resubmission persisted but did not override missing proof. Positive field release is BLOCKED. |
| S04-12 | PASS | Clarification paused acceptance. Officer reply, explicit acceptance, revision and stale old acceptance 409 were exercised. Fresh acceptance required the outstanding vendor hold. Unrelated vendor saw no order. |
| S04-13 | PASS | Direct create, linked PUT, assignment, vendor and manager start, completion and release denied. Legacy human inspection approval rejected before lookup. No separate bulk start endpoint found. The legacy alias test checks the closed endpoint with a synthetic ID, not a complete inspection. |
| S04-14 | PASS | Same proof replay returned the saved result. Changed payload and stale revision failed. Grant revocation before submission invalidated proof. Journal and audit rollback observed on SQL. Receipt-to-event matching is independently checked by Scenario04.cs. No stress-load claim. |
| S04-15 | PASS | tests/s04-browser.mjs used five separate Chromium contexts from a confirmed synthetic award. Angular uploaded two pages, classified, reviewed both, confirmed, priced, corrected the missing test, signed, issued and accepted. The UI used the grouped INR rate. Reload and new API, FastAPI and browser processes reopened the approved digest and accepted INR 240,000. SQL evidence matched. |

### Integration verdicts

- T05 PASS for supported synthetic text, abstention and independent review. Authentic sample validation BLOCKED.
- T06 PASS for the measured utility order, quality checks, response and release holds. Positive site and lab release BLOCKED.
- U02 PASS for the supported workflow through vendor response. The BR-03 and BR-04 prerequisites were established by authenticated API commands. The browser portion began with an already confirmed award.
- BR-02 parent-order retest PASS for specialist scope. BR-04 retest PASS for independent signature, current winner and withdrawal checks. S03 tests separately verified withdrawn and cancelled notices.
- NOT RUN for live field or financial workflows, cross-browser compatibility, time-price and lump-sum end-to-end cases, manual verification of every legacy screen at all widths and independent accessibility certification. The manual amendment correction path and multi-stage positive flow were not covered by the browser run.

### Commands and exit results

| Command | Exit | Observation |
|---|---:|---|
| powershell -NoProfile -File scripts/Verify.ps1 -Full -SprintTwo | 0 | Angular release, Vitest 13 files and 138 tests, offline startup, Python 34 at that revision, Release build and EF pending-model check, domain and assurance scripts, 328 anonymous route probes, browser, grant expiry, role loss and handoff. |
| dotnet build backend -c Release -o backend/bin/S04/net10.0 --no-restore | 0 | Final tested API, 0 warnings and errors. |
| python -m pytest -q from ai-service using the project virtual environment | 0 | 35 passed after adding grouped rate support. One Starlette test-client deprecation warning. |
| powershell -NoProfile -File scripts/Sprint04.ps1 -Browser | 0 | All above scenarios on fresh synthetic identities. API and UI ran against the real sandbox. 35 unique width checks, repeated summary on reopen counted once. |
| npm.cmd run build -- --output-path dist/s04-retest and npm.cmd test | 0 | Last legacy upload preview edits compiled. 138 tests in 13 files. Leaflet CommonJS warning. The browser run used the production bundle immediately before those final legacy modal edits. |

Keyboard form submission and return of focus to the status region were asserted. Zoom reached 125%. Long references, validation messaging and response actions were tested at 320, 360, 390, 768 and 1280 CSS pixels. MOBILE_MATRIX.csv contains measured document overflow and focused action checks. Assertions are specific to the two registers. Screenshots are synthetic and local only.

### Earlier failures

The first C# compile had a decision record naming collision. An intermediate build retried copying a DLL while an older process was still running. The final build is clean. Early test iterations included an incomplete runner, an interrupted browser run and an unsorted single-hash comparison failure. The precise cause of that first hash difference is unproven. The final test compared per-field hashes with arrays sorted deterministically plus an independent SQL digest by primary key. Two complete restart comparisons passed with these checks. The reports use only the final fresh scenario for record counts.
