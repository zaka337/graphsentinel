-- 09 DELETE OPERATIONS (DML: DELETE, DELETE EDGE, DELETE VERTEX, TRUNCATE CLASS)
-- Creates its own temporary records first, so nothing else is lost.

-- @title Temporary records: one customer with two accounts
DELETE VERTEX Account WHERE accountId IN ['DEMO-X1', 'DEMO-X2'];
DELETE VERTEX Customer WHERE customerId = 'DEMO-X';
-- @batch
BEGIN;
LET c = CREATE VERTEX Customer SET customerId = 'DEMO-X', fullName = 'Temp Demo', email = 'temp.demo@example.com', nationalIdReference = 'SYN-TEMP', registrationDate = '2024-01-01', riskLevel = 'LOW', accountStatus = 'ACTIVE';
LET a = CREATE VERTEX Account SET accountId = 'DEMO-X1', accountNumber = 'SYN-TEMP-1', accountType = 'CHECKING', currency = 'USD', currentBalance = 0, accountStatus = 'ACTIVE', openedAt = '2024-01-01 00:00:00';
LET b = CREATE VERTEX Account SET accountId = 'DEMO-X2', accountNumber = 'SYN-TEMP-2', accountType = 'SAVINGS', currency = 'USD', currentBalance = 0, accountStatus = 'ACTIVE', openedAt = '2024-01-01 00:00:00';
CREATE EDGE OWNS FROM $c TO $a;
CREATE EDGE OWNS FROM $c TO $b;
COMMIT;
RETURN $c;
-- @end

-- @title DELETE EDGE removes a relationship and keeps both vertices
DELETE EDGE OWNS FROM (SELECT FROM Customer WHERE customerId = 'DEMO-X') TO (SELECT FROM Account WHERE accountId = 'DEMO-X2');
-- Expected: the customer owns one account; the second account still exists without an owner.
-- @expect-rows 1
SELECT customerId, out('OWNS').accountId AS accounts FROM Customer WHERE customerId = 'DEMO-X' AND out('OWNS').size() = 1;
-- @expect-rows 1
SELECT accountId, in('OWNS').size() AS owners FROM Account WHERE accountId = 'DEMO-X2' AND in('OWNS').size() = 0;

-- @title DELETE VERTEX also removes every edge attached to it
DELETE VERTEX Customer WHERE customerId = 'DEMO-X';
-- Expected: the account no longer has an incoming OWNS edge, so no broken link is left behind.
-- @expect-rows 1
SELECT accountId, inE('OWNS').size() AS owners FROM Account WHERE accountId = 'DEMO-X1' AND inE('OWNS').size() = 0;
DELETE VERTEX Account WHERE accountId IN ['DEMO-X1', 'DEMO-X2'];

-- @title Rejected: plain DELETE on a vertex class
-- OrientDB refuses it, because it would leave edges pointing at nothing.
-- @expect-error
DELETE FROM Customer WHERE customerId = 'DEMO-C1';

-- @title DELETE with a condition and a limit on a document class
INSERT INTO AuditEvent (eventId, eventType, actor, occurredAt) VALUES ('DEMO-DEL1', 'TEMP', 'demo', '2024-01-01 00:00:00'), ('DEMO-DEL2', 'TEMP', 'demo', '2024-01-02 00:00:00'), ('DEMO-DEL3', 'TEMP', 'demo', '2024-01-03 00:00:00');
DELETE FROM AuditEvent WHERE eventId LIKE 'DEMO-DEL%' LIMIT 1;
-- @expect-rows 2
SELECT eventId FROM AuditEvent WHERE eventId LIKE 'DEMO-DEL%';
DELETE FROM AuditEvent WHERE eventId LIKE 'DEMO-DEL%';

-- @title TRUNCATE CLASS empties a whole class at once
-- Faster than DELETE, but it skips edge maintenance, so it is shown on a scratch document class.
CREATE CLASS TruncateDemo IF NOT EXISTS;
INSERT INTO TruncateDemo (n) VALUES (1), (2), (3);
TRUNCATE CLASS TruncateDemo;
-- @expect-rows 0
SELECT FROM TruncateDemo;
DROP CLASS TruncateDemo;
