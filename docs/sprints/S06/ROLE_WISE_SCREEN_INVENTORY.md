# Role and screen inventory

InfraPulse · Team DevSpark · 16 December 2026 · Local QA only

| Role | Screen | Permitted operation | Control or gap | Status | Evidence |
|---|---|---|---|---|---|
| Responsible manager | /work-allocation, /operations/execution | Allocate, hold and replan scoped work | Manager start refused 403 | IMPLEMENTED AND VERIFIED | Check, Checks |
| Planner | /work-dependencies and Dispatch | Link predecessor and reserve | Cycle, missing, duplicate and late rejected | IMPLEMENTED AND VERIFIED | Profile, Spatial |
| Assigned contractor | /my-work, assignment detail, Dispatch | Accept, report, correct, submit | No self-confirmation. No other vendor originals. | IMPLEMENTED AND VERIFIED | Race, Browser, Chain |
| Other contractor | /my-work and Dispatch | See own tasks and release requirement | Other assignment start returned 404 | IMPLEMENTED AND VERIFIED | Check, Tour2 |
| Lead | /operations/execution and permits | Return, confirm and assess occupancy | Start refused 403 | IMPLEMENTED AND VERIFIED | Race, Boundary |
| Contract officer | Scope decisions and /operations/delivery | Decline or record written reference | Old revision 409 and verbal 422 | PARTIALLY IMPLEMENTED | Profile |
| Engineer and reviewer | /operations/delivery | Independent exception, test result and verification | Wrong batch and self approval refused | PARTIALLY IMPLEMENTED | Chain |
| Receiver | /operations/delivery | Object or accept against a verified predecessor | Missing second acceptance prevents work | PARTIALLY IMPLEMENTED | Proof, Active |
| Finance and issuer | /operations/delivery | Prepare, authorise and reconcile simulation | Duplicate credit and early retention refused | PARTIALLY IMPLEMENTED | Portfolio, Checks |
| Support | /operations/parties | Manage access through existing grants | Fresh administrator denial matrix outstanding | IMPLEMENTED BUT UNVERIFIED | Earlier sprint evidence |
| Public | /community | Approved notice and status-only tracking | Outside point refused | IMPLEMENTED AND VERIFIED | Proof, Portfolio |

The project menu, login, assignment detail aliases and original tables retain their prior hierarchy. Work zones and vendor cards link into the same site summary. The integrated execution board uses /api/v1/execution. Delivery uses /api/v1/delivery. The saved report screens use the same Register, form and challenge dialog. The separate QA demo has its own /operations/dispatch route. Some scoped staff need the direct register URL. Browser visibility of a menu entry alone was never counted as authorisation.

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.
