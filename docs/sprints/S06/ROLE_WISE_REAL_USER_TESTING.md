# Real browser results

InfraPulse-Migrated • Sprint 06 • 15 December 2026 • Isolated demonstration on SQL Server 2022

1. PASS — nila login / Vendor registry
2. PASS — Nila enables preverified contractor
3. PASS — meera login / Inspection planning
4. PASS — iqbal login / Budget register
5. PASS — neel login / Approval register
6. PASS — arun login / Dispatch board
7. PASS — vijay login / My work
8. PASS — farah login / Shift review
9. PASS — Arun assigns municipal A1 to enabled firm
10. PASS — Vijay receives and accepts A1
11. PASS — Accepted first stage passes permit, booking and start checks
12. PASS — Vendor receipt persisted against active segment
13. PASS — Interrupted shift submitted with 42 m and 30 minutes idle
14. PASS — Supervisor cannot confirm out-of-scope quantity
15. PASS — Independent shift return
16. PASS — Return delivered, opened and resolved by linked 40 m correction
17. PASS — Supervisor confirms 40 m correction
18. PASS — Both revisions retained after reload, 40 m counted once
19. PASS — 12 m variation held
20. PASS — sana login / Scope decisions
21. PASS — Independent contract officer rejects detour
22. PASS — ravi login / My work
23. PASS — Expired permit blocks Ravi
24. PASS — Conflict prevents start
25. PASS — banu login / My work
26. PASS — Banu has no access to Vijay assignment
27. PASS — Banu blocked pending technical release and receiving decision
28. PASS — banu denied pause via direct API
29. PASS — nila denied confirm via direct API
30. PASS — arun denied authorise via direct API
31. PASS — vijay denied confirm via direct API
32. PASS — iqbal denied start via direct API
33. PASS — meera denied confirm via direct API
34. PASS — neel denied assign via direct API
35. PASS — Legacy status bypass denied
36. PASS — Anonymous request denied
37. PASS — Cycle rejected
38. PASS — Concurrent pause has one winner
39. PASS — Replay idempotent, altered payload rejected
40. PASS — Resume revalidates access
41. PASS — Offline error and online recovery
42. PASS — No page overflow in shift detail at 1440, 1024, 820, 768, 390, 320 px
43. PASS — Planner sees 40 m confirmed, without certification
44. PASS — Mapped segment selector opens A2 brief
45. PASS — Missing predecessor denied
46. PASS — Planner outside organisation denied
47. PASS — Second mandatory predecessor persisted
48. PASS — Segment hold reaches downstream contractor
49. PASS — Independent A1 unaffected by A2 hold

The common route is /operations/dispatch. Angular uses frontend/src/field/workspace.ts, workspace.html and workspace.css, guarded by siteGuard and the existing session. The normal login is /login. Selected tabs, detail and forms stay within this route. Each page reads GET /api/v1/site. Writes use POST /api/v1/site/commands/{verb}. Inbox read uses POST /api/v1/site/notices/{id}/read.

Role and screenshot|Screen and actions|Tables and authority
---|---|---
[Nila](evidence/nila.png)|Vendor registry, accounts, organisations, projects, activity, enable and suspend|users, access_parties, vendors, contractor_profiles, platform ADMIN and Registry duty
[Arun](evidence/arun.png)|Dispatch, PIN search and [segment view](evidence/map.png), assign, reschedule, link and freeze|projects, work_zones, site_packages, dispatch_items, stage_gates, work_assignments, MANAGE and Planner
[Vijay](evidence/mobile-start.png), [Ravi](evidence/expired-permit.png), [Banu](evidence/blocked-paving.png)|My work, site brief, accept, decline, start, receive, report, pause, resume, propose|project_vendors, plant_units, site_deliveries, crew_shifts, site_milestones, SUBMIT and active own firm
[Meera](evidence/meera.png), [Farah](evidence/farah.png)|Inspection planning for inspector, shift review with return and confirm for supervisor|site_milestones, crew_shifts, REVIEW with separate duties
[Iqbal](evidence/iqbal.png), [Neel](evidence/neel.png)|Budget and approval registers, read-only|projects, site_packages, FINANCE with Accounts or Approver
[Sana](evidence/sana.png)|Change request history, reject or record written authority|scope_changes, MANAGE and Contract officer

The shared event and inbox tables are site_events and site_notices. Access comes from access_grants. Existing screens outside the QA projection have not been reverified. Screenshots refer to the evidence subfolder.

The checkout started at e95201a with local changes. This is an isolated QA implementation. Live starts remain closed. Sprint 05 site code and a spatial migration arrived during the run. The demonstration uses its own segment package and booking data, without an approved live work-order snapshot, issuing-authority permit or full production spatial decision. No production readiness claim follows from these tests.

There is no independent technical release, receiving-party approval, certification, claim or settlement result in this dataset. Zero records at those stages are deliberate. No financial instruction, message or site image was sent externally.
