-- 04 INDEXES (DDL: CREATE INDEX, DROP INDEX, REBUILD INDEX)
-- UNIQUE indexes enforce identity; NOTUNIQUE indexes speed up filters, sorts and joins on values.
-- Edges themselves need no index for traversal: each vertex stores direct links to its edges.

-- @title Unique business keys
CREATE INDEX Customer.customerId IF NOT EXISTS UNIQUE;
CREATE INDEX Customer.email IF NOT EXISTS UNIQUE;
-- One person is one customer: a second registration with the same national ID is refused.
CREATE INDEX Customer.nationalIdReference IF NOT EXISTS UNIQUE;
CREATE INDEX Account.accountId IF NOT EXISTS UNIQUE;
CREATE INDEX Account.accountNumber IF NOT EXISTS UNIQUE;
CREATE INDEX Transaction.transactionId IF NOT EXISTS UNIQUE;
CREATE INDEX Merchant.merchantId IF NOT EXISTS UNIQUE;
CREATE INDEX Device.deviceId IF NOT EXISTS UNIQUE;
CREATE INDEX Device.deviceFingerprint IF NOT EXISTS UNIQUE;
CREATE INDEX IPAddress.ipId IF NOT EXISTS UNIQUE;
CREATE INDEX IPAddress.ipAddress IF NOT EXISTS UNIQUE;
CREATE INDEX Alert.alertId IF NOT EXISTS UNIQUE;
CREATE INDEX Investigation.caseId IF NOT EXISTS UNIQUE;
CREATE INDEX Investigator.investigatorId IF NOT EXISTS UNIQUE;
CREATE INDEX Investigator.email IF NOT EXISTS UNIQUE;
CREATE INDEX Evidence.evidenceId IF NOT EXISTS UNIQUE;
CREATE INDEX ApplicationUser.userId IF NOT EXISTS UNIQUE;
CREATE INDEX ApplicationUser.email IF NOT EXISTS UNIQUE;
CREATE INDEX UserSession.sessionId IF NOT EXISTS UNIQUE;
CREATE INDEX AuditEvent.eventId IF NOT EXISTS UNIQUE;
CREATE INDEX RiskAssessment.assessmentId IF NOT EXISTS UNIQUE;
CREATE INDEX RiskRule.ruleId IF NOT EXISTS UNIQUE;
CREATE INDEX BenchmarkRun.runId IF NOT EXISTS UNIQUE;

-- @title Unique relationships
-- Purpose: at most one edge of a kind between the same two vertices.
CREATE INDEX OWNS_unique_pair IF NOT EXISTS ON OWNS (out, in) UNIQUE;
CREATE INDEX INITIATED_unique_pair IF NOT EXISTS ON INITIATED (out, in) UNIQUE;
CREATE INDEX RECEIVED_BY_unique_pair IF NOT EXISTS ON RECEIVED_BY (out, in) UNIQUE;
CREATE INDEX TRANSFERS_TO_unique_pair IF NOT EXISTS ON TRANSFERS_TO (out, in) UNIQUE;
CREATE INDEX PAYS_unique_pair IF NOT EXISTS ON PAYS (out, in) UNIQUE;
CREATE INDEX USES_DEVICE_unique_pair IF NOT EXISTS ON USES_DEVICE (out, in) UNIQUE;
CREATE INDEX ACCESSED_FROM_unique_pair IF NOT EXISTS ON ACCESSED_FROM (out, in) UNIQUE;
CREATE INDEX LOCATED_AT_unique_pair IF NOT EXISTS ON LOCATED_AT (out, in) UNIQUE;
CREATE INDEX ASSOCIATED_WITH_unique_pair IF NOT EXISTS ON ASSOCIATED_WITH (out, in) UNIQUE;
CREATE INDEX GENERATED_ALERT_unique_pair IF NOT EXISTS ON GENERATED_ALERT (out, in) UNIQUE;
CREATE INDEX INVESTIGATED_IN_unique_pair IF NOT EXISTS ON INVESTIGATED_IN (out, in) UNIQUE;
CREATE INDEX ASSIGNED_TO_unique_pair IF NOT EXISTS ON ASSIGNED_TO (out, in) UNIQUE;
CREATE INDEX CONTAINS_EVIDENCE_unique_pair IF NOT EXISTS ON CONTAINS_EVIDENCE (out, in) UNIQUE;

-- @title Indexes for filtering and sorting
CREATE INDEX Customer.fullName IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Customer.riskLevel IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Customer.riskScore IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Account.riskScore IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Account.accountStatus IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Transaction.timestamp IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Transaction.amount IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Transaction.riskScore IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Alert.severity IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Alert.status IF NOT EXISTS NOTUNIQUE;
CREATE INDEX Investigation.status IF NOT EXISTS NOTUNIQUE;
CREATE INDEX UserSession.user IF NOT EXISTS NOTUNIQUE;
CREATE INDEX AuditEvent.occurredAt IF NOT EXISTS NOTUNIQUE;
CREATE INDEX RiskAssessment.subject IF NOT EXISTS NOTUNIQUE;

-- @title Composite index: one status, newest first
CREATE INDEX Transaction_status_time IF NOT EXISTS ON Transaction (transactionStatus, timestamp) NOTUNIQUE;

-- @title DROP INDEX and REBUILD INDEX on a temporary index
CREATE INDEX Merchant_category_demo IF NOT EXISTS ON Merchant (category) NOTUNIQUE;
REBUILD INDEX Merchant_category_demo;
DROP INDEX Merchant_category_demo;

-- @title Proof that a lookup uses the index
-- Expected: the plan starts with FETCH FROM INDEX, not FETCH FROM CLASS.
EXPLAIN SELECT FROM Customer WHERE customerId = 'DEMO-C1';

-- @title Contrast: a filter without an index
-- Expected: FETCH FROM CLASS, a scan of every Customer.
EXPLAIN SELECT FROM Customer WHERE phone = '+1-555-0101';
