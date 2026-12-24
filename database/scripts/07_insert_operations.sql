-- 07 INSERT OPERATIONS (DML: INSERT for documents and vertices)

-- @title Remove earlier copies
DELETE FROM RiskAssessment WHERE assessmentId LIKE 'DEMO-%';
DELETE FROM AuditEvent WHERE eventId LIKE 'DEMO-%';
DELETE VERTEX Merchant WHERE merchantId IN ['DEMO-M2', 'DEMO-M3', 'DEMO-M4'];

-- @title Insert several records with one statement
INSERT INTO Merchant (merchantId, merchantName, category, country, riskCategory, status) VALUES ('DEMO-M2', 'Demo Electronics', 'ELECTRONICS', 'US', 'MEDIUM', 'ACTIVE'), ('DEMO-M3', 'Demo Exchange', 'MONEY_SERVICE', 'NL', 'HIGH', 'ACTIVE');

-- @title Insert from JSON and return the new key
INSERT INTO Merchant CONTENT {"merchantId": "DEMO-M4", "merchantName": "Demo Travel", "category": "TRAVEL", "country": "GB", "riskCategory": "LOW", "status": "ACTIVE"} RETURN merchantId;

-- @title Audit events with different shapes in one class
-- Purpose: each event type carries its own 'details'. No ALTER, no empty columns.
INSERT INTO AuditEvent SET eventId = 'DEMO-EV1', eventType = 'LOGIN', actor = 'ivy.demo@example.com', occurredAt = '2024-03-10 15:55:00', details = {'ip': '198.51.100.20', 'success': true};
INSERT INTO AuditEvent SET eventId = 'DEMO-EV2', eventType = 'CASE_STATUS_CHANGED', actor = 'ivy.demo@example.com', occurredAt = '2024-03-10 16:30:00', details = {'caseId': 'DEMO-CASE1', 'from': 'OPEN', 'to': 'UNDER_REVIEW', 'reason': 'Evidence received'};

-- @title A risk assessment: a document that links into the graph and embeds its reasons
INSERT INTO RiskAssessment SET assessmentId = 'DEMO-RA1', subject = (SELECT FROM Account WHERE accountId = 'DEMO-A1'), score = 88, category = 'CRITICAL', assessedAt = '2024-03-10 15:00:00', indicators = [{'rule': 'R10', 'name': 'Circular transfers', 'points': 40}, {'rule': 'R01', 'name': 'Shared device', 'points': 25}, {'rule': 'R05', 'name': 'Rapid sequence', 'points': 23}];

-- @title Read through the link and into the embedded list
-- Expected: DEMO-A1, its owner Ana Demo, and three rule names.
-- @expect-rows 1
SELECT assessmentId, subject.accountId AS account, subject.in('OWNS').fullName AS owner, score, indicators.name AS reasons FROM RiskAssessment WHERE assessmentId = 'DEMO-RA1';

-- @title Filter on a key inside a flexible document
-- @expect-rows 1
SELECT eventId, actor, details.reason AS reason FROM AuditEvent WHERE details.caseId = 'DEMO-CASE1';

-- @title Rejected: value outside the allowed set
-- @expect-error
INSERT INTO Merchant SET merchantId = 'DEMO-BAD', merchantName = 'Bad', category = 'X', country = 'US', riskCategory = 'EXTREME', status = 'ACTIVE';

-- @title Rejected: mandatory property missing
-- @expect-error
INSERT INTO Merchant SET merchantId = 'DEMO-BAD';

-- @title Rejected: negative amount
-- @expect-error
INSERT INTO Transaction SET transactionId = 'DEMO-BAD', amount = -5, currency = 'USD', transactionType = 'TRANSFER', transactionStatus = 'PENDING', timestamp = '2024-03-10 14:05:00', channel = 'WEB';

-- @title Rejected: audit events are append-only
-- @expect-error
UPDATE AuditEvent SET actor = 'someone.else@example.com' WHERE eventId = 'DEMO-EV1';
