-- 14 TRANSACTIONS (BEGIN, COMMIT RETRY, ROLLBACK)
-- OrientDB uses optimistic MVCC: every record has a @version, and a commit fails if a record changed
-- since it was read. COMMIT RETRY n re-runs the whole script in that case.

-- @title Starting balances
-- @expect-rows 2
SELECT accountId, currentBalance FROM Account WHERE accountId IN ['DEMO-A1', 'DEMO-A4'] ORDER BY accountId;

-- @title Commit: a transfer is five writes or none
-- Debit, credit, one Transaction vertex and its two edges.
-- @batch
BEGIN;
LET src = SELECT FROM Account WHERE accountId = 'DEMO-A4';
LET dst = SELECT FROM Account WHERE accountId = 'DEMO-A1';
UPDATE Account SET currentBalance = currentBalance - 100 WHERE accountId = 'DEMO-A4';
UPDATE Account SET currentBalance = currentBalance + 100 WHERE accountId = 'DEMO-A1';
LET tx = CREATE VERTEX Transaction SET transactionId = 'DEMO-TX-COMMIT', amount = 100, currency = 'USD', transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-03-11 09:00:00', channel = 'WEB';
CREATE EDGE INITIATED FROM $src TO $tx;
CREATE EDGE RECEIVED_BY FROM $tx TO $dst;
COMMIT RETRY 10;
RETURN $tx;
-- @end

-- @title After commit: A1 is 100 higher, A4 is 100 lower
-- @expect-rows 2
SELECT accountId, currentBalance FROM Account WHERE accountId IN ['DEMO-A1', 'DEMO-A4'] ORDER BY accountId;

-- @title Rollback: explicitly abandoned
-- @batch
BEGIN;
UPDATE Account SET currentBalance = 0 WHERE accountId = 'DEMO-A4';
ROLLBACK;
RETURN 'rolled back';
-- @end

-- @title Atomicity: the last write is invalid, so the debit before it must vanish too
-- @expect-error
-- @batch
BEGIN;
UPDATE Account SET currentBalance = currentBalance - 5000 WHERE accountId = 'DEMO-A4';
CREATE VERTEX Transaction SET transactionId = 'DEMO-TX-INVALID', amount = -5000, currency = 'USD', transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-03-11 09:05:00', channel = 'WEB';
COMMIT;
-- @end

-- @title Neither failed attempt left a trace
-- Expected: A4 still has its balance from the committed transfer.
-- @expect-rows 1
SELECT accountId, currentBalance FROM Account WHERE accountId = 'DEMO-A4' AND currentBalance = 8100;
-- @expect-rows 0
SELECT FROM Transaction WHERE transactionId = 'DEMO-TX-INVALID';

-- @title Undo the committed example so this script can run again
-- @batch
BEGIN;
UPDATE Account SET currentBalance = currentBalance + 100 WHERE accountId = 'DEMO-A4';
UPDATE Account SET currentBalance = currentBalance - 100 WHERE accountId = 'DEMO-A1';
DELETE VERTEX Transaction WHERE transactionId = 'DEMO-TX-COMMIT';
COMMIT RETRY 10;
RETURN 'restored';
-- @end
