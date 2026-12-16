# Workspace inventory

InfraPulse-Migrated • Sprint 06 • 15 December 2026 • Isolated demonstration on SQL Server 2022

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

Role|Existing surface|New, fixed or verified here|Still missing or deferred
---|---|---|---
Platform administrator|Users, parties, vendors, project registry, audit|Nila enabled a verified firm with recorded authority. Added organisation and user lists, registry counts, suspension hold and history export.|Registration proof, role editing, onboarding, account changes, suspension and export retests, complete platform health
Project manager|Projects, extents, packages, work orders, assignment detail|Arun assigned work, followed progress, linked a predecessor and held a segment. Fixed command routing for the rehearsal. Added map selector and booking edits.|Tie changes to issued order and live permit services, validated hold release, detailed risk and cost reports
Vendor|My Work, evidence, corrective actions, workers|Vijay accepted and started work, entered delivery and shift, corrected a return, requested variation and resumed. Ravi and Banu received blocked reasons.|Full workforce allocation, supporting files, GPS history, handover and claims
Field engineer|Quality inspection, human review, corrective actions|Meera sees planned checks. Farah has a separate supervisor grant and returned a discrepancy. Review does not certify work.|Evidence revisions, signed laboratory checks, independent technical decision and review timers
Finance officer|Milestones, payment requests and simulation modules|Iqbal and Neel see scoped budget and allocation with distinct account duties. No payment endpoint is enabled in the demo.|Certified quantities, duplicate screening, retention, independent authorisation, disputes and reconciliation
