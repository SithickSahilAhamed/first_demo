# Business rule evidence

InfraPulse · Team DevSpark · 16 December 2026 · Local QA only

| Rule | Task | Screen | API | Persistence | S06 tests | Status | Evidence | Remaining retest |
|---|---|---|---|---|---|---|---|---|
| M10.1 | Sequence and validate links | Work dependencies / Dispatch | link, revise-link, unlink | stage_gates | 01,02 | PARTIALLY IMPLEMENTED | Cycle, dates, two-writer graph | Different scopes and multi-zone graphs |
| M10.2 | Check site entry | My work / Dispatch | start, resume | execution_bindings and reservations | 03–06 | PARTIALLY IMPLEMENTED | First start, denials, SQL races | Full alternative routes and zone policy |
| M10.3 | Explain readiness | Dispatch | check | controlled_history | 07 | PARTIALLY IMPLEMENTED | Saved owner, remedy, versions, correlation | First blocker only |
| M10.4 | Freeze and replan | Dispatch / Reservations | freeze, clear, replan | site_response_tasks, site_notices | 08,09 | PARTIALLY IMPLEMENTED | Transitive hold and active withdrawal | Reversal concurrency, delivery escalation |
| M24.2 | Protect additional scope | Scope changes / Orders | quote, decline, authorise | scope_changes | 10–12 | PARTIALLY IMPLEMENTED | 12 declined and 8 held | Post-clearance split excess against an amended order |
| M11.1 | Shift briefing | Dispatch | GET execution | stage plans, terms, BOQ | 13 | PARTIALLY IMPLEMENTED | Scoped mobile view | Current drawing replacement check |
| M11.2 | Provisional reports | Daily progress | draft, report | crew_shifts | 14 | IMPLEMENTED AND VERIFIED | Draft and interrupted site shift | More than one line per binding excluded |
| M11.3 | Timed interruptions | My work / Dispatch | pause, resume | work_intervals | 15,16 | IMPLEMENTED AND VERIFIED | Midnight and 30 minute pauses, withdrawal | Long running open interval across days |
| M11.4 | Review and correction | Supervisor review | return, correct, confirm | crew_shifts | 17,18 | PARTIALLY IMPLEMENTED | Reopened confirmation and history | Exact excess and revoked signer |

Valid first entry used real approvals and a reserved slot. Legacy PATCH returned 422. A later expired permit, stale assignment, held work and missing receipt could not create a start. See observations.txt and VERIFICATION.md for exact variants and outstanding direct paths.

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.
