-- 15 DATABASE VALIDATION
-- Each integrity query lists violations, so the correct answer is zero rows.

-- @title Record counts
SELECT @class AS class, count(*) AS records FROM GraphEntity GROUP BY @class ORDER BY class;
SELECT @class AS class, count(*) AS records FROM Relationship GROUP BY @class ORDER BY class;

-- @title Accounts without exactly one owner
-- @expect-rows 0
SELECT accountId FROM Account WHERE inE('OWNS').size() <> 1;

-- @title Transactions with the wrong parties
-- A transfer or payment has one sender and one receiver. Cash has only the account's side:
-- a withdrawal has no receiver and a deposit has no sender.
-- @expect-rows 0
SELECT transactionId FROM Transaction WHERE (transactionType IN ['TRANSFER', 'PAYMENT'] AND (inE('INITIATED').size() <> 1 OR outE('RECEIVED_BY').size() <> 1)) OR (transactionType = 'WITHDRAWAL' AND (inE('INITIATED').size() <> 1 OR outE('RECEIVED_BY').size() <> 0)) OR (transactionType = 'DEPOSIT' AND (inE('INITIATED').size() <> 0 OR outE('RECEIVED_BY').size() <> 1));

-- @title Balances that do not follow from the transactions
-- opening balance + completed receipts - completed payments = current balance (demo accounts have no opening balance)
-- @expect-rows 0
SELECT FROM (SELECT accountId, currentBalance, openingBalance + ifnull($received[0].total, 0) - ifnull($sent[0].total, 0) - currentBalance AS difference FROM Account LET $received = (SELECT sum(amount) AS total FROM (SELECT expand(in('RECEIVED_BY')) FROM $parent.$current) WHERE transactionStatus = 'COMPLETED'), $sent = (SELECT sum(amount) AS total FROM (SELECT expand(out('INITIATED')) FROM $parent.$current) WHERE transactionStatus = 'COMPLETED') WHERE openingBalance IS NOT NULL) WHERE difference > 0.005 OR difference < -0.005;

-- @title RECEIVED_BY edges that end at neither an account nor a merchant
-- @expect-rows 0
SELECT FROM RECEIVED_BY WHERE in.@class NOT IN ['Account', 'Merchant'];

-- @title Alerts raised by something other than a customer, account or transaction
-- @expect-rows 0
SELECT FROM GENERATED_ALERT WHERE out.@class NOT IN ['Customer', 'Account', 'Transaction'];

-- @title Edges with a missing end
-- @expect-rows 0
SELECT FROM Relationship WHERE out IS NULL OR in IS NULL OR out.@rid IS NULL OR in.@rid IS NULL;

-- @title Both ends of every edge agree with the vertices
-- An edge is stored three times: as a record, in its source vertex and in its target vertex.
-- Expected: edgeRecords = outgoing = incoming, so exactly one row comes back.
-- @expect-rows 1
SELECT FROM (SELECT sum(outE().size()) AS outgoing, sum(inE().size()) AS incoming, $edges[0].n AS edgeRecords FROM GraphEntity LET $edges = (SELECT count(*) AS n FROM Relationship)) WHERE outgoing = incoming AND outgoing = edgeRecords;

-- @title Summary edges that disagree with the individual transfers
-- Groups the transactions per account pair, then looks up the pair's edge through its unique index.
-- @expect-rows 0
SELECT FROM (SELECT sender.accountId AS senderId, receiver.accountId AS receiverId, transfers, $edge[0].transferCount AS storedCount, total - $edge[0].totalAmount AS difference FROM (SELECT in('INITIATED')[0].@rid AS sender, out('RECEIVED_BY')[0].@rid AS receiver, count(*) AS transfers, sum(amount) AS total FROM Transaction WHERE transactionType = 'TRANSFER' AND transactionStatus = 'COMPLETED' GROUP BY in('INITIATED')[0].@rid, out('RECEIVED_BY')[0].@rid) LET $edge = (SELECT transferCount, totalAmount FROM TRANSFERS_TO WHERE out = $parent.$current.sender AND in = $parent.$current.receiver)) WHERE storedCount IS NULL OR storedCount <> transfers OR difference > 0.005 OR difference < -0.005;

-- @title Transfers that have no summary edge at all
-- Expected: both totals are equal, so exactly one row comes back.
-- @expect-rows 1
SELECT FROM (SELECT sum(transferCount) AS summarised, $tx[0].n AS transfers FROM TRANSFERS_TO LET $tx = (SELECT count(*) AS n FROM Transaction WHERE transactionType = 'TRANSFER' AND transactionStatus = 'COMPLETED')) WHERE summarised = transfers;

-- @title Money sent from an account to itself
-- @expect-rows 0
SELECT FROM TRANSFERS_TO WHERE out = in;

-- @title Transactions in another currency than the account they touch
-- Merchants have no currency, and cash has only one side, so a missing currency counts as equal.
-- @expect-rows 0
SELECT transactionId FROM Transaction WHERE ifnull(in('INITIATED')[0].currency, currency) <> currency OR ifnull(out('RECEIVED_BY')[0].currency, currency) <> currency;

-- @title Devices and addresses last seen before they were first seen
-- @expect-rows 0
SELECT deviceId FROM Device WHERE lastSeen < firstSeen;
-- @expect-rows 0
SELECT ipId FROM IPAddress WHERE lastSeen < firstSeen;

-- @title Indexes per type
-- Expected: 36 unique and 15 non-unique application indexes (OrientDB's own O... indexes excluded).
SELECT type, count(*) AS indexes FROM (SELECT expand(indexes) FROM metadata:indexmanager) WHERE NOT (name LIKE 'OUser%' OR name LIKE 'ORole%' OR name LIKE 'OFunction%' OR name LIKE 'OSecurity%' OR name LIKE 'OSequence%' OR name LIKE 'OSchedule%') GROUP BY type ORDER BY type;
