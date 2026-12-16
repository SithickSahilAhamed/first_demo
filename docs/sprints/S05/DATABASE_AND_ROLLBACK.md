# Sprint 05 database and rollback

15 December 2026. InfraPulse-Migrated. Isolated synthetic QA only.

## SQL Server 2022 Express

PASS. Local Windows authentication against .\SQLEXPRESS, isolated InfraPulse_S05_Sandbox, engine 16.0.1220.3. sys.tables, sys.columns, sys.indexes, sys.foreign_keys and __EFMigrationsHistory were queried directly. 12 migrations recorded. Index counts include primary keys.

| Table | Columns | Indexes | Foreign keys |
|---|---:|---:|---:|
| reservations | 28 | 12 | 10 |
| reservation_cells | 5 | 3 | 1 |
| occupancy_events | 10 | 3 | 2 |
| reservation_notices | 7 | 3 | 2 |
| permit_policies | 11 | 6 | 5 |
| site_permits | 26 | 11 | 9 |
| permit_documents | 7 | 2 | 0 |
| permit_scopes | 9 | 5 | 4 |
| permit_uses | 6 | 3 | 2 |
| emergency_events | 17 | 6 | 5 |
| site_response_tasks | 15 | 5 | 4 |

backend/SiteModel.cs defines references to accepted work, parties, zones, maps, segments and users. The document is referenced by the permit. Composite uniqueness covers cell and booking, event edition, response trigger, reference edition, source digest, use and notice. Check constraints protect intervals and statuses. Revision is an EF concurrency token. Existing controlled_history and grant event identities handle replay.

## Rehearsal and recovery

The first setup stopped on a newly present FieldResources migration. The guarded baseline was aligned to 20261215051608_FieldResources. The new backend/Migrations/20261215051702_SpatialAccess.cs, its Designer.cs and InfraDbModelSnapshot.cs were then exercised through the QA rehearsal. PASS Up, Down to the predecessor and reapplication before seeding, then fixture installation. EF has-pending-model-changes returned no changes. The predecessor migrations belonged to this working tree. No later feature was enabled.

Down removes the eleven tables and their contents. Never run Down on the populated fixture, shared QA or primary data. For a deployment decision first stop writes, obtain an authorised backup and prove restore. Use a forward correction or a tested restore for populated data. No production recovery exercise or SQL instance restart was attempted.

## Locking

DecisionGuard holds the existing transaction-owned command lock at SERIALIZABLE isolation. SpatialDecision.Lock acquires sorted transaction-owned exclusive SQL application locks on the union of old and proposed resources. Its namespace includes buffered cell envelopes, zone parents and hashed shared feature identities across authorities. A query joining reservation_cells to bookings from different projects found one common feature key. Candidates are then checked with SQL geography, policy and half-open time intervals. Pending physical occupation remains a candidate after nominal end. The existing global lock also serialises independent writes, limiting throughput. The tests demonstrate integrity of the combined strategy, not scalability of the spatial locks alone.

An overlay in SQL returned a zero-area LineString on an exactly coincident segment edge. Coverage now requires both NetTopologySuite polygon coverage and zero geography area outside. No positive distance tolerance was introduced. A QA-only metric test varies the detached buffer on existing approved geometry without saving a policy change.

## Post-browser SQL inventory

After the final browser actions and process restart the sandbox contained 158 reservation records (140 reserved, 14 released, three cancelled and one replaced), 602 key rows, 28 permit versions, 301 controlled reservation or permit receipts and 217 system reconciliation audit entries. SQL found zero overlapping reserved pairs with the same order or matching nonempty shared feature list. The separate per-trial checks cover actual competing and independent sites. A historical reservation retains its state for the timeline. A past unoccupied interval cannot authorise a start.

The task counts were 11 withdrawal, one expiry, one overrun, one emergency and 104 predecessor tasks. Independent worker invocations and the final API restart did not duplicate physical releases. These counts include isolated test history, failed fixture setup retries where a distinct valid command had committed, plus subsequent browser actions.
