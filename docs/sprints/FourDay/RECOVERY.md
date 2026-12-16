# SQL Server and recovery

InfraPulse · 16 December 2026 · Synthetic data only

Windows authentication connected to `.\SQLEXPRESS` and the marked `InfraPulse_S05_Sandbox`. SQL Server 16.0.1220.3. This pass added `20261216093739_FieldAssurance`. It adds the capture_attempts table, an actor/operation/time index, a foreign key and two nullable fields on community_tickets. The migration was applied, rolled back to DeliveryJournal and reapplied before use. Final model drift check was clean. The SQL catalog contained 135 tables and 16 migrations. The check found zero open work intervals.

The copy-only backup was made while one synthetic ₹1,800 instruction was pending. RESTORE VERIFYONLY succeeded. SQL restored a new `InfraPulse_S12_RestoreQA`. DBCC CHECKDB completed without a reported error. Journal comparison covered identifier, revision, kind, quantity, amount and details hash. Original bytes were compared by SHA-256. Operation receipts were compared by operation and result digest. The restore point contained 78 decisions, 12 originals and 1,263 controlled receipts across fixtures.

The restore copy was kept separate. Duplicate settlement and reversal testing ran against the original marked sandbox. Two concurrent requests returned 200 with a single effective credit. Another settlement returned 409. One reversal reopened ₹3,800. A repeated reversal returned 409. This proves source-side idempotence and restored state equality at backup time. Starting an isolated application on the restore copy and replaying the pending instruction there remains open.

Later writes changed the original database. The final integrated project alone contained 63 jobs, 14 stored images, 115 journal decisions and 482 execution receipts. All execution receipts had audit matches. A controlled stop and restart of the field API retained the same job and journal hashes, all 14 original digests, site timestamps, report versions and the latest 20 visible notices. SQL Server itself stayed online. Backup and database contents are excluded from the report package.
