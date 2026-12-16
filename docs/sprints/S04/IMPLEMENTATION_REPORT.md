# Sprint 04 implementation report

15 December 2026 • InfraPulse-Migrated • authorised synthetic QA only.

BR-05 adds Terms.cs, TermParser.cs, OrderModel.cs and controlled agreement, contract and decision guard changes. Versions store original bytes before a synchronous bounded FastAPI request outside the decision transaction. The parser accepts strict UTF-8 English text with form-feed page breaks. Other formats need manual handling. No OCR or queue. Terms are candidates only until independently reviewed. Initial Python regression passed 34 tests.

BR-06 adds Orders.cs and extends Parties.cs, Eligibility.cs, Assignments.cs, Packages.cs and Milestones.cs. Order pricing is source-limited, approved by the named engineer and issued as a hashed snapshot with a net ledger commitment. No payout. The plan requires the designated engineer, milestone, ordered stages and test details. Specialist decisions remain pending outside parent scope. ReviewedWork.js adds the Angular registers and real step-up submissions.

## Screens, commands and control boundaries

| Surface | Reads and actions under /api/v1 | Effect |
|---|---|---|
| /operations/terms | GET terms, terms/detail, terms/original. POST terms/version, classify, annotate and confirm | Award scope, SHA-256 originals, optional drawing, predecessor, page highlights and zoom, accept/correct/return/reject, impact-set digest and independent review |
| /operations/orders | GET orders. POST orders/draft, boq, plan, approve, issue, respond, answer and field | Exact map and vendor, line editor, stage controls, immutable approval, net commitment, vendor clarification and acceptance, correction history and proof hold |
| /operations/parties | POST parties/delegate and review. GET parties/specialist-scopes | Accepted parent order, prime and specialist representation, buyer, dates, segment, cumulative limit, scope-only projection |
| /intelligence and /milestones | Existing contract routes and agreement history plus links to controlled registers | Legacy uploads can create drafts. No update of controlled versions through legacy PUT. No approval or waiver through an ungrounded decision. |
| /work-allocation, /work-allocation/:id and /my-work | Existing work reads and links to orders | Legacy assignments do not confer a release. Engineer and officer proof is still required. |

FastAPI keeps POST /api/v1/intelligence/extract-contract-requirements. The English text recognizer uses explicit grammatical patterns, literal offsets and parser version terms-2.0. It does not estimate model accuracy. The bounded .NET call checks response shape, correlation, edition, digest, page and passage. The SQL write then repeats scope, grant, digest and revision checks. Failures persist a retryable state. Only the term register is an activation path. Original suggestions and review history survive corrections. Missing mandatory numbers require a new source. Uploaded text is private and the viewer renders text nodes.

The reviewer, author, issuer and designated engineer use separate review duties. Vendor actions require the live submit grant and current association. The decision guard uses a transaction, application lock, revision, single-use proof, payload-bound operation key and receipt. The signature digest binds order fields, lines and stages. A source replacement creates dependency-specific holds. Reconfirmation requires the exact outstanding IDs for each responsible role. Historic signatures and replies remain visible. BOQ amounts round per line to four decimal places, halfway away from zero. The aggregate is compared with measured-stage, package and award limits. A successor posts only a commitment difference. The choice of rounding policy needs owner confirmation.

## Limits

The priced scope supported here is an explicit INR line. One order chain is accepted per award. The demonstrator uses a 120 m parent segment with A1 and A2 subdivisions. Stage predecessors are linear. The implemented test rule is density, with a documented non-applicability route when no density requirement exists. This is not a general engineering rules engine. Existing unlinked payment instructions, lab results and field evidence cannot be certified from this register. A successful response grants no site access, scheduling, concealment or payment rights. The UI reports pending dependencies. Real contract approval, operational engineering thresholds and financial authority remain outside the evidence.

## Changed application and verification files

- ai-service/app/api/intelligence.py
- ai-service/app/schemas/intelligence.py
- ai-service/app/services/contract_document_extractor.py
- ai-service/tests/test_terms.py
- backend/Agreements.cs
- backend/Assignments.cs
- backend/CapitalModel.cs
- backend/Contracts.cs
- backend/ControlledController.cs
- backend/DecisionGuard.cs
- backend/Delegations.cs
- backend/Eligibility.cs
- backend/Migrations/20261215044310_ReviewedOrders.Designer.cs
- backend/Migrations/20261215044310_ReviewedOrders.cs
- backend/Migrations/InfraDbModelSnapshot.cs
- backend/Milestones.cs
- backend/Notices.cs
- backend/OrderModel.cs
- backend/Orders.cs
- backend/Packages.cs
- backend/Parties.cs
- backend/Program.cs
- backend/QaFixture.cs
- backend/Reviews.cs
- backend/Scenario03.cs
- backend/Scenario04.cs
- backend/TermParser.cs
- backend/Terms.cs
- frontend/src/components/layout/AppSidebar.js
- frontend/src/pages/Delegations.js
- frontend/src/pages/MilestonesPage.js
- frontend/src/pages/Parties.js
- frontend/src/pages/Registers.js
- frontend/src/pages/ReviewedWork.js
- frontend/src/pages/VendorWorkPage.js
- frontend/src/pages/WorkAllocationPage.js
- frontend/src/pages/WorkAssignmentDetailPage.js
- frontend/src/pages/intelligence/IntelligenceSuitePage.js
- frontend/src/pages/intelligence/components/ContractUploadModal.js
- frontend/src/routes.ts
- frontend/src/services/api.js
- scripts/Qa04Input.ps1
- scripts/Sprint04.ps1
- tests/mobile.mjs
- tests/routes.mjs
- tests/s04-browser.mjs
- tests/s04-vision.py
- tests/s04.mjs
- tests/startup.mjs

The generated handoff adds the eight files under docs/sprints/S04. The protected route assertion changed from 311 to 328 based on the compiled inventory. The legacy mobile sweep excludes the two register routes because they have a separate five-role scenario harness.

## Build identity

The 49 paths describe the isolated Sprint 04 overlay. Concurrent edits in some shared files appeared after the build. The overlay preserves the tested S04 versions. See HANDOFF.md for checksums and reproduction instructions. The last edits to the legacy modal removed unsupported claims and aligned pasted replacement text with the selected upload. Its production build and frontend regression passed.
