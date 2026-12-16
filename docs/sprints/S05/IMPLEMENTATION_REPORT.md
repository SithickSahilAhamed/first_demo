# Sprint 05 implementation report

15 December 2026. InfraPulse-Migrated. Isolated synthetic QA only.

## Before and after

| Area | Before this change | Current implementation |
|---|---|---|
| Planning | Assignment-level rules and a GIS comparison tool | Independent spatial register, atomic booking and multi-window replacement, separate occupancy |
| Access | An accepted order could not demonstrate permit coverage | Signed-source register, scoped verification, status checks at occupation and resume |
| Recovery | No durable spatial successor or withdrawal response in those paths | Per-event tasks, acknowledgment, response and escalation. No automatic receiving decision |
| Legacy clients | Earlier order gates on mutation | Existing URLs retained. Validation explicitly separates dependency eligibility from the site hold. Links and scoped summary connect to the two registers |

## Source and contracts

- backend/OrderBoundController.cs extracts the existing validation and signature code from backend/Orders.cs. backend/SiteController.cs reuses it, resolves authorised projects and exposes scoped orders, permit history, policies, locations, tasks and notices. backend/SpatialDecision.cs and backend/SiteAccess.cs implement the spatial and access checks shared by preview and write commands.
- backend/Reservations.cs implements GET /api/v1/reservations and POST check, reserve, reschedule, cancel, occupy, resume, overrun and release under that prefix. PLANNER requests or reserves. An independent MANAGER manages conflicts, moves, splits, referenced reassignment to another accepted order on the same extent and cancellations. LEAD records physical occupation and clearance. LEAD or MANAGER reports overrun. Unresolved holds fail closed. Conflict responses expose an opaque reference, a responsible role and review action. The application does not guess a free instant.
- backend/Permits.cs implements GET /api/v1/permits and /document, POST policy, record, verify, validate, withdraw, response, emergency and reassess. The manager fixes the requirement set. COORDINATOR records immutable source bytes and digest. An independent VERIFIER confirms or suspends/withdraws. LEAD acknowledges and responds. EMERGENCY logs external interventions. A separate manager checks the current slot, permits and competing occupancy before re-entry. Signed revisions remain linked. The evidence viewer downloads an authorised copy. No external issuer or certificate service is called.
- backend/DecisionGuard.cs, Audit.cs, Delegations.cs and Program.cs integrate the existing proof, operation, audit and reconciliation infrastructure. Previews write a scoped receipt and audit only. Their result cannot authorise a later start. backend/Assignments.cs and Dependencies.cs preserve the assignment checks and fail closed for an unsupported release. Legacy edits to unrelated unlinked records do not operate the occupancy register.
- frontend/src/pages/SiteAccess.js uses the existing Register and ReviewedWork.js form infrastructure. frontend/src/pages/Registers.js, Delegations.js, frontend/src/components/layout/AppSidebar.js, frontend/src/services/api.js and frontend/src/routes.ts add navigation, duty options, verification and server feedback. WorkZonesPage.js, WorkAllocationPage.js, WorkAssignmentDetailPage.js, VendorWorkPage.js and WorkDependenciesPage.js show links and scoped summaries. URLs are /operations/reservations and /operations/permits.
- See DATABASE_AND_ROLLBACK.md for backend/SiteModel.cs and EF files. QA plumbing includes backend/Bootstrap.cs, Scenario03.cs, scripts/Sprint05.ps1, tests/s05-base.mjs, s05-setup.mjs, s05-vision.py, s05.mjs, s05-browser.mjs, routes.mjs, mobile.mjs and startup.mjs. Existing uncommitted changes remain separate. No AI service changes were required.

## Limits

The reservation map draws the authorised footprint and lists its features. A hidden competitor is described by the conflict response without drawing private geometry. Access and policy are deliberately conservative. The current replacement form exposes two windows while the API permits up to twelve. The verifier checks official sources manually. Conditions are captured and verified as text, with structured hours and scope checks. Automatic overrun events use AUTO_OVERRUN with the responsible lead reference. The separate system audit records the worker without a human actor. The worker queue is database-backed. There is no external notification delivery guarantee.

Integrated evidence covers the two new registers and protected legacy paths. A live positive contractor transfer, a separate suspended-permit demonstration, an emergency spanning a changed order or an elapsed booking, sustained load and an independent accessibility audit were NOT RUN. Existing unlinked legacy assignment edits have no power to grant site access. The new start concerns physical occupancy only. No complete shift or receiving handover is implied.

Additional integration files include backend/QaFixture.cs for migration rehearsal, backend/Migrations/InfraDbModelSnapshot.cs for the generated model, and frontend/src/pages/ReviewedWork.js for shared upload and form helpers. Earlier work in shared files is preserved. The existing demo workspace was kept separate from this QA run.
