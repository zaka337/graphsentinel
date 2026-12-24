-- 08 UPDATE OPERATIONS (DML: UPDATE, UPDATE EDGE, UPSERT, MERGE, REMOVE, RETURN)
-- Works on DEMO records only and leaves them as it found them.

-- @title Update one field and see old and new state
-- RETURN AFTER gives the changed record back in the same round trip.
-- @expect-rows 1
UPDATE Customer SET accountStatus = 'SUSPENDED', updatedAt = sysdate() RETURN AFTER @this.accountStatus AS status WHERE customerId = 'DEMO-C4';
UPDATE Customer SET accountStatus = 'ACTIVE' WHERE customerId = 'DEMO-C4';

-- @title Update from the current value
-- Expected: 8200 becomes 8250.50, then 8200 again.
UPDATE Account SET currentBalance = currentBalance + 50.50 RETURN AFTER @this.currentBalance AS balance WHERE accountId = 'DEMO-A4';
UPDATE Account SET currentBalance = currentBalance - 50.50 RETURN AFTER @this.currentBalance AS balance WHERE accountId = 'DEMO-A4';

-- @title Add a key to a flexible document, then remove it
-- No ALTER is needed: the new key exists only in this record.
UPDATE Transaction SET metadata.reviewedBy = 'ivy.demo@example.com' WHERE transactionId = 'DEMO-T1';
-- @expect-rows 1
SELECT metadata FROM Transaction WHERE transactionId = 'DEMO-T1' AND metadata.reviewedBy IS NOT NULL;
UPDATE Transaction REMOVE metadata.reviewedBy WHERE transactionId = 'DEMO-T1';
-- @expect-rows 0
SELECT FROM Transaction WHERE transactionId = 'DEMO-T1' AND metadata.reviewedBy IS NOT NULL;

-- @title MERGE a document into a record
UPDATE Investigation MERGE {"priority": "CRITICAL", "resolution": "Pending"} WHERE caseId = 'DEMO-CASE1';
-- @expect-rows 1
SELECT caseId, title, priority, resolution FROM Investigation WHERE caseId = 'DEMO-CASE1' AND priority = 'CRITICAL';
UPDATE Investigation SET priority = 'HIGH' REMOVE resolution WHERE caseId = 'DEMO-CASE1';

-- @title UPSERT: update if the key exists, insert if not
-- The unique index on merchantId makes this safe when two clients do it at once.
DELETE VERTEX Merchant WHERE merchantId = 'DEMO-M9';
UPDATE Merchant SET merchantId = 'DEMO-M9', merchantName = 'Demo Kiosk', category = 'GROCERY', country = 'US', riskCategory = 'LOW', status = 'ACTIVE' UPSERT WHERE merchantId = 'DEMO-M9';
UPDATE Merchant SET merchantId = 'DEMO-M9', merchantName = 'Demo Kiosk Renamed', category = 'GROCERY', country = 'US', riskCategory = 'LOW', status = 'ACTIVE' UPSERT WHERE merchantId = 'DEMO-M9';
-- Expected: one record, renamed.
-- @expect-rows 1
SELECT merchantId, merchantName FROM Merchant WHERE merchantId = 'DEMO-M9';
DELETE VERTEX Merchant WHERE merchantId = 'DEMO-M9';

-- @title Update a relationship
-- Edges are records with properties of their own. The check uses a range: 3.2.58 reads the literal
-- 0.95 as a FLOAT, which is not equal to the same number stored as a DOUBLE. DECIMAL amounts and
-- query parameters are not affected.
UPDATE EDGE ASSOCIATED_WITH SET confidence = 0.95, notes = 'Confirmed by access log' WHERE out.customerId = 'DEMO-C1';
-- @expect-rows 1
SELECT out.fullName AS a, in.fullName AS b, confidence, notes FROM ASSOCIATED_WITH WHERE out.customerId = 'DEMO-C1' AND confidence > 0.9;
UPDATE EDGE ASSOCIATED_WITH SET confidence = 0.85, notes = 'Same device and proxy address' WHERE out.customerId = 'DEMO-C1';

-- @title Update through the graph
-- Flags every account that belongs to a user of the shared device: Device <- Customer -> Account.
UPDATE (SELECT expand(in('USES_DEVICE').out('OWNS')) FROM Device WHERE deviceId = 'DEMO-D1') SET accountStatus = 'FROZEN';
-- Expected: DEMO-A1, A2 and A3.
-- @expect-rows 3
SELECT accountId, accountStatus FROM Account WHERE accountId LIKE 'DEMO-%' AND accountStatus = 'FROZEN' ORDER BY accountId;
UPDATE Account SET accountStatus = 'ACTIVE' WHERE accountId LIKE 'DEMO-%';

-- @title Rejected: a business key never changes
-- @expect-error
UPDATE Customer SET customerId = 'DEMO-C99' WHERE customerId = 'DEMO-C4';
