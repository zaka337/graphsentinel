/** The API's answers, as defined in backend/app/schemas. */

export type Role = "ADMINISTRATOR" | "INVESTIGATOR" | "AUDITOR";
export type Risk = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type CaseStatus = "OPEN" | "UNDER_REVIEW" | "ESCALATED" | "RESOLVED" | "CLOSED";
export type AlertStatus = "NEW" | "REVIEWED" | "LINKED" | "RESOLVED";

export const RISKS: Risk[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
export const CASE_STATUSES: CaseStatus[] = ["OPEN", "UNDER_REVIEW", "ESCALATED", "RESOLVED", "CLOSED"];
export const ALERT_STATUSES: AlertStatus[] = ["NEW", "REVIEWED", "LINKED", "RESOLVED"];
export const ROLES: Role[] = ["ADMINISTRATOR", "INVESTIGATOR", "AUDITOR"];

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface User {
  userId: string;
  fullName: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  lastLogin: string | null;
}

export interface Indicator {
  rule: string;
  name: string;
  points: number;
  occurrences: number;
  explanations: string[];
}

export interface Assessment {
  score: number;
  category: Risk;
  assessedAt: string;
  indicators: Partial<Indicator>[];
}

export interface AlertSummary {
  alertId: string;
  alertType: string;
  severity: Risk;
  status: AlertStatus;
  riskScore: number;
  description: string;
  createdAt: string;
}

export interface AlertRow extends AlertSummary {
  rule: string | null;
  caseId: string | null;
}

export interface CaseSummary {
  caseId: string;
  title: string;
  priority: Risk;
  status: CaseStatus;
  riskScore: number | null;
  createdAt: string | null;
}

export interface CaseRow extends CaseSummary {
  updatedAt: string | null;
  investigatorId: string | null;
  investigatorName: string | null;
  alertCount: number;
}

interface RiskContext {
  alerts: AlertSummary[];
  investigations: CaseSummary[];
  assessment: Assessment | null;
}

export interface Customer {
  customerId: string;
  fullName: string;
  email: string;
  riskLevel: Risk;
  riskScore: number | null;
  accountStatus: string;
  registrationDate: string;
  accountCount: number;
}

export interface Account {
  accountId: string;
  accountNumber: string;
  accountType: string;
  currency: string;
  currentBalance: number;
  accountStatus: string;
  openedAt: string;
  lastActivityAt: string | null;
  riskScore: number | null;
  riskCategory: Risk | null;
  customerId: string | null;
  customerName: string | null;
}

export interface Transaction {
  transactionId: string;
  amount: number;
  currency: string;
  transactionType: string;
  transactionStatus: string;
  timestamp: string;
  channel: string;
  riskScore: number | null;
  riskCategory: Risk | null;
  senderAccount: string | null;
  receiverAccount: string | null;
  merchantId: string | null;
  merchantName: string | null;
}

export interface CustomerDetail extends Customer, RiskContext {
  phone: string | null;
  nationalIdReference: string;
  dateOfBirth: string | null;
  accounts: Account[];
  devices: {
    deviceId: string;
    deviceType: string;
    operatingSystem: string | null;
    browser: string | null;
    lastSeen: string;
    customerCount: number;
  }[];
  addresses: {
    ipId: string;
    ipAddress: string;
    country: string;
    city: string | null;
    isProxy: boolean;
    lastSeen: string;
    customerCount: number;
  }[];
  associates: { customerId: string; fullName: string; relationshipType: string | null; confidence: number | null }[];
  deviceSharers: { customerId: string; fullName: string; sharedDevices: number }[];
}

export interface MoneyTotals {
  transactions: number;
  total: number | null;
  largest: number | null;
}

export interface AccountDetail extends Account, RiskContext {
  openingBalance: number | null;
  sent: MoneyTotals;
  received: MoneyTotals;
  connectedAccounts: {
    accountId: string;
    customerName: string | null;
    riskScore: number | null;
    direction: "in" | "out";
    transferCount: number;
    totalAmount: number;
    lastTransferAt: string | null;
  }[];
}

export interface ActivityDay {
  day: string;
  sent: number;
  received: number;
  transactions: number;
}

export interface TransactionDetail extends Transaction, RiskContext {
  description: string | null;
  metadata: Record<string, unknown> | null;
  sender: Account | null;
  receiver: Account | null;
}

interface Related {
  customers: Customer[];
  accounts: Account[];
  transactions: Transaction[];
}

export interface AlertDetail extends AlertRow, Related {
  details: Record<string, unknown> | null;
}

export interface CaseDetail extends CaseRow, Related {
  description: string | null;
  resolution: string | null;
  nextStatuses: CaseStatus[];
  alerts: AlertSummary[];
  evidence: {
    evidenceId: string;
    evidenceType: string;
    description: string;
    source: string | null;
    createdAt: string | null;
  }[];
  timeline: { at: string; kind: "STATUS" | "NOTE" | "EVIDENCE" | "ALERT" | "CHANGE"; text: string; by: string | null }[];
}

export interface Investigator {
  investigatorId: string;
  name: string;
  email: string;
  department: string | null;
  openCases: number;
}

export interface Dashboard {
  totals: {
    customers: number;
    accounts: number;
    transactions: number;
    volume: number;
    activeInvestigations: number;
    highRiskAlerts: number;
    suspiciousAccounts: number;
  };
  riskDistribution: { category: Risk; customers: number; accounts: number }[];
  activity: { day: string; transactions: number; volume: number; flagged: number }[];
  alertsByType: { alertType: string; open: number; resolved: number }[];
  casesByStatus: { status: CaseStatus; cases: number }[];
  recentInvestigations: CaseRow[];
  recentAlerts: AlertRow[];
}

export interface SearchHit {
  kind: "customer" | "account" | "transaction" | "alert" | "case";
  id: string;
  title: string;
  detail: string;
}

export interface RiskRule {
  ruleId: string;
  name: string;
  description: string;
  severity: Risk;
  points: number;
  enabled: boolean;
  parameters: Record<string, number>;
}

export interface RunSummary {
  findingsPerRule: Record<string, number>;
  assessed: Record<string, number>;
  customerCategories: Record<string, number>;
  newAlerts: number;
  seconds: number;
}

export interface AuditEvent {
  eventId: string;
  eventType: string;
  actor: string;
  occurredAt: string;
  details: Record<string, unknown> | null;
}

export type NodeKind =
  | "customer"
  | "account"
  | "transaction"
  | "merchant"
  | "device"
  | "address"
  | "alert"
  | "case"
  | "evidence"
  | "investigator";

export interface GraphNode {
  key: string;
  kind: NodeKind;
  id: string;
  label: string;
  /** Steps from the start; null for nodes that a path or an expansion added. */
  depth: number | null;
  /** All relationships in the database, shown or not. */
  degree: number;
  riskScore: number | null;
  category: Risk | null;
  status: string | null;
  properties: Record<string, string | number | boolean>;
}

export interface GraphEdge {
  key: string;
  type: string;
  source: string;
  target: string;
  properties: Record<string, string | number | boolean>;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface Neighbourhood extends Graph {
  root: string;
  truncated: boolean;
}

export interface GraphPath extends Graph {
  found: boolean;
  steps: string[];
}

export interface GraphHit {
  kind: NodeKind;
  id: string;
  label: string;
}

export interface GraphTotals {
  nodes: Partial<Record<NodeKind, number>>;
  edges: Record<string, number>;
}

export interface LabQuery {
  id: string;
  name: string;
  purpose: string;
  explanation: string;
  expected: string;
  technique: string;
  statements: { label: string | null; sql: string }[];
  parameters: { name: string; label: string; default: number | string; low: number | null; high: number | null }[];
}

export interface LabResult {
  label: string | null;
  sql: string;
  executionMs: number;
  repetitions: number;
  records: number;
  columns: string[];
  rows: Record<string, unknown>[];
  plan: string;
}

export interface LabOutcome {
  id: string;
  parameters: Record<string, number | string>;
  results: LabResult[];
}

export interface BenchmarkSize {
  customers: number;
  vertices: number;
  edges: number;
  transactions: number;
  loadSeconds: number;
  recordsPerSecond: number;
}

export interface Measurement {
  group: string;
  key: string;
  title: string;
  customers: number;
  index: string;
  query: string;
  executions: number;
  avgMs: number;
  minMs: number;
  medianMs: number;
  maxMs: number;
  resultCount: number;
}

export interface BenchmarkRun {
  runId: string;
  startedAt: string;
  environment: Record<string, string>;
  sizes: BenchmarkSize[];
  results: Measurement[];
}
