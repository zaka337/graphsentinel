-- 05 VERTEX CREATION (DML: CREATE VERTEX)
-- A small hand-made scenario. Every key starts with DEMO- so it never collides with the seeded dataset.
-- Story: Ana, Ben and Cara are three "unrelated" customers who share one phone and one proxy address,
-- and money leaves Ana's account and returns to it through the other two. Dan is an ordinary customer.
-- All people are fictional; addresses use the ranges reserved for documentation (RFC 5737).

-- @title Remove an earlier copy of the scenario
-- DELETE VERTEX also deletes every edge attached to the vertex.
DELETE VERTEX Customer WHERE customerId LIKE 'DEMO-%';
DELETE VERTEX Account WHERE accountId LIKE 'DEMO-%';
DELETE VERTEX Transaction WHERE transactionId LIKE 'DEMO-%';
DELETE VERTEX Merchant WHERE merchantId LIKE 'DEMO-%';
DELETE VERTEX Device WHERE deviceId LIKE 'DEMO-%';
DELETE VERTEX IPAddress WHERE ipId LIKE 'DEMO-%';
DELETE VERTEX Alert WHERE alertId LIKE 'DEMO-%';
DELETE VERTEX Investigation WHERE caseId LIKE 'DEMO-%';
DELETE VERTEX Investigator WHERE investigatorId LIKE 'DEMO-%';
DELETE VERTEX Evidence WHERE evidenceId LIKE 'DEMO-%';

-- @title Customers
CREATE VERTEX Customer SET customerId = 'DEMO-C1', fullName = 'Ana Demo', email = 'ana.demo@example.com', phone = '+1-555-0101', nationalIdReference = 'SYN-0001', dateOfBirth = '1988-04-12', registrationDate = '2024-02-01', riskLevel = 'HIGH', accountStatus = 'ACTIVE', createdAt = sysdate();
CREATE VERTEX Customer SET customerId = 'DEMO-C2', fullName = 'Ben Demo', email = 'ben.demo@example.com', phone = '+1-555-0102', nationalIdReference = 'SYN-0002', dateOfBirth = '1991-09-30', registrationDate = '2024-02-03', riskLevel = 'HIGH', accountStatus = 'ACTIVE', createdAt = sysdate();
CREATE VERTEX Customer SET customerId = 'DEMO-C3', fullName = 'Cara Demo', email = 'cara.demo@example.com', phone = '+1-555-0103', nationalIdReference = 'SYN-0003', dateOfBirth = '1979-01-22', registrationDate = '2024-02-04', riskLevel = 'MEDIUM', accountStatus = 'ACTIVE', createdAt = sysdate();
CREATE VERTEX Customer SET customerId = 'DEMO-C4', fullName = 'Dan Demo', email = 'dan.demo@example.com', phone = '+1-555-0104', nationalIdReference = 'SYN-0004', dateOfBirth = '1995-07-08', registrationDate = '2023-06-15', riskLevel = 'LOW', accountStatus = 'ACTIVE', createdAt = sysdate();

-- @title Accounts
CREATE VERTEX Account SET accountId = 'DEMO-A1', accountNumber = 'SYN-ACC-0001', accountType = 'CHECKING', currency = 'USD', currentBalance = 1450.25, accountStatus = 'ACTIVE', openedAt = '2024-02-01 09:00:00';
CREATE VERTEX Account SET accountId = 'DEMO-A2', accountNumber = 'SYN-ACC-0002', accountType = 'CHECKING', currency = 'USD', currentBalance = 310.00, accountStatus = 'ACTIVE', openedAt = '2024-02-03 09:00:00';
CREATE VERTEX Account SET accountId = 'DEMO-A3', accountNumber = 'SYN-ACC-0003', accountType = 'BUSINESS', currency = 'USD', currentBalance = 275.50, accountStatus = 'ACTIVE', openedAt = '2024-02-04 09:00:00';
CREATE VERTEX Account SET accountId = 'DEMO-A4', accountNumber = 'SYN-ACC-0004', accountType = 'SAVINGS', currency = 'USD', currentBalance = 8200.00, accountStatus = 'ACTIVE', openedAt = '2023-06-15 09:00:00';

-- @title Merchant, devices and addresses
CREATE VERTEX Merchant SET merchantId = 'DEMO-M1', merchantName = 'Demo Grocery', category = 'GROCERY', country = 'US', riskCategory = 'LOW', status = 'ACTIVE';
CREATE VERTEX Device SET deviceId = 'DEMO-D1', deviceType = 'MOBILE', operatingSystem = 'Android 14', browser = 'Chrome', firstSeen = '2024-02-01 09:05:00', lastSeen = '2024-03-10 14:40:00', deviceFingerprint = 'syn-fp-0001';
CREATE VERTEX Device SET deviceId = 'DEMO-D2', deviceType = 'DESKTOP', operatingSystem = 'Windows 11', browser = 'Edge', firstSeen = '2023-06-15 10:00:00', lastSeen = '2024-03-09 18:00:00', deviceFingerprint = 'syn-fp-0002';
CREATE VERTEX IPAddress SET ipId = 'DEMO-IP1', ipAddress = '203.0.113.10', country = 'NL', city = 'Amsterdam', isp = 'Demo Hosting', isProxy = true, firstSeen = '2024-02-01 09:05:00', lastSeen = '2024-03-10 14:40:00';
CREATE VERTEX IPAddress SET ipId = 'DEMO-IP2', ipAddress = '198.51.100.20', country = 'US', city = 'Austin', isp = 'Demo Cable', isProxy = false, firstSeen = '2023-06-15 10:00:00', lastSeen = '2024-03-09 18:00:00';

-- @title Transactions, each with a flexible metadata document
-- The metadata keys differ per channel: that is the document model working inside the graph.
CREATE VERTEX Transaction SET transactionId = 'DEMO-T1', amount = 9500, currency = 'USD', transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-03-10 14:05:00', channel = 'MOBILE', metadata = {'appVersion': '5.2.1', 'geo': {'lat': 52.37, 'lon': 4.89}};
CREATE VERTEX Transaction SET transactionId = 'DEMO-T2', amount = 9400, currency = 'USD', transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-03-10 14:21:00', channel = 'MOBILE', metadata = {'appVersion': '5.2.1'};
CREATE VERTEX Transaction SET transactionId = 'DEMO-T3', amount = 9300, currency = 'USD', transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-03-10 14:38:00', channel = 'WEB', metadata = {'userAgent': 'Chrome/122', 'sessionMinutes': 3};
CREATE VERTEX Transaction SET transactionId = 'DEMO-T4', amount = 120, currency = 'USD', transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-03-05 11:00:00', channel = 'WEB', metadata = {'reference': 'shared dinner'};
CREATE VERTEX Transaction SET transactionId = 'DEMO-T5', amount = 45.60, currency = 'USD', transactionType = 'PAYMENT', transactionStatus = 'COMPLETED', timestamp = '2024-03-06 17:30:00', channel = 'POS', metadata = {'terminalId': 'POS-17', 'contactless': true};

-- @title Alert, case, investigator and evidence
CREATE VERTEX Alert SET alertId = 'DEMO-AL1', alertType = 'CIRCULAR_TRANSFER', severity = 'CRITICAL', description = 'Funds returned to the originating account through two others within 33 minutes', status = 'LINKED', riskScore = 88, createdAt = '2024-03-10 15:00:00', details = {'hops': 3, 'windowMinutes': 33};
CREATE VERTEX Investigation SET caseId = 'DEMO-CASE1', title = 'Circular transfers between linked customers', priority = 'HIGH', status = 'OPEN', riskScore = 88, createdAt = '2024-03-10 16:00:00', metadata = {'tags': ['circular', 'shared-device']};
CREATE VERTEX Investigator SET investigatorId = 'DEMO-INV1', name = 'Ivy Demo', email = 'ivy.demo@example.com', department = 'Financial Crime', status = 'ACTIVE';
CREATE VERTEX Evidence SET evidenceId = 'DEMO-E1', evidenceType = 'DEVICE_LOG', description = 'One device signed in to three customer profiles', source = 'Access log', createdAt = '2024-03-10 16:20:00', metadata = {'logins': 14, 'profiles': ['DEMO-C1', 'DEMO-C2', 'DEMO-C3']};

-- @title Vertices created
-- Expected: 4 customers, 4 accounts, 5 transactions, 1 merchant, 2 devices, 2 addresses, 4 case records = 22.
-- @expect-rows 1
SELECT count(*) AS demoVertices FROM GraphEntity WHERE customerId LIKE 'DEMO-%' OR accountId LIKE 'DEMO-%' OR transactionId LIKE 'DEMO-%' OR merchantId LIKE 'DEMO-%' OR deviceId LIKE 'DEMO-%' OR ipId LIKE 'DEMO-%' OR alertId LIKE 'DEMO-%' OR caseId LIKE 'DEMO-%' OR investigatorId LIKE 'DEMO-%' OR evidenceId LIKE 'DEMO-%';
