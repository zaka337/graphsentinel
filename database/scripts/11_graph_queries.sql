-- 11 GRAPH QUERIES (MATCH, TRAVERSE, expand, shortestPath)
-- Expected results refer to the DEMO scenario of scripts 05 and 06.
--
-- Rule for this project: no $matched inside a MATCH filter. On larger data 3.2.58 can evaluate it
-- against the next row and return wrong combinations (see docs/TECHNICAL_RESEARCH.md). MATCH describes
-- the structure; comparisons between steps go into the WHERE of a surrounding SELECT.

-- @title One hop: accounts owned by a customer
-- @expect-rows 1
SELECT expand(out('OWNS')) FROM Customer WHERE customerId = 'DEMO-C1';

-- @title Customers sharing a device
-- Purpose: a classic sign of one person behind several identities.
-- Expected: DEMO-D1 with Ana, Ben and Cara.
-- @expect-rows 1
SELECT deviceId, in('USES_DEVICE').fullName AS customers FROM Device WHERE in('USES_DEVICE').size() > 1 AND deviceId LIKE 'DEMO-%';

-- @title The same question as a pattern (MATCH)
-- Expected: three pairs. Comparing the two names' keys keeps each pair once.
-- @expect-rows 3
SELECT customerA, customerB, device FROM (MATCH {class: Customer, as: a, where: (customerId LIKE 'DEMO-%')} -USES_DEVICE-> {as: d} <-USES_DEVICE- {class: Customer, as: b} RETURN a.customerId AS idA, b.customerId AS idB, a.fullName AS customerA, b.fullName AS customerB, d.deviceId AS device) WHERE idA < idB;

-- @title Follow the money: every account reachable within three transfers
-- Expected: from Dan's account: A1 (depth 1), A2 (depth 2), A3 (depth 3).
-- @expect-rows 3
SELECT accountId, $depth AS hops FROM (TRAVERSE out('TRANSFERS_TO') FROM (SELECT FROM Account WHERE accountId = 'DEMO-A4') MAXDEPTH 3 STRATEGY BREADTH_FIRST) WHERE $depth > 0;

-- @title Circular transfers through three accounts
-- Purpose: money that returns to its origin. The pattern closes on the alias it started from.
-- Expected: one ring, A1 -> A2 -> A3 -> A1.
-- @expect-rows 1
SELECT FROM (MATCH {class: Account, as: a, where: (accountId LIKE 'DEMO-%')} -TRANSFERS_TO-> {as: b} -TRANSFERS_TO-> {as: c} -TRANSFERS_TO-> {as: a} RETURN a.accountId AS first, b.accountId AS second, c.accountId AS third) WHERE first < second AND first < third;

-- @title Shortest path between two customers
-- Purpose: "how are these two people connected?" across all edge types, in either direction.
-- Expected: Ana and Dan are linked through their accounts: C1, A1, A4, C4 (or through T4).
SELECT expand(path) FROM (SELECT shortestPath((SELECT FROM Customer WHERE customerId = 'DEMO-C1'), (SELECT FROM Customer WHERE customerId = 'DEMO-C4'), 'BOTH') AS path);

-- @title Everything connected to a case
-- Expected: from the case back through its alert to the flagged account, its owner and the device.
MATCH {class: Investigation, as: i, where: (caseId = 'DEMO-CASE1')} <-INVESTIGATED_IN- {as: al} <-GENERATED_ALERT- {class: Account, as: ac} <-OWNS- {as: c} -USES_DEVICE-> {as: d} RETURN i.caseId AS caseId, al.alertType AS alert, ac.accountId AS account, c.fullName AS customer, d.deviceId AS device;

-- @title Negative condition: device users nobody has linked to Ana yet
-- Note: MATCH also has an experimental NOT {...} pattern. In 3.2.58 it does not tie 'b' to the row being
-- matched: one ASSOCIATED_WITH edge from Ana to anybody removes every row. The explicit test below is correct.
-- Expected: Cara only. Ben already has an ASSOCIATED_WITH edge.
-- @expect-rows 1
MATCH {class: Customer, as: a, where: (customerId = 'DEMO-C1')} -USES_DEVICE-> {as: d} <-USES_DEVICE- {as: b, where: (customerId <> 'DEMO-C1' AND NOT (both('ASSOCIATED_WITH').customerId CONTAINS 'DEMO-C1'))} RETURN b.fullName AS unlinked;

-- @title Execution plan of the ring query
EXPLAIN MATCH {class: Account, as: a, where: (accountId = 'DEMO-A1')} -TRANSFERS_TO-> {as: b} -TRANSFERS_TO-> {as: c} -TRANSFERS_TO-> {as: a} RETURN a.accountId, b.accountId, c.accountId;
