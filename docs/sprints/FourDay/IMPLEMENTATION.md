# Changes and integration

InfraPulse · 16 December 2026 · Synthetic data only

The existing Angular, ASP.NET Core, EF Core, SQL Server 2022 and Python FastAPI/OpenCV services were retained. No production data, historical data or live payment provider was involved. The current change manifest compares the earlier local demonstration checkpoint with this pass. It includes application changes, one EF migration, scripts and regression tests.

| Area | Implementation and evidence |
|---|---|
| Dispatch | ExecutionActions.cs checks the plan again at entry. ExecutionController.cs exposes order permit history and carries consumption by award, vendor, BOQ reference and unit. DeliveryBilling.cs checks earlier certificates across editions. Cap and Release exercise 40 plus 8. |
| Evidence | CaptureDraft.js rebases unsent views only across compatible photo revisions and recognises a delivered digest. The field service worker caches only the offline reader. AES-GCM drafts remain in IndexedDB. Delivery.cs retains flags, permission references, location uncertainty, stage time, detector output and original digest. DecisionGuard.cs counts committed and replayed attempts separately. |
| Inspection | DeliveryReview.cs compares the unrounded independent score with 85, verifies unit, method, batch and sample, links retests, and requires a new packet after failure. A withdrawn verification permits reassessment. A photograph or changed task invalidates earlier authority. |
| Handover | Receiver objections require location and review deadline. Release is linked to the current technical decision. Withdrawal alerts both sides and cascades an operational hold. Occupied work requires a site response. The dashboard links current tasks and exposes due dates. |
| Accounts | DeliveryBilling.cs links a reversal to the original credit. DeliveryOperations.cs supports competing supplier quotes, quarantine, stock release, unbilled quantities, signed cost credits, meter deltas, overlapping attendance checks and independent appeals. Delivery.cs separates costs, commitments, claims and owner ageing. |
| Assets | PublicWorks.cs separates the case reference and hashed proof. Feedback follows resolution. The manager must record an ownership review before resolution. A later defect retains the original transfer, named maintenance owner and payment history. |
| Release | scripts/RestoreQa.sql verifies a copy-only backup, restores a new local database, runs integrity checks and compares digests. The browser suite follows one assignment across four roles, verifies private access boundaries and checks dashboard links. |

## Changed source and test files

- `backend/DecisionGuard.cs`
- `backend/Delivery.cs`
- `backend/DeliveryBilling.cs`
- `backend/DeliveryModel.cs`
- `backend/DeliveryOperations.cs`
- `backend/DeliveryReview.cs`
- `backend/ExecutionActions.cs`
- `backend/ExecutionController.cs`
- `backend/Migrations/20261216093739_FieldAssurance.Designer.cs`
- `backend/Migrations/20261216093739_FieldAssurance.cs`
- `backend/Migrations/InfraDbModelSnapshot.cs`
- `backend/Program.cs`
- `backend/PublicWorks.cs`
- `backend/QaFixture.cs`
- `frontend/public/field/drafts.html`
- `frontend/public/field/reader.js`
- `frontend/public/field/worker.js`
- `frontend/src/pages/CaptureDraft.js`
- `frontend/src/pages/Delivery.js`
- `frontend/src/pages/Execution.js`
- `scripts/DayOne.ps1`
- `scripts/RestoreQa.sql`
- `tests/day-browser.mjs`
- `tests/day-flow.mjs`
- `tests/day-orders.mjs`
- `tests/day-web.mjs`
- `tests/qa.mjs`
- `tests/routes.mjs`
