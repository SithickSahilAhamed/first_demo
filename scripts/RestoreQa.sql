-- Local QA only. Use sqlcmd with -b, Windows authentication and the marked S05 sandbox.
SET NOCOUNT ON;
IF DB_NAME()<>N'InfraPulse_S05_Sandbox' OR CONVERT(nvarchar(128),SERVERPROPERTY('InstanceName'))<>N'SQLEXPRESS'
 OR CONVERT(nvarchar(128),SERVERPROPERTY('MachineName'))<>HOST_NAME()
 OR SERVERPROPERTY('ProductMajorVersion')<>'16'
 OR NOT EXISTS(SELECT 1 FROM sys.extended_properties WHERE name=N'InfraPulseFixture' AND value=N'S05-v1')
 OR DB_ID(N'InfraPulse_S12_RestoreQA') IS NOT NULL THROW 51000,'Wrong instance or existing restore target',1;
DECLARE @file nvarchar(4000)=CONVERT(nvarchar(3700),SERVERPROPERTY('InstanceDefaultBackupPath'))+N'\InfraPulse_S12_'+CONVERT(nvarchar(36),NEWID())+N'.bak',
 @mdf nvarchar(4000)=CONVERT(nvarchar(3700),SERVERPROPERTY('InstanceDefaultDataPath'))+N'\InfraPulse_S12_RestoreQA.mdf',
 @ldf nvarchar(4000)=CONVERT(nvarchar(3700),SERVERPROPERTY('InstanceDefaultLogPath'))+N'\InfraPulse_S12_RestoreQA_log.ldf';
IF @file IS NULL OR @mdf IS NULL OR @ldf IS NULL THROW 51001,'Missing default SQL path',1;
IF NOT EXISTS(SELECT 1 FROM delivery_journal p WHERE p.Kind='PENDING' AND NOT EXISTS(
 SELECT 1 FROM delivery_journal c WHERE c.ItemId=p.ItemId AND c.Reference=p.Reference AND c.Kind='SETTLE')) THROW 51002,'A pending rehearsal is required',1;
BACKUP DATABASE [InfraPulse_S05_Sandbox] TO DISK=@file WITH COPY_ONLY,CHECKSUM;
RESTORE VERIFYONLY FROM DISK=@file WITH CHECKSUM;
RESTORE DATABASE [InfraPulse_S12_RestoreQA] FROM DISK=@file WITH RECOVERY,CHECKSUM,
 MOVE N'InfraPulse_S05_Sandbox' TO @mdf,MOVE N'InfraPulse_S05_Sandbox_log' TO @ldf;
PRINT 'PASS copy-only backup, verification and new SQL restore';
GO
DBCC CHECKDB(N'InfraPulse_S12_RestoreQA') WITH NO_INFOMSGS;
IF EXISTS(SELECT Id,ItemId,Revision,Kind,Amount,Quantity,HASHBYTES('SHA2_256',Details) FROM dbo.delivery_journal EXCEPT
 SELECT Id,ItemId,Revision,Kind,Amount,Quantity,HASHBYTES('SHA2_256',Details) FROM InfraPulse_S12_RestoreQA.dbo.delivery_journal)
 OR (SELECT COUNT(*) FROM delivery_journal)<>(SELECT COUNT(*) FROM InfraPulse_S12_RestoreQA.dbo.delivery_journal)
 OR EXISTS(SELECT Id,Revision,HASHBYTES('SHA2_256',Original) FROM site_photos EXCEPT
 SELECT Id,Revision,HASHBYTES('SHA2_256',Original) FROM InfraPulse_S12_RestoreQA.dbo.site_photos)
 OR (SELECT COUNT(*) FROM site_photos)<>(SELECT COUNT(*) FROM InfraPulse_S12_RestoreQA.dbo.site_photos)
 OR EXISTS(SELECT Operation,HASHBYTES('SHA2_256',Result) FROM controlled_history EXCEPT
 SELECT Operation,HASHBYTES('SHA2_256',Result) FROM InfraPulse_S12_RestoreQA.dbo.controlled_history)
 THROW 51003,'Restore mismatch',1;
SELECT COUNT(*) AS Decisions,(SELECT COUNT(*) FROM InfraPulse_S12_RestoreQA.dbo.site_photos) AS Originals,
(SELECT COUNT(*) FROM InfraPulse_S12_RestoreQA.dbo.controlled_history) AS Receipts FROM InfraPulse_S12_RestoreQA.dbo.delivery_journal;
PRINT 'PASS restored journal revisions and amounts, original file digests and command receipts';