-- 12 ADVANCED ANALYTICS (aggregation, multi-hop analysis, plans and timings)
-- Meant for the seeded dataset after the risk engine has run (database/seed/README.md).

-- @title Transactions per day
SELECT day, count(*) AS transactions, sum(amount) AS volume FROM (SELECT timestamp.format('yyyy-MM-dd') AS day, amount FROM Transaction WHERE transactionStatus = 'COMPLETED') GROUP BY day ORDER BY day DESC LIMIT 7;

-- @title Volume by month and channel
SELECT month, channel, count(*) AS transactions, sum(amount) AS volume FROM (SELECT timestamp.format('yyyy-MM') AS month, channel, amount FROM Transaction WHERE transactionStatus = 'COMPLETED') GROUP BY month, channel ORDER BY month DESC, volume DESC LIMIT 10;

-- @title Risk distribution of customers
SELECT riskLevel, count(*) AS customers, avg(riskScore) AS averageScore FROM Customer GROUP BY riskLevel ORDER BY averageScore DESC;

-- @title Accounts at the centre of the transfer network
-- Purpose: the number of different partners is the vertex degree. No join, just the size of the edge lists.
SELECT accountId, in('OWNS')[0].fullName AS owner, both('TRANSFERS_TO').size() AS partners, in('TRANSFERS_TO').size() AS senders, out('TRANSFERS_TO').size() AS receivers FROM Account ORDER BY partners DESC, accountId LIMIT 10;

-- @title Devices used by several customers
SELECT deviceId, deviceType, in('USES_DEVICE').size() AS customers, in('USES_DEVICE').riskScore AS scores FROM Device WHERE in('USES_DEVICE').size() > 2 ORDER BY customers DESC, deviceId LIMIT 10;

-- @title Proxy addresses shared by several customers
SELECT ipAddress, country, in('ACCESSED_FROM').size() AS customers FROM IPAddress WHERE isProxy = true AND in('ACCESSED_FROM').size() > 2 ORDER BY customers DESC, ipAddress LIMIT 10;

-- @title Customers sharing BOTH a device and a proxy
-- Purpose: combining two weak signals gives a strong one. Two paths must connect the same pair.
-- Expected on the seeded data: one group of four customers and the three DEMO customers. All other
-- groups share only a device or only a proxy.
SELECT customerA, customerB, device, proxy FROM (MATCH {class: Customer, as: a} -USES_DEVICE-> {as: d} <-USES_DEVICE- {class: Customer, as: b} -ACCESSED_FROM-> {class: IPAddress, as: p, where: (isProxy = true)} <-ACCESSED_FROM- {as: a} RETURN a.customerId AS customerA, b.customerId AS customerB, d.deviceId AS device, p.ipAddress AS proxy) WHERE customerA < customerB ORDER BY device, customerA, customerB LIMIT 30;

-- @title How far does money travel from a flagged account?
-- Expected: the number of accounts first reached at each distance from the riskiest account.
SELECT hops, count(*) AS accounts FROM (SELECT $depth AS hops FROM (TRAVERSE out('TRANSFERS_TO') FROM (SELECT FROM Account ORDER BY riskScore DESC, accountId LIMIT 1) MAXDEPTH 4 STRATEGY BREADTH_FIRST)) GROUP BY hops ORDER BY hops;

-- @title Alerts per rule
SELECT alertType, severity, count(*) AS alerts, max(riskScore) AS highestScore FROM Alert GROUP BY alertType, severity ORDER BY alerts DESC;

-- @title Workload per investigator
SELECT name, in('ASSIGNED_TO').size() AS cases, in('ASSIGNED_TO')[status = 'OPEN'].size() AS open, in('ASSIGNED_TO')[status = 'ESCALATED'].size() AS escalated FROM Investigator ORDER BY cases DESC, name;

-- @title Plan and timing of a composite index
-- PROFILE runs the statement and adds the time each step took, in microseconds.
PROFILE SELECT FROM Transaction WHERE transactionStatus = 'FAILED' AND timestamp > '2026-11-01 00:00:00';

-- @title The same question without a usable index
-- .toUpperCase() hides the property from the index, so every transaction is read.
PROFILE SELECT FROM Transaction WHERE transactionStatus.toUpperCase() = 'FAILED' AND timestamp.asString() > '2026-11-01 00:00:00';
