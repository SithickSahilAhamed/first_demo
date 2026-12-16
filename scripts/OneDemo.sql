-- Called inside the API's serializable transaction after the EF migrations.
-- The input is the marked, synthetic S05 fixture. Never copy login secrets,
-- sessions, historical audit chains or unrelated operational records.
SET XACT_ABORT ON;
IF DB_NAME() <> N'InfraPulse_OneDemo' OR @@TRANCOUNT=0
   OR NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name='InfraPulseFixture' AND value='OneDemo-v1')
   OR NOT EXISTS (SELECT 1 FROM InfraPulse_S05_Sandbox.sys.extended_properties WHERE class=0 AND name='InfraPulseFixture' AND value='S05-v1')
   OR EXISTS (SELECT 1 FROM dbo.users) OR EXISTS (SELECT 1 FROM dbo.projects)
   THROW 51001, 'Expected an empty marked demo and the local synthetic QA fixture.', 1;

DECLARE @project nvarchar(40)=@run+'a', @vendor nvarchar(40)=@run+'av',
        @buyer nvarchar(40)=@run+'aorg', @company nvarchar(40)=@run+'aprime',
        @assignment nvarchar(64), @item nvarchar(64), @booking nvarchar(64), @order nvarchar(64),
        @package nvarchar(64), @zone nvarchar(64), @extent nvarchar(64), @source nvarchar(64),
        @permit nvarchar(64);
SELECT @assignment=a.id,@item=d.Id,@booking=r.Id,@order=o.Id,@package=o.PackageId,
       @zone=a.work_zone_id,@extent=o.ExtentId,@source=o.SourceId
FROM InfraPulse_S05_Sandbox.dbo.work_assignments a
JOIN InfraPulse_S05_Sandbox.dbo.dispatch_items d ON d.AssignmentId=a.id
JOIN InfraPulse_S05_Sandbox.dbo.execution_bindings b ON b.Id=d.Id
JOIN InfraPulse_S05_Sandbox.dbo.reservations r ON r.Id=b.BookingId
JOIN InfraPulse_S05_Sandbox.dbo.work_orders o ON o.Id=r.OrderId
WHERE a.project_id=@project AND a.vendor_id=@vendor AND a.status='ASSIGNED'
  AND a.assignment_code='WA-5c56836b593a' AND o.Status='ACCEPTED' AND o.Code='EARTH'
  AND r.Status='RESERVED' AND d.Quantity=120 AND d.Hold IS NULL
  AND NOT EXISTS (SELECT 1 FROM InfraPulse_S05_Sandbox.dbo.stage_gates g WHERE g.ItemId=d.Id AND g.Withdrawn=0);
IF @@ROWCOUNT<>1 THROW 51002, 'Expected the original unstarted trenching shift.', 1;
SELECT @permit=p.Id FROM InfraPulse_S05_Sandbox.dbo.site_permits p
JOIN InfraPulse_S05_Sandbox.dbo.permit_scopes s ON s.PermitId=p.Id
JOIN InfraPulse_S05_Sandbox.dbo.reservations r ON r.OrderId=s.OrderId AND r.Id=@booking
WHERE s.OrderId=@order AND p.Status='VERIFIED' AND p.VendorId=@vendor
  AND p.[Start]<=r.[Start] AND p.[End]>=r.[End] AND p.Kind='ROAD';
IF @@ROWCOUNT<>1 THROW 51003, 'Expected a single current road permit.', 1;

-- One sign-in per duty. The other identities are required authors of the linked documents.
DECLARE @names TABLE (alias nvarchar(40) PRIMARY KEY, title nvarchar(80));
INSERT @names VALUES
 ('managera','Project manager'),('vendora','Trenching contractor'),('leada','Site supervisor'),
 ('engineera','Field engineer'),('reviewera','Quality reviewer'),('sponsora','Finance officer'),
 ('issuera','Contract officer'),('plannera','Work planner'),('roada','Road authority'),
 ('utilitya','Utility authority'),('coordinatora','Permit coordinator'),('verifiera','Permit verifier'),
 ('authora','Agreement author'),('tendera','Tender officer');
INSERT dbo.users (id,full_name,email,password_hash,role,status,email_verified,created_at,updated_at)
SELECT u.id,COALESCE(n.title,'Demo administrator'),u.email,@hash,u.role,u.status,u.email_verified,u.created_at,u.updated_at
FROM InfraPulse_S05_Sandbox.dbo.users u LEFT JOIN @names n ON u.id='s01-'+@run+n.alias
WHERE u.id='s01-admin' OR (n.alias IS NOT NULL AND u.email=@run+n.alias+'@example.invalid');

-- Both sides use the same EF migration history. Refuse differences before copying any row sets.
IF EXISTS (SELECT MigrationId FROM dbo.__EFMigrationsHistory EXCEPT SELECT MigrationId FROM InfraPulse_S05_Sandbox.dbo.__EFMigrationsHistory)
OR EXISTS (SELECT MigrationId FROM InfraPulse_S05_Sandbox.dbo.__EFMigrationsHistory EXCEPT SELECT MigrationId FROM dbo.__EFMigrationsHistory)
    THROW 51004, 'Schema versions differ.', 1;
INSERT dbo.projects SELECT * FROM InfraPulse_S05_Sandbox.dbo.projects
WHERE id=@project;
INSERT dbo.vendors SELECT * FROM InfraPulse_S05_Sandbox.dbo.vendors
WHERE id=@vendor;
INSERT dbo.project_vendors SELECT * FROM InfraPulse_S05_Sandbox.dbo.project_vendors
WHERE project_id=@project AND vendor_id=@vendor;
INSERT dbo.access_parties SELECT * FROM InfraPulse_S05_Sandbox.dbo.access_parties
WHERE Id IN (@buyer,@company);
INSERT dbo.access_grants SELECT * FROM InfraPulse_S05_Sandbox.dbo.access_grants
WHERE ProjectId=@project AND UserId IN (SELECT id FROM dbo.users) AND PartyId IN (@buyer,@company);
INSERT dbo.party_qualifications SELECT * FROM InfraPulse_S05_Sandbox.dbo.party_qualifications
WHERE PartyId=@company AND ProjectId=@project;
INSERT dbo.party_memberships SELECT * FROM InfraPulse_S05_Sandbox.dbo.party_memberships
WHERE QualificationId IN (SELECT Id FROM dbo.party_qualifications);
INSERT dbo.work_zones SELECT * FROM InfraPulse_S05_Sandbox.dbo.work_zones
WHERE id=@zone;
INSERT dbo.corridors SELECT * FROM InfraPulse_S05_Sandbox.dbo.corridors
WHERE Id IN (SELECT CorridorId FROM InfraPulse_S05_Sandbox.dbo.project_packages WHERE Id=@package);
INSERT dbo.funding_programmes SELECT * FROM InfraPulse_S05_Sandbox.dbo.funding_programmes
WHERE ProjectId=@project;
INSERT dbo.project_packages SELECT * FROM InfraPulse_S05_Sandbox.dbo.project_packages
WHERE Id=@package;
INSERT dbo.measured_stages SELECT * FROM InfraPulse_S05_Sandbox.dbo.measured_stages
WHERE PackageId=@package;
INSERT dbo.extent_revisions SELECT * FROM InfraPulse_S05_Sandbox.dbo.extent_revisions
WHERE Id=@extent;
INSERT dbo.extent_segments SELECT * FROM InfraPulse_S05_Sandbox.dbo.extent_segments
WHERE ExtentId=@extent;
INSERT dbo.map_signatures SELECT * FROM InfraPulse_S05_Sandbox.dbo.map_signatures
WHERE ExtentId=@extent;
INSERT dbo.conflict_features SELECT * FROM InfraPulse_S05_Sandbox.dbo.conflict_features
WHERE ExtentId=@extent;
INSERT dbo.tender_revisions SELECT * FROM InfraPulse_S05_Sandbox.dbo.tender_revisions
WHERE PackageId=@package;
INSERT dbo.tender_pins SELECT * FROM InfraPulse_S05_Sandbox.dbo.tender_pins
WHERE TenderId IN (SELECT Id FROM dbo.tender_revisions);
INSERT dbo.award_records SELECT * FROM InfraPulse_S05_Sandbox.dbo.award_records
WHERE PackageId=@package;
INSERT dbo.vendor_agreements SELECT * FROM InfraPulse_S05_Sandbox.dbo.vendor_agreements
WHERE id IN (SELECT AgreementId FROM InfraPulse_S05_Sandbox.dbo.term_sources WHERE Id=@source);
INSERT dbo.vendor_agreement_versions SELECT * FROM InfraPulse_S05_Sandbox.dbo.vendor_agreement_versions
WHERE agreement_id IN (SELECT id FROM dbo.vendor_agreements);
INSERT dbo.project_contracts SELECT * FROM InfraPulse_S05_Sandbox.dbo.project_contracts
WHERE id IN (SELECT contract_id FROM InfraPulse_S05_Sandbox.dbo.contract_documents WHERE id IN (SELECT DocumentId FROM InfraPulse_S05_Sandbox.dbo.term_sources WHERE Id=@source));
INSERT dbo.contract_documents SELECT * FROM InfraPulse_S05_Sandbox.dbo.contract_documents
WHERE contract_id IN (SELECT id FROM dbo.project_contracts);
INSERT dbo.term_sources SELECT * FROM InfraPulse_S05_Sandbox.dbo.term_sources
WHERE Id=@source;
INSERT dbo.term_clauses SELECT * FROM InfraPulse_S05_Sandbox.dbo.term_clauses
WHERE SourceId=@source;
INSERT dbo.clause_reviews SELECT * FROM InfraPulse_S05_Sandbox.dbo.clause_reviews
WHERE SourceId=@source;
INSERT dbo.budget_entries SELECT * FROM InfraPulse_S05_Sandbox.dbo.budget_entries
WHERE PackageId=@package;
INSERT dbo.work_orders SELECT * FROM InfraPulse_S05_Sandbox.dbo.work_orders
WHERE Id=@order;
INSERT dbo.boq_lines SELECT * FROM InfraPulse_S05_Sandbox.dbo.boq_lines
WHERE OrderId=@order;
INSERT dbo.order_replies SELECT * FROM InfraPulse_S05_Sandbox.dbo.order_replies
WHERE OrderId=@order;
INSERT dbo.plan_approvals SELECT * FROM InfraPulse_S05_Sandbox.dbo.plan_approvals
WHERE OrderId=@order;
INSERT dbo.order_milestones SELECT * FROM InfraPulse_S05_Sandbox.dbo.order_milestones
WHERE OrderId=@order;
INSERT dbo.stage_plans SELECT * FROM InfraPulse_S05_Sandbox.dbo.stage_plans
WHERE OrderId=@order;
INSERT dbo.permit_policies SELECT * FROM InfraPulse_S05_Sandbox.dbo.permit_policies
WHERE OrderId=@order;
INSERT dbo.reservations SELECT * FROM InfraPulse_S05_Sandbox.dbo.reservations
WHERE Id=@booking;
INSERT dbo.reservation_cells SELECT * FROM InfraPulse_S05_Sandbox.dbo.reservation_cells
WHERE BookingId=@booking;
INSERT dbo.occupancy_events SELECT * FROM InfraPulse_S05_Sandbox.dbo.occupancy_events
WHERE BookingId=@booking;
INSERT dbo.work_assignments SELECT * FROM InfraPulse_S05_Sandbox.dbo.work_assignments
WHERE id=@assignment;
INSERT dbo.site_packages SELECT * FROM InfraPulse_S05_Sandbox.dbo.site_packages
WHERE Id IN (SELECT PackageId FROM InfraPulse_S05_Sandbox.dbo.dispatch_items WHERE Id=@item);
INSERT dbo.dispatch_items SELECT * FROM InfraPulse_S05_Sandbox.dbo.dispatch_items
WHERE Id=@item;
INSERT dbo.execution_bindings SELECT * FROM InfraPulse_S05_Sandbox.dbo.execution_bindings
WHERE Id=@item;

-- The earlier withdrawn edition belongs to the same permit and is required by its foreign key.
DECLARE @previous nvarchar(64)=(SELECT PreviousId FROM InfraPulse_S05_Sandbox.dbo.site_permits WHERE Id=@permit);
INSERT dbo.permit_documents SELECT * FROM InfraPulse_S05_Sandbox.dbo.permit_documents
WHERE Id IN (SELECT DocumentId FROM InfraPulse_S05_Sandbox.dbo.site_permits WHERE Id IN (@permit,@previous));
INSERT dbo.site_permits SELECT * FROM InfraPulse_S05_Sandbox.dbo.site_permits WHERE Id IN (@previous,@permit);
INSERT dbo.permit_scopes SELECT * FROM InfraPulse_S05_Sandbox.dbo.permit_scopes WHERE PermitId IN (@previous,@permit);

-- Descriptive labels in this example only. Keep signed source files and review decisions intact.
UPDATE dbo.projects SET project_code='CHN-001',project_name='Chennai Underground Fibre',
    description='Install 120 m of underground fibre duct in George Town.',client_name='Chennai Fibre Network',
    district='Chennai',state='Tamil Nadu',region='Chennai' WHERE id=@project;
UPDATE dbo.vendors SET company_name='Marina Civil Works',vendor_code='MCW-01',contact_person='Site coordinator',
    city='Chennai',district='Chennai',state='Tamil Nadu',pincode='600001' WHERE id=@vendor;
UPDATE dbo.access_parties SET Name=CASE WHEN Id=@buyer THEN 'Chennai Fibre Network' ELSE 'Marina Civil Works' END;
UPDATE dbo.work_zones SET zone_name='George Town',zone_code='GT-01',locality='George Town',district='Chennai',state='Tamil Nadu' WHERE id=@zone;
UPDATE dbo.work_assignments SET assignment_code='WA-001',title='Trench for fibre duct',
    description='120 m of trenching in George Town',instructions='Review the site permit and confirm access with the supervisor before starting.' WHERE id=@assignment;
UPDATE dbo.execution_bindings SET LastReason='Assigned to Marina Civil Works' WHERE Id=@item;
UPDATE dbo.reservations SET Reason='Trenching for the fibre duct' WHERE Id=@booking;
-- Local demo grants are independent of the short-lived test suite. No production accounts.
UPDATE dbo.access_grants SET ValidTo=DATEADD(day,90,SYSUTCDATETIME()) WHERE ProjectId=@project;
UPDATE dbo.party_qualifications SET ValidTo=DATEADD(day,90,SYSUTCDATETIME()) WHERE ProjectId=@project;
UPDATE dbo.party_memberships SET ExpiresAt=DATEADD(day,90,SYSUTCDATETIME());
IF (SELECT COUNT(*) FROM dbo.projects)<>1 OR (SELECT COUNT(*) FROM dbo.vendors)<>1
   OR (SELECT COUNT(*) FROM dbo.work_zones)<>1 OR (SELECT COUNT(*) FROM dbo.work_assignments)<>1
   OR (SELECT COUNT(*) FROM dbo.work_orders)<>1 OR (SELECT COUNT(*) FROM dbo.reservations)<>1
   OR (SELECT COUNT(*) FROM dbo.execution_bindings)<>1 OR (SELECT COUNT(*) FROM dbo.boq_lines)<>1
   OR (SELECT COUNT(*) FROM dbo.access_grants WHERE Status='ACTIVE')<>14
   THROW 51005, 'Incomplete single-example dataset.', 1;
INSERT dbo.system_metadata ([key],value) VALUES ('OneDemo-v1',@run);
