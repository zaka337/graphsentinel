-- 06 EDGE CREATION (DML: CREATE EDGE)
-- Connects the vertices of script 05. Endpoints are found through their unique indexes.

-- @title Ownership
CREATE EDGE OWNS FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C1') TO (SELECT FROM Account WHERE accountId = 'DEMO-A1') SET relationshipCreatedAt = sysdate(), source = 'core-banking', relationshipType = 'PRIMARY_HOLDER', confidence = 1.0;
CREATE EDGE OWNS FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C2') TO (SELECT FROM Account WHERE accountId = 'DEMO-A2') SET relationshipCreatedAt = sysdate(), source = 'core-banking', relationshipType = 'PRIMARY_HOLDER', confidence = 1.0;
CREATE EDGE OWNS FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C3') TO (SELECT FROM Account WHERE accountId = 'DEMO-A3') SET relationshipCreatedAt = sysdate(), source = 'core-banking', relationshipType = 'PRIMARY_HOLDER', confidence = 1.0;
CREATE EDGE OWNS FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C4') TO (SELECT FROM Account WHERE accountId = 'DEMO-A4') SET relationshipCreatedAt = sysdate(), source = 'core-banking', relationshipType = 'PRIMARY_HOLDER', confidence = 1.0;

-- @title Individual movements
-- Account -INITIATED-> Transaction -RECEIVED_BY-> Account or Merchant.
CREATE EDGE INITIATED FROM (SELECT FROM Account WHERE accountId = 'DEMO-A1') TO (SELECT FROM Transaction WHERE transactionId = 'DEMO-T1') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE RECEIVED_BY FROM (SELECT FROM Transaction WHERE transactionId = 'DEMO-T1') TO (SELECT FROM Account WHERE accountId = 'DEMO-A2') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE INITIATED FROM (SELECT FROM Account WHERE accountId = 'DEMO-A2') TO (SELECT FROM Transaction WHERE transactionId = 'DEMO-T2') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE RECEIVED_BY FROM (SELECT FROM Transaction WHERE transactionId = 'DEMO-T2') TO (SELECT FROM Account WHERE accountId = 'DEMO-A3') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE INITIATED FROM (SELECT FROM Account WHERE accountId = 'DEMO-A3') TO (SELECT FROM Transaction WHERE transactionId = 'DEMO-T3') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE RECEIVED_BY FROM (SELECT FROM Transaction WHERE transactionId = 'DEMO-T3') TO (SELECT FROM Account WHERE accountId = 'DEMO-A1') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE INITIATED FROM (SELECT FROM Account WHERE accountId = 'DEMO-A4') TO (SELECT FROM Transaction WHERE transactionId = 'DEMO-T4') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE RECEIVED_BY FROM (SELECT FROM Transaction WHERE transactionId = 'DEMO-T4') TO (SELECT FROM Account WHERE accountId = 'DEMO-A1') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE INITIATED FROM (SELECT FROM Account WHERE accountId = 'DEMO-A4') TO (SELECT FROM Transaction WHERE transactionId = 'DEMO-T5') SET relationshipCreatedAt = sysdate(), source = 'core-banking';
CREATE EDGE RECEIVED_BY FROM (SELECT FROM Transaction WHERE transactionId = 'DEMO-T5') TO (SELECT FROM Merchant WHERE merchantId = 'DEMO-M1') SET relationshipCreatedAt = sysdate(), source = 'core-banking';

-- @title Money-flow summary edges
-- One edge per pair with running totals. This is what makes multi-hop and cycle queries short.
CREATE EDGE TRANSFERS_TO FROM (SELECT FROM Account WHERE accountId = 'DEMO-A1') TO (SELECT FROM Account WHERE accountId = 'DEMO-A2') SET relationshipCreatedAt = sysdate(), source = 'core-banking', transferCount = 1, totalAmount = 9500, firstTransferAt = '2024-03-10 14:05:00', lastTransferAt = '2024-03-10 14:05:00';
CREATE EDGE TRANSFERS_TO FROM (SELECT FROM Account WHERE accountId = 'DEMO-A2') TO (SELECT FROM Account WHERE accountId = 'DEMO-A3') SET relationshipCreatedAt = sysdate(), source = 'core-banking', transferCount = 1, totalAmount = 9400, firstTransferAt = '2024-03-10 14:21:00', lastTransferAt = '2024-03-10 14:21:00';
CREATE EDGE TRANSFERS_TO FROM (SELECT FROM Account WHERE accountId = 'DEMO-A3') TO (SELECT FROM Account WHERE accountId = 'DEMO-A1') SET relationshipCreatedAt = sysdate(), source = 'core-banking', transferCount = 1, totalAmount = 9300, firstTransferAt = '2024-03-10 14:38:00', lastTransferAt = '2024-03-10 14:38:00';
CREATE EDGE TRANSFERS_TO FROM (SELECT FROM Account WHERE accountId = 'DEMO-A4') TO (SELECT FROM Account WHERE accountId = 'DEMO-A1') SET relationshipCreatedAt = sysdate(), source = 'core-banking', transferCount = 1, totalAmount = 120, firstTransferAt = '2024-03-05 11:00:00', lastTransferAt = '2024-03-05 11:00:00';
CREATE EDGE PAYS FROM (SELECT FROM Account WHERE accountId = 'DEMO-A4') TO (SELECT FROM Merchant WHERE merchantId = 'DEMO-M1') SET relationshipCreatedAt = sysdate(), source = 'core-banking', paymentCount = 1, totalAmount = 45.6, firstPaymentAt = '2024-03-06 17:30:00', lastPaymentAt = '2024-03-06 17:30:00';

-- @title Devices and addresses
-- The first three customers share DEMO-D1 and the proxy DEMO-IP1.
CREATE EDGE USES_DEVICE FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C1') TO (SELECT FROM Device WHERE deviceId = 'DEMO-D1') SET relationshipCreatedAt = sysdate(), source = 'access-log', lastUsedAt = '2024-03-10 14:40:00';
CREATE EDGE ACCESSED_FROM FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C1') TO (SELECT FROM IPAddress WHERE ipId = 'DEMO-IP1') SET relationshipCreatedAt = sysdate(), source = 'access-log', lastAccessAt = '2024-03-10 14:40:00';
CREATE EDGE USES_DEVICE FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C2') TO (SELECT FROM Device WHERE deviceId = 'DEMO-D1') SET relationshipCreatedAt = sysdate(), source = 'access-log', lastUsedAt = '2024-03-10 14:40:00';
CREATE EDGE ACCESSED_FROM FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C2') TO (SELECT FROM IPAddress WHERE ipId = 'DEMO-IP1') SET relationshipCreatedAt = sysdate(), source = 'access-log', lastAccessAt = '2024-03-10 14:40:00';
CREATE EDGE USES_DEVICE FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C3') TO (SELECT FROM Device WHERE deviceId = 'DEMO-D1') SET relationshipCreatedAt = sysdate(), source = 'access-log', lastUsedAt = '2024-03-10 14:40:00';
CREATE EDGE ACCESSED_FROM FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C3') TO (SELECT FROM IPAddress WHERE ipId = 'DEMO-IP1') SET relationshipCreatedAt = sysdate(), source = 'access-log', lastAccessAt = '2024-03-10 14:40:00';
CREATE EDGE USES_DEVICE FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C4') TO (SELECT FROM Device WHERE deviceId = 'DEMO-D2') SET relationshipCreatedAt = sysdate(), source = 'access-log', lastUsedAt = '2024-03-10 14:40:00';
CREATE EDGE ACCESSED_FROM FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C4') TO (SELECT FROM IPAddress WHERE ipId = 'DEMO-IP2') SET relationshipCreatedAt = sysdate(), source = 'access-log', lastAccessAt = '2024-03-10 14:40:00';
CREATE EDGE LOCATED_AT FROM (SELECT FROM Device WHERE deviceId = 'DEMO-D1') TO (SELECT FROM IPAddress WHERE ipId = 'DEMO-IP1') SET relationshipCreatedAt = sysdate(), source = 'access-log';
CREATE EDGE LOCATED_AT FROM (SELECT FROM Device WHERE deviceId = 'DEMO-D2') TO (SELECT FROM IPAddress WHERE ipId = 'DEMO-IP2') SET relationshipCreatedAt = sysdate(), source = 'access-log';

-- @title Inferred association
-- confidence is below 1 because this link is derived, not declared.
CREATE EDGE ASSOCIATED_WITH FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C1') TO (SELECT FROM Customer WHERE customerId = 'DEMO-C2') SET relationshipCreatedAt = sysdate(), source = 'risk-engine', relationshipType = 'SHARED_DEVICE', confidence = 0.85, notes = 'Same device and proxy address';

-- @title Alert and case
CREATE EDGE GENERATED_ALERT FROM (SELECT FROM Account WHERE accountId = 'DEMO-A1') TO (SELECT FROM Alert WHERE alertId = 'DEMO-AL1') SET relationshipCreatedAt = sysdate(), source = 'risk-engine';
CREATE EDGE GENERATED_ALERT FROM (SELECT FROM Transaction WHERE transactionId = 'DEMO-T3') TO (SELECT FROM Alert WHERE alertId = 'DEMO-AL1') SET relationshipCreatedAt = sysdate(), source = 'risk-engine';
CREATE EDGE INVESTIGATED_IN FROM (SELECT FROM Alert WHERE alertId = 'DEMO-AL1') TO (SELECT FROM Investigation WHERE caseId = 'DEMO-CASE1') SET relationshipCreatedAt = sysdate(), source = 'case-management';
CREATE EDGE ASSIGNED_TO FROM (SELECT FROM Investigation WHERE caseId = 'DEMO-CASE1') TO (SELECT FROM Investigator WHERE investigatorId = 'DEMO-INV1') SET relationshipCreatedAt = sysdate(), source = 'case-management';
CREATE EDGE CONTAINS_EVIDENCE FROM (SELECT FROM Investigation WHERE caseId = 'DEMO-CASE1') TO (SELECT FROM Evidence WHERE evidenceId = 'DEMO-E1') SET relationshipCreatedAt = sysdate(), source = 'case-management';

-- @title Typed endpoints: a customer cannot own a device
-- @expect-error
CREATE EDGE OWNS FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C1') TO (SELECT FROM Device WHERE deviceId = 'DEMO-D1');

-- @title Unique pair: the same ownership cannot be recorded twice
-- @expect-error
CREATE EDGE OWNS FROM (SELECT FROM Customer WHERE customerId = 'DEMO-C1') TO (SELECT FROM Account WHERE accountId = 'DEMO-A1');

-- @title Edges attached to the first account
-- Expected: 1 OWNS, 1 INITIATED, 2 RECEIVED_BY, 3 TRANSFERS_TO, 1 GENERATED_ALERT.
-- @expect-rows 1
SELECT inE('OWNS').size() AS owns, outE('INITIATED').size() AS initiated, inE('RECEIVED_BY').size() AS received, bothE('TRANSFERS_TO').size() AS transfers, outE('GENERATED_ALERT').size() AS alerts FROM Account WHERE accountId = 'DEMO-A1';
