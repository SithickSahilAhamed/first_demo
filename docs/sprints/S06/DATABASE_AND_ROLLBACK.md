# Database and rollback

InfraPulse · Team DevSpark · 16 December 2026 · Local QA only

The verified SQL Express target is `InfraPulse_S05_Sandbox`, SQL Server 16.0.1220.3, marker S05-v1. The current catalog contains 134 tables and 15 EF migrations. Start SQL Server Management Studio with local Windows authentication on `.\SQLEXPRESS`. Select the QA catalog and use read-only queries.

The initial QA history had 12 migrations. The existing SiteVision migration supplied protected photo originals and reviews. `20261216065355_ExecutionLinks` adds execution_bindings and work_intervals, nullable work day, edition, open and closed times on crew_shifts, and related indexes and checks. It preserves old demo rows. The binding references a dispatch item, project, contractor, manager grant, reservation and BOQ line. One reservation can have one binding. A filtered index permits one open interval per execution. The daily (item, work day, edition) index and single-correction reference preserve revision ancestry.

`20261216071443_DeliveryJournal` adds a nullable withdrawal marker to stage_gates, delivery_journal and community_tickets. The journal enforces a unique activity revision, filtered unique operation keys, immutable decisions by SQL trigger, grant and actor links, optional predecessor and photo links, and JSON validity. Public lookup references are hashed. Real photos remain under site_photos with the existing immutable-original rules.

QaFixture.RehearseNew applied each pending addition, rolled back only that new addition and reapplied it in the sandbox before exercising it. The retained rollback output for the last migration is in observations.txt. The earlier migrations were also observed during setup. No rollback occurred after application use. Final EF drift check passed. Never perform a downgrade of the populated sandbox as a rehearsal.

DecisionGuard runs serialized decisions with the SQL grant application lock, revision and proof checks. Site entry also uses existing cell locks and geometry comparisons. Duplicate operation IDs require a matching payload and grant. A forced failure after SaveChanges preserved no start, receipt or audit success. This coarse lock can constrain throughput. A controlled restore, database-engine restart and disaster-recovery signoff were not performed.

```sql
SELECT MigrationId FROM __EFMigrationsHistory ORDER BY MigrationId
SELECT COUNT(*) AS OpenIntervals FROM work_intervals WHERE StopAt IS NULL
SELECT Kind,COUNT(*) AS Entries FROM delivery_journal GROUP BY Kind
```

Evidence is under `qa-evidence/s06/day1/` from the project or archive root. Earlier standalone demo notes are kept separately in the working tree.
