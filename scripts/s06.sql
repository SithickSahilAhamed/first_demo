SET NOCOUNT ON;
IF DB_NAME() NOT LIKE 'InfraPulse[_]S06[_]Demo[_]%' OR NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name='InfraPulseFixture' AND value='S06-demo-v1') THROW 51000,'Not a demo',1;
SELECT DB_NAME() AS Catalog, SERVERPROPERTY('ProductMajorVersion') AS SqlMajor;
SELECT 'organisations' metric,COUNT(*) total FROM access_parties WHERE Kind='AUTHORITY'
UNION ALL SELECT 'departments',COUNT(*) FROM access_parties WHERE Kind='DEPARTMENT'
UNION ALL SELECT 'projects',COUNT(*) FROM projects
UNION ALL SELECT 'users',COUNT(*) FROM users
UNION ALL SELECT 'vendors',COUNT(*) FROM vendors
UNION ALL SELECT 'zones',COUNT(*) FROM work_zones
UNION ALL SELECT 'equipment',COUNT(*) FROM plant_units
UNION ALL SELECT 'material deliveries',COUNT(*) FROM site_deliveries
UNION ALL SELECT 'workers',COUNT(*) FROM workers
UNION ALL SELECT 'packages',COUNT(*) FROM site_packages
UNION ALL SELECT 'assignments',COUNT(*) FROM work_assignments
UNION ALL SELECT 'dependencies',COUNT(*) FROM stage_gates
UNION ALL SELECT 'milestones',COUNT(*) FROM site_milestones
UNION ALL SELECT 'shift submissions',COUNT(*) FROM crew_shifts
UNION ALL SELECT 'returned',COUNT(*) FROM crew_shifts WHERE State='Returned'
UNION ALL SELECT 'confirmed',COUNT(*) FROM crew_shifts WHERE State='Confirmed'
UNION ALL SELECT 'notifications',COUNT(*) FROM site_notices
UNION ALL SELECT 'audit events',COUNT(*) FROM site_events
UNION ALL SELECT 'scope changes',COUNT(*) FROM scope_changes
UNION ALL SELECT 'evidence',COUNT(*) FROM work_evidence
UNION ALL SELECT 'inspection reviews',COUNT(*) FROM human_inspection_reviews
UNION ALL SELECT 'measurements',COUNT(*) FROM physical_measurements
UNION ALL SELECT 'payment requests',COUNT(*) FROM vendor_payment_requests
UNION ALL SELECT 'transactions',COUNT(*) FROM financial_transactions;
SELECT 'assignment mismatch' violation,COUNT(*) failures FROM work_assignments a
LEFT JOIN dispatch_items d ON d.AssignmentId=a.id LEFT JOIN site_packages p ON p.Id=d.PackageId
LEFT JOIN work_zones z ON z.id=d.ZoneId
WHERE d.Id IS NULL OR z.project_id<>a.project_id OR d.ZoneId<>a.work_zone_id OR p.ProjectId<>a.project_id OR p.VendorId<>a.vendor_id
UNION ALL SELECT 'invalid receipt',COUNT(*) FROM site_deliveries r JOIN dispatch_items d ON d.Id=r.ItemId WHERE d.Started IS NULL OR d.Started>r.Received OR d.AcceptedBy<>r.ReceiverId OR r.Quantity<=0
UNION ALL SELECT 'invalid edge',COUNT(*) FROM stage_gates g JOIN dispatch_items a ON a.Id=g.PriorId JOIN dispatch_items b ON b.Id=g.ItemId WHERE a.ZoneId<>b.ZoneId OR a.Until>b.[From] OR b.Started IS NOT NULL
UNION ALL SELECT 'shift sequence',COUNT(*) FROM crew_shifts s JOIN dispatch_items d ON d.Id=s.ItemId WHERE d.Started IS NULL OR s.At<d.Started OR s.Reviewed<s.At OR s.SupervisorId=s.AuthorId OR s.At>SYSDATETIMEOFFSET()
UNION ALL SELECT 'bad correction',COUNT(*) FROM crew_shifts s JOIN crew_shifts p ON p.Id=s.CorrectsId WHERE s.ItemId<>p.ItemId OR s.At<p.Reviewed OR p.State<>'Returned'
UNION ALL SELECT 'wrong event grant',COUNT(*) FROM site_events e JOIN access_grants a ON a.Id=e.GrantId WHERE a.UserId<>e.ActorId OR e.At<a.ValidFrom OR e.At>=a.ValidTo
UNION ALL SELECT 'bad start',COUNT(*) FROM dispatch_items WHERE Started IS NOT NULL AND (AcceptedBy IS NULL OR Started<PermitFrom OR Started>=PermitUntil OR Started<[From] OR Started>=Until OR Booking IS NULL OR Conflict IS NOT NULL)
UNION ALL SELECT 'duplicate notice',COUNT(*) FROM (SELECT EventId,RecipientId FROM site_notices GROUP BY EventId,RecipientId HAVING COUNT(*)>1) q
UNION ALL SELECT 'over scope',COUNT(*) FROM (SELECT s.ItemId FROM crew_shifts s JOIN dispatch_items d ON d.Id=s.ItemId WHERE s.State='Confirmed' GROUP BY s.ItemId HAVING SUM(s.Quantity)>MAX(d.Quantity)) q;
SELECT p.project_code,p.budget,SUM(k.Amount) allocated,p.budget-SUM(k.Amount) unallocated FROM projects p JOIN site_packages k ON k.ProjectId=p.id WHERE p.id='P00' GROUP BY p.project_code,p.budget;
SELECT ItemId,Quantity,State,AuthorId,SupervisorId,IdleMinutes FROM crew_shifts WHERE ItemId='P01-A1-0' ORDER BY At;
SELECT ActorId,Action,Version,Status FROM site_events WHERE Subject='P01-A1-0' ORDER BY Id;
SELECT role,COUNT(*) accounts FROM users GROUP BY role;
DBCC CHECKCONSTRAINTS WITH ALL_CONSTRAINTS,NO_INFOMSGS;
