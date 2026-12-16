SET NOCOUNT ON;
IF DB_NAME() NOT LIKE 'InfraPulse[_]S06[_]Demo[_]%' OR NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name='InfraPulseFixture' AND value='S06-demo-v1') THROW 51000,'Not a demo',1;
SELECT u.id, u.full_name, u.role, u.duty_station, u.department, COALESCE(STRING_AGG(g.ProjectId,', ') WITHIN GROUP (ORDER BY g.ProjectId),CASE WHEN u.role='PLATFORM_ADMIN' THEN 'Platform' ELSE 'No project' END) AS Projects
FROM users u LEFT JOIN access_grants g ON g.UserId=u.id
GROUP BY u.id,u.full_name,u.role,u.duty_station,u.department ORDER BY u.role,u.id;
