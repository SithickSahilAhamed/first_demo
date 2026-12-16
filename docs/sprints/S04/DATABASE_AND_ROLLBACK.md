# Sprint 04 database and rollback

15 December 2026 • InfraPulse-Migrated • authorised synthetic QA only.

PASS on the marked local SQL Server 2022 database. Release build 0 errors and warnings. dotnet InfraPulse.dll --dry-run verified the QA target. --rehearse-new exited 0, applied 20261215044310_ReviewedOrders, reverted to 20261214170806_CapitalNoticeExtents then reapplied before S04 test rows. Down removes the new tables and their data. Never use it on an occupied database.

First live run on isolated synthetic records passed journal and audit rollback. A preliminary application restart comparison failed and requires an independent persisted-record comparison.

## Live schema inspection

Guarded sqlcmd queries found the ninth migration and the following structure on SQL Server 16.0.1220.3. Each table has a primary key and an EF revision concurrency token. Index counts below include the primary key and unique indexes only.

| Table | Foreign keys | Unique indexes | Checks | Business key or link |
|---|---:|---:|---:|---|
| term_sources | 12 | 4 | 1 | Award and edition, document, agreement version |
| term_clauses | 1 | 2 | 1 | Source and UTF-16 range |
| clause_reviews | 4 | 2 | 0 | Source and decision revision |
| impact_holds | 3 | 2 | 0 | Review, order, kind, target |
| work_orders | 13 | 3 | 1 | Project, code, edition and unique non-null predecessor |
| boq_lines | 3 | 2 | 1 | Order and reference |
| stage_plans | 3 | 2 | 1 | Order and sequence |
| plan_approvals | 3 | 2 | 0 | One per order |
| order_links | 2 | 2 | 0 | Order and assignment |
| order_milestones | 3 | 2 | 0 | Order and funded stage |
| order_replies | 3 | 2 | 0 | Order and response revision |
| specialist_scopes | 6 | 2 | 1 | Order, specialist and segment |

Quantity and tolerance are decimal(19,6). Rates and amounts are decimal(19,4). Project and vendor indexes support the filtered parent queries. No disabled or untrusted foreign keys or checks. The source-to-document and agreement-version orphan query returned zero. Migration Up creates new tables and indexes only. No changes to earlier migrations. Source and drawing hashes were checked after supersession, and the earlier approval survived. No byte-for-byte comparison of all pre-S04 rows was performed.

## Recovery

The guard in Bootstrap.Target precedes the QA commands. The one-time rehearsal ran only with one pending migration and no S04 business data. Do not repeat it on this populated database. The regular regression uses an explicit transaction to insert a synthetic journal row and its audit event, observes both, rolls back, clears tracking and confirms neither persists. This tests the shared writer. For a populated deployment, retain the records, take a verified backup and use a reviewed forward correction or restore in isolation. A SQL Server service restart and full backup restore were not attempted.

## Final isolated run

PASS for 18 term sources, 14 clause reviews, 4 orders, 4 lines, 4 plans, 4 signatures, 7 reconfirmed holds, 7 replies and 77 command receipts matched to audit events. Two commitments cover two distinct accepted orders. The separate withdrawn award did not issue. The HTTP revision chain retained one INR 240,000 commitment before the UI created its independent order.

The ordered SQL digest printed by backend/Scenario04.cs was identical on both sides of the API, FastAPI and browser restart.

    05d2ba519be5037b4fe13ab7b9aabf44256b3e6938058f238bf4bb9779e0d7aa

The earlier provisional restart failure is superseded by this run. SQL Server stayed online. This is application restart evidence only.
