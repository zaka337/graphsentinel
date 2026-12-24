-- 10 SELECT QUERIES (filter, sort, page, project, group, LET, links)
-- Meant for the seeded dataset (database/seed). On an empty database only the DEMO records answer.

-- @title Filter, sort and page
-- Purpose: page 2 of the riskiest customers, 5 per page.
SELECT customerId, fullName, riskLevel, riskScore FROM Customer WHERE accountStatus = 'ACTIVE' ORDER BY riskScore DESC, customerId SKIP 5 LIMIT 5;

-- @title Case-insensitive lookup through an index
-- COLLATE ci on Customer.email makes capital letters irrelevant.
-- @expect-rows 1
SELECT customerId, fullName FROM Customer WHERE email = 'ANA.DEMO@EXAMPLE.COM';

-- @title Range and list conditions
SELECT transactionId, amount, timestamp, transactionType FROM Transaction WHERE amount BETWEEN 9000 AND 10000 AND transactionType IN ['TRANSFER', 'PAYMENT'] ORDER BY amount DESC LIMIT 10;

-- @title Dates
SELECT transactionId, timestamp, timestamp.format('EEEE') AS weekday FROM Transaction WHERE timestamp >= '2026-11-30 00:00:00' ORDER BY timestamp LIMIT 5;

-- @title Follow relationships without a JOIN
-- Expected: Ana Demo, her account and the devices she uses.
-- @expect-rows 1
SELECT fullName, out('OWNS').accountId AS accounts, out('USES_DEVICE').deviceType AS devices, out('ACCESSED_FROM').ipAddress AS addresses FROM Customer WHERE customerId = 'DEMO-C1';

-- @title Group with several measures
SELECT transactionType, count(*) AS transactions, sum(amount) AS volume, avg(amount) AS average, max(amount) AS largest FROM Transaction WHERE transactionStatus = 'COMPLETED' GROUP BY transactionType ORDER BY volume DESC;

-- @title Filter after grouping
-- OrientDB has no HAVING; a surrounding SELECT does the same.
SELECT FROM (SELECT country, count(*) AS addresses FROM IPAddress WHERE isProxy = true GROUP BY country) WHERE addresses >= 5 ORDER BY addresses DESC;

-- @title Subquery with LET
-- Purpose: transactions far above the average, with the average shown next to them.
SELECT transactionId, amount, $average[0].value AS average FROM Transaction LET $average = (SELECT avg(amount) AS value FROM Transaction WHERE transactionStatus = 'COMPLETED') WHERE amount > 40000 ORDER BY amount DESC LIMIT 5;

-- @title Search inside flexible documents
SELECT transactionId, amount, metadata.reference AS reference FROM Transaction WHERE metadata.reference = 'investment' ORDER BY amount DESC LIMIT 5;

-- @title Turn a list into rows (UNWIND)
-- Expected: one row per reason behind the assessment of DEMO-A1.
SELECT account, reason.name AS reason, reason.points AS points FROM (SELECT subject.accountId AS account, indicators AS reason FROM RiskAssessment WHERE subject.accountId = 'DEMO-A1' UNWIND reason);

-- @title Read all edges at once through their common base class
SELECT @class AS relationship, count(*) AS edges FROM Relationship GROUP BY @class ORDER BY edges DESC;
