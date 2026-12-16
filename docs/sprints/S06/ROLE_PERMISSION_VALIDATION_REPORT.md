# Permission validation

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

Checks use scoped delegations on the server and isolated user sessions. A revoked lead attempting the same exact confirmation, expiry of every signer, support overrides and formal segregation of all finance duties still need dedicated trials. No authority is inferred solely from navigation visibility.

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.
