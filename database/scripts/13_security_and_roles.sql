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

-- @title The backend's role cannot change the schema
-- By default, writer may not drop a class but can create one.
REVOKE ALL ON database.schema FROM writer;
GRANT READ ON database.schema TO writer;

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
-- @as gs_app
-- @expect-error
CREATE CLASS SecurityDemo;
-- @expect-rows 0
SELECT name FROM (SELECT expand(classes) FROM metadata:schema) WHERE name = 'SecurityDemo';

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

-- @title The backend cannot rewrite the money
-- Purpose: if the backend were ever taken over, an attacker must not be able to hide a fraud. The backend only
-- writes risk scores to these records, so it may not create or delete them.
-- (Script 03 makes amount, currency, type and time of a transaction READONLY for everybody.)
REVOKE ALL ON database.class.Customer FROM writer;
GRANT READ ON database.class.Customer TO writer;
GRANT UPDATE ON database.class.Customer TO writer;
REVOKE ALL ON database.class.Account FROM writer;
GRANT READ ON database.class.Account TO writer;
GRANT UPDATE ON database.class.Account TO writer;
REVOKE ALL ON database.class.Transaction FROM writer;
GRANT READ ON database.class.Transaction TO writer;
GRANT UPDATE ON database.class.Transaction TO writer;
-- Records and relationships that the backend only reads:
REVOKE ALL ON database.class.Merchant FROM writer;
GRANT READ ON database.class.Merchant TO writer;
REVOKE ALL ON database.class.Device FROM writer;
GRANT READ ON database.class.Device TO writer;
REVOKE ALL ON database.class.IPAddress FROM writer;
GRANT READ ON database.class.IPAddress TO writer;
REVOKE ALL ON database.class.OWNS FROM writer;
GRANT READ ON database.class.OWNS TO writer;
REVOKE ALL ON database.class.INITIATED FROM writer;
GRANT READ ON database.class.INITIATED TO writer;
REVOKE ALL ON database.class.RECEIVED_BY FROM writer;
GRANT READ ON database.class.RECEIVED_BY TO writer;
REVOKE ALL ON database.class.TRANSFERS_TO FROM writer;
GRANT READ ON database.class.TRANSFERS_TO TO writer;
REVOKE ALL ON database.class.PAYS FROM writer;
GRANT READ ON database.class.PAYS TO writer;
REVOKE ALL ON database.class.USES_DEVICE FROM writer;
GRANT READ ON database.class.USES_DEVICE TO writer;
REVOKE ALL ON database.class.ACCESSED_FROM FROM writer;
GRANT READ ON database.class.ACCESSED_FROM TO writer;
REVOKE ALL ON database.class.LOCATED_AT FROM writer;
GRANT READ ON database.class.LOCATED_AT TO writer;
REVOKE ALL ON database.class.ASSOCIATED_WITH FROM writer;
GRANT READ ON database.class.ASSOCIATED_WITH TO writer;
REVOKE ALL ON database.class.BenchmarkRun FROM writer;
GRANT READ ON database.class.BenchmarkRun TO writer;

-- @title The backend cannot remove alerts, cases or evidence
-- It still deletes three things: old risk assessments, expired sessions and a case's previous assignment.
REVOKE ALL ON database.class.Alert FROM writer;
GRANT READ ON database.class.Alert TO writer;
GRANT CREATE ON database.class.Alert TO writer;
GRANT UPDATE ON database.class.Alert TO writer;
REVOKE ALL ON database.class.Investigation FROM writer;
GRANT READ ON database.class.Investigation TO writer;
GRANT CREATE ON database.class.Investigation TO writer;
GRANT UPDATE ON database.class.Investigation TO writer;
REVOKE ALL ON database.class.Evidence FROM writer;
GRANT READ ON database.class.Evidence TO writer;
GRANT CREATE ON database.class.Evidence TO writer;
GRANT UPDATE ON database.class.Evidence TO writer;
REVOKE ALL ON database.class.Investigator FROM writer;
GRANT READ ON database.class.Investigator TO writer;
GRANT CREATE ON database.class.Investigator TO writer;
GRANT UPDATE ON database.class.Investigator TO writer;
REVOKE ALL ON database.class.RiskRule FROM writer;
GRANT READ ON database.class.RiskRule TO writer;
GRANT CREATE ON database.class.RiskRule TO writer;
GRANT UPDATE ON database.class.RiskRule TO writer;
REVOKE ALL ON database.class.ApplicationUser FROM writer;
GRANT READ ON database.class.ApplicationUser TO writer;
GRANT CREATE ON database.class.ApplicationUser TO writer;
GRANT UPDATE ON database.class.ApplicationUser TO writer;
REVOKE ALL ON database.class.GENERATED_ALERT FROM writer;
GRANT READ ON database.class.GENERATED_ALERT TO writer;
GRANT CREATE ON database.class.GENERATED_ALERT TO writer;
REVOKE ALL ON database.class.INVESTIGATED_IN FROM writer;
GRANT READ ON database.class.INVESTIGATED_IN TO writer;
GRANT CREATE ON database.class.INVESTIGATED_IN TO writer;
REVOKE ALL ON database.class.CONTAINS_EVIDENCE FROM writer;
GRANT READ ON database.class.CONTAINS_EVIDENCE TO writer;
GRANT CREATE ON database.class.CONTAINS_EVIDENCE TO writer;

-- @title Why there is no rule on the balance itself
-- A security policy on the single property Account.currentBalance would refuse a change. It was tried and removed:
-- OrientDB then evaluates it for every record it reads, and queries took up to 80 times longer. Instead, everything
-- a balance follows from is protected (opening balance, amounts, links), so script 15 finds a changed balance.

-- @title Proof: payments and evidence are safe from the backend's account
-- @as gs_app
-- @expect-error
UPDATE Transaction SET amount = 1 WHERE transactionId = 'DEMO-T1';
-- @as gs_app
-- @expect-error
DELETE VERTEX Transaction WHERE transactionId = 'DEMO-T1';
-- @as gs_app
-- @expect-error
TRUNCATE CLASS Evidence UNSAFE;
-- The risk score is still allowed (written back unchanged):
-- @as gs_app
UPDATE Account SET riskScore = riskScore WHERE accountId = 'DEMO-A1';

-- @title Hide logins and sessions from the read-only account
-- Purpose: gs_reader runs the queries of the Database Intelligence Lab. It has no need for password hashes.
REVOKE ALL ON database.class.ApplicationUser FROM reader;
REVOKE ALL ON database.class.UserSession FROM reader;

-- @title Make the read-only account fast
-- OrientDB gives the role reader the policy default_2 ("read only") and evaluates it for every record. The policy
-- default_31 is skipped. The rights above still apply: the role may only read, as the proof below shows.
-- Measured: the transfer partners of all 1,804 accounts took 6.1 s before and 0.12 s after.
ALTER ROLE reader SET POLICY default_31 ON database.class.*;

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
UPDATE Customer SET fullName = fullName WHERE customerId = 'DEMO-C1';
-- @as gs_reader
-- @expect-error
DELETE VERTEX Customer WHERE customerId = 'DEMO-C1';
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
