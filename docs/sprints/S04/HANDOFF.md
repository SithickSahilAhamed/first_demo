# Sprint 04 handoff

15 December 2026 • InfraPulse-Migrated • authorised synthetic QA only.

## Readiness and build identity

The synthetic agreement-to-response demonstration passed. Authentic-document acceptance is BLOCKED. No occupancy, site access, payment authority or production acceptance follows from this test.

Use an isolated copy of main at e95201adda0a455e94fe3911265b4cf0042de901 with InfraPulse_S04_Source_Changes.zip from Downloads extracted over that clean copy. Leave the current working tree intact. Concurrent dispatch and demonstration changes appeared after the API build. This source overlay excludes them. The 49 changed files and the original checkout reproduce the backend sources, verified against 80 C# source checksums from the portable PDB, including the S04 model snapshot, Program.cs and DecisionGuard.cs.

- Source overlay SHA-256 is c236e555e4a875ed7d3abdade5c6b317c8f9fdee050180eab18d1f9121edbf05.
- Tested InfraPulse.dll SHA-256 is e340961511dc4a37de0bc33911b59435f071ecd856566408c31d1e2635c199a7.

## Local execution

Use installed .NET 10, Angular dependencies, the project Python virtual environment, Chromium and the existing local QA configuration. The source overlay contains no toolchain or credentials. From the isolated root after dependency setup, use the authorised SQL Express sandbox already on ReviewedOrders. Do not rehearse migration downgrade on this populated database.

    powershell -NoProfile -File scripts/Verify.ps1 -Full -SprintTwo
    powershell -NoProfile -File scripts/Sprint04.ps1 -Build -Browser
    powershell -NoProfile -File scripts/Sprint04.ps1 -Browser -Reuse
    powershell -NoProfile -File start-local.ps1 -Qa

The first two test commands create synthetic QA data. Reuse checks the latest QA snapshot while its grants and fixtures remain valid. The automated Sprint 04 harness starts API 8182, FastAPI 8115 and a loopback browser server, then shuts down its own services. The interactive launcher uses http://127.0.0.1:3101/login, API 8181 and FastAPI 8114. It is separate from the browser harness. Use the local QA input helper scripts/Qa04Input.ps1 for each synthetic role in separate browser profiles. The manual launcher and helper were not tested in this run.

## Demonstration

1. Start with authora, reviewera, engineera, issuera and vendora in separate QA sessions. If the grants have expired, run the automated fresh harness against the approved sandbox. The harness establishes new award references through real application commands.
2. Open /operations/terms. Find the UI award by its reference suffix. Inspect the three negative document versions, then open the two-page candidate source, use zoom and select each highlight. Review the decision log.
3. In the P1 chain compare the zero tolerance, missing tolerance and sourced amendment. Inspect the seven linked dependencies and their confirmations. Download the older source to check its digest.
4. Open /operations/orders. Compare WO-01 with its predecessor. Review the priced line, stage, signatures, milestone and responses. The UI-01 order demonstrates a second award through vendor response. The harness intentionally sends an incomplete density test first and corrects it after the validation error.
5. In the vendor session inspect the agreed amount and request concealment review. The engineer still needs to verify the open-trench photograph and witness decision. A stale response is rejected through HTTP.

## Owner decisions and S05 dependencies

Approve a redacted authentic sample set and expected clause annotations, supported languages, engineering methods, signer qualifications and the rounding rule. Verify broader pricing cases. A future scheduling workflow must check current signatures, terms, holds, map revision, eligibility and permits. Future inspection and lab workflows must provide original evidence and named witness results. Measurement and payment instructions require explicit links and separate approval. No later-sprint implementation is part of this handoff.
