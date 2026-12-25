-- 14 TRANSACTIONS (BEGIN, COMMIT RETRY, ROLLBACK)
-- OrientDB uses optimistic MVCC: every record has a @version, and a commit fails if a record changed
-- since it was read. COMMIT RETRY n re-runs the whole script in that case.

-- @title Starting balances
-- @expect-rows 2
SELECT accountId, currentBalance FROM Account WHERE accountId IN ['DEMO-A1', 'DEMO-A4'] ORDER BY accountId;

-- @title Commit: a transfer is five writes and the running total, or nothing
-- Five writes: debit, credit, one Transaction vertex and its two edges. The sixth updates TRANSFERS_TO.
-- The balance is checked inside the transaction: if it changes meanwhile, COMMIT RETRY checks it again.
-- @batch
BEGIN;
LET src = SELECT FROM Account WHERE accountId = 'DEMO-A4';
LET dst = SELECT FROM Account WHERE accountId = 'DEMO-A1';
IF ($src[0].currentBalance < 100) {
  ROLLBACK;
  RETURN 'refused: not enough money';
}
UPDATE Account SET currentBalance = currentBalance - 100 WHERE accountId = 'DEMO-A4';
UPDATE Account SET currentBalance = currentBalance + 100 WHERE accountId = 'DEMO-A1';
LET tx = CREATE VERTEX Transaction SET transactionId = 'DEMO-TX-COMMIT', amount = 100, currency = 'USD', transactionType = 'TRANSFER', transactionStatus = 'COMPLETED', timestamp = '2024-03-11 09:00:00', channel = 'WEB';
CREATE EDGE INITIATED FROM $src TO $tx;
CREATE EDGE RECEIVED_BY FROM $tx TO $dst;
UPDATE TRANSFERS_TO SET transferCount = transferCount + 1, totalAmount = totalAmount + 100 WHERE out.accountId = 'DEMO-A4' AND in.accountId = 'DEMO-A1';
COMMIT RETRY 10;
RETURN $tx;
-- @end

-- @title After commit: A1 is 100 higher, A4 is 100 lower
-- @expect-rows 2
SELECT accountId, currentBalance FROM Account WHERE accountId IN ['DEMO-A1', 'DEMO-A4'] ORDER BY accountId;

-- @title The running total followed the transfer
-- Expected: 2 transfers, 220 in total (120 before).
-- @expect-rows 1
SELECT out.accountId AS sender, in.accountId AS receiver, transferCount, totalAmount FROM TRANSFERS_TO WHERE out.accountId = 'DEMO-A4' AND in.accountId = 'DEMO-A1' AND transferCount = 2 AND totalAmount = 220;

-- @title Refused: more money than the account holds
-- Expected: 'refused: not enough money', and no debit.
-- @batch
BEGIN;
LET src = SELECT FROM Account WHERE accountId = 'DEMO-A4';
IF ($src[0].currentBalance < 1000000) {
  ROLLBACK;
  RETURN 'refused: not enough money';
}
UPDATE Account SET currentBalance = currentBalance - 1000000 WHERE accountId = 'DEMO-A4';
COMMIT;
RETURN 'paid';
-- @end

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
UPDATE TRANSFERS_TO SET transferCount = transferCount - 1, totalAmount = totalAmount - 100 WHERE out.accountId = 'DEMO-A4' AND in.accountId = 'DEMO-A1';
DELETE VERTEX Transaction WHERE transactionId = 'DEMO-TX-COMMIT';
COMMIT RETRY 10;
RETURN 'restored';
-- @end
