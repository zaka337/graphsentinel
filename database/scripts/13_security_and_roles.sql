-- 13 SECURITY AND ROLES (GRANT, REVOKE, CREATE USER, CREATE SECURITY POLICY, ALTER ROLE)
-- OrientDB checks every command against the role of the database account that sends it. The accounts
-- themselves are created in script 01. This script limits their roles to what each account needs.
-- Statements marked "@as" run as that account, so each rule is proved and not only declared.
--
-- Note: a rule on a single class replaces the inherited rule for all classes. After a REVOKE on a class,
-- every right that should remain must be granted again.

-- @title The backend's role cannot change roles or rights
-- Purpose: with OrientDB's default rights, an account with the role writer can GRANT itself anything,
-- for example access to all database accounts. Hiding roles and policies from it closes that gap.
REVOKE ALL ON database.class.ORole FROM writer;
REVOKE ALL ON database.class.OSecurityPolicy FROM writer;

-- @title Proof: the backend's account cannot raise its own rights
-- @as gs_app
-- @expect-error
GRANT ALL ON database.systemclusters TO writer;
-- @as gs_app
-- @expect-error
CREATE SECURITY POLICY open_door SET READ = (1 = 1);
-- @as gs_app
-- @expect-error
SELECT name, password FROM OUser;
-- @as gs_app
-- @expect-error
DROP CLASS AuditEvent UNSAFE;

-- @title The audit log can only grow
-- Purpose: the backend adds and reads audit events, but cannot change or delete one.
REVOKE ALL ON database.class.AuditEvent FROM writer;
GRANT CREATE ON database.class.AuditEvent TO writer;
GRANT READ ON database.class.AuditEvent TO writer;

-- @title Proof: an audit event cannot be changed or removed by the backend
-- @as gs_app
INSERT INTO AuditEvent SET eventId = uuid(), eventType = 'SECURITY_CHECK', actor = 'script-13', occurredAt = sysdate(), details = {'note': 'written by script 13'};
-- @as gs_app
-- @expect-error
UPDATE AuditEvent SET details = {'note': 'altered'} WHERE eventType = 'SECURITY_CHECK';
-- @as gs_app
-- @expect-error
DELETE FROM AuditEvent WHERE eventType = 'SECURITY_CHECK';
-- @as gs_app
-- @expect-error
TRUNCATE CLASS AuditEvent UNSAFE;

-- @title Hide logins and sessions from the read-only account
-- Purpose: gs_reader runs the queries of the Database Intelligence Lab. It has no need for password hashes.
REVOKE ALL ON database.class.ApplicationUser FROM reader;
REVOKE ALL ON database.class.UserSession FROM reader;

-- @title Proof: the read-only account reads business data, sees no logins and changes nothing
-- @as gs_reader
-- @expect-rows 1
SELECT count(*) AS customers FROM Customer;
-- @as gs_reader
-- @expect-rows 0
SELECT FROM ApplicationUser;
-- @as gs_reader
-- @expect-error
INSERT INTO AuditEvent SET eventId = uuid(), eventType = 'SECURITY_CHECK', actor = 'gs_reader', occurredAt = sysdate();
-- @as gs_reader
-- @expect-error
GRANT READ ON database.class.ApplicationUser TO reader;

-- @title A role of our own, with inheritance
-- 3.2 has no CREATE ROLE: a role is a record of ORole. mode 0 denies everything that is not granted.
DELETE FROM OUser WHERE name = 'gs_demo';
DELETE FROM ORole WHERE name = 'demo_role';
DELETE FROM OSecurityPolicy WHERE name IN ['demo_high_risk_only', 'demo_hidden'];
DELETE VERTEX Merchant WHERE merchantId IN ['DEMO-SEC-1', 'DEMO-SEC-2'];
CREATE VERTEX Merchant SET merchantId = 'DEMO-SEC-1', merchantName = 'Security Demo 1', category = 'GROCERY', country = 'US', riskCategory = 'LOW', status = 'ACTIVE';
CREATE VERTEX Merchant SET merchantId = 'DEMO-SEC-2', merchantName = 'Security Demo 2', category = 'GAMING', country = 'US', riskCategory = 'HIGH', status = 'ACTIVE';
INSERT INTO ORole SET name = 'demo_role', mode = 0, inheritedRole = (SELECT FROM ORole WHERE name = 'reader');
GRANT READ ON database.class.Merchant TO demo_role;
CREATE USER gs_demo IDENTIFIED BY '${ORIENTDB_READER_PASSWORD}' ROLE demo_role;

-- @title Row-level security: the role sees only high-risk merchants
CREATE SECURITY POLICY demo_high_risk_only SET READ = (riskCategory = 'HIGH');
ALTER ROLE demo_role SET POLICY demo_high_risk_only ON database.class.Merchant;
-- @as gs_reader
-- @expect-rows 2
SELECT merchantId, country FROM Merchant WHERE merchantId LIKE 'DEMO-SEC-%';
-- @as gs_demo
-- @expect-rows 1
SELECT merchantId, country FROM Merchant WHERE merchantId LIKE 'DEMO-SEC-%';

-- @title Column-level security: the role cannot see one property
-- Expected: the same record, now without its country.
CREATE SECURITY POLICY demo_hidden SET READ = (1 = 2);
ALTER ROLE demo_role SET POLICY demo_hidden ON database.class.Merchant.country;
-- @as gs_demo
-- @expect-rows 1
SELECT merchantId, country FROM Merchant WHERE merchantId LIKE 'DEMO-SEC-%';

-- @title Remove the demonstration
DROP USER gs_demo;
DELETE FROM ORole WHERE name = 'demo_role';
DELETE FROM OSecurityPolicy WHERE name IN ['demo_high_risk_only', 'demo_hidden'];
DELETE VERTEX Merchant WHERE merchantId IN ['DEMO-SEC-1', 'DEMO-SEC-2'];

-- @title Accounts and roles that remain
-- @expect-rows 3
SELECT name, status, roles.name AS roles FROM OUser ORDER BY name;
-- @expect-rows 3
SELECT name, inheritedRole.name AS inherits, rules FROM ORole ORDER BY name;
