import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { RecordText } from "@/components/ui/record-text";
import { RiskLevel, Status } from "@/components/ui/risk";
import { RuleMark } from "@/components/ui/rule-mark";
import type { Column } from "@/components/ui/table";
import { alertName, formatDate, formatDateTime, formatMoney, label } from "@/lib/format";
import type { Account, AlertSummary, CaseSummary, Customer, Transaction } from "@/lib/types";
import { cn } from "@/lib/utils";

export const pathTo = {
  customer: (id: string) => `/customers/${encodeURIComponent(id)}`,
  account: (id: string) => `/accounts/${encodeURIComponent(id)}`,
  transaction: (id: string) => `/transactions/${encodeURIComponent(id)}`,
  alert: (id: string) => `/alerts/${encodeURIComponent(id)}`,
  case: (id: string) => `/cases/${encodeURIComponent(id)}`,
};

export function IdLink({ kind, id }: { kind: keyof typeof pathTo; id: string }) {
  return (
    <Link href={pathTo[kind](id)} className="link mono whitespace-nowrap">
      {id}
    </Link>
  );
}

export const Money = ({ value, currency, sign }: { value: number; currency?: string; sign?: "+" | "−" }) => (
  <span className={cn("mono whitespace-nowrap", sign === "+" && "font-medium")}>
    {sign}
    {formatMoney(value, currency)}
  </span>
);

const Two = ({ first, second }: { first: ReactNode; second: ReactNode }) => (
  <>
    <span className="block">{first}</span>
    <span className="block text-xs text-faint">{second}</span>
  </>
);

export const customerColumns: Column<Customer>[] = [
  {
    header: "Customer",
    cell: (row) => (
      <Two
        first={
          <Link href={pathTo.customer(row.customerId)} className="font-medium hover:underline">
            {row.fullName}
          </Link>
        }
        second={<span className="mono">{row.customerId}</span>}
      />
    ),
  },
  { header: "Risk", cell: (row) => <RiskLevel level={row.riskLevel} score={row.riskScore} /> },
  { header: "E-mail", cell: (row) => <span className="text-muted">{row.email}</span>, extra: true },
  { header: "Accounts", cell: (row) => <span className="mono">{row.accountCount}</span>, right: true },
  { header: "Status", cell: (row) => <Status value={row.accountStatus} /> },
  { header: "Customer since", cell: (row) => <span className="text-muted">{formatDate(row.registrationDate)}</span>, extra: true },
];

export const accountColumns: Column<Account>[] = [
  {
    header: "Account",
    cell: (row) => <Two first={<IdLink kind="account" id={row.accountId} />} second={<span className="mono">{row.accountNumber}</span>} />,
  },
  {
    header: "Owner",
    cell: (row) =>
      row.customerId ? (
        <Link href={pathTo.customer(row.customerId)} className="hover:underline">
          {row.customerName}
        </Link>
      ) : (
        "–"
      ),
  },
  { header: "Risk", cell: (row) => <RiskLevel level={row.riskCategory} score={row.riskScore} /> },
  { header: "Type", cell: (row) => <span className="text-muted">{label(row.accountType)}</span>, extra: true },
  { header: "Balance", cell: (row) => <Money value={row.currentBalance} currency={row.currency} />, right: true },
  { header: "Status", cell: (row) => <Status value={row.accountStatus} />, extra: true },
  { header: "Last activity", cell: (row) => <span className="text-muted">{formatDate(row.lastActivityAt)}</span>, extra: true },
];

const Party = ({ account, merchant, none }: { account: string | null; merchant?: string | null; none: string }) =>
  account ? <IdLink kind="account" id={account} /> : <span className="text-muted">{merchant ?? none}</span>;

/** For a list that belongs to one account, amounts get a sign seen from that account. */
export function transactionColumns(own?: string): Column<Transaction>[] {
  return [
    { header: "Transaction", cell: (row) => <IdLink kind="transaction" id={row.transactionId} /> },
    { header: "Time", cell: (row) => <span className="whitespace-nowrap text-muted tabular-nums">{formatDateTime(row.timestamp)}</span> },
    {
      header: "From and to",
      cell: (row) => (
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Party account={row.senderAccount} none="Cash or external" />
          <ArrowRight className="size-3.5 shrink-0 text-faint" aria-label="to" />
          <Party account={row.receiverAccount} merchant={row.merchantName} none="Cash" />
        </span>
      ),
    },
    { header: "Type", cell: (row) => <Two first={label(row.transactionType)} second={label(row.channel)} />, extra: true },
    {
      header: "Amount",
      right: true,
      cell: (row) => (
        <Money value={row.amount} currency={row.currency} sign={own ? (row.senderAccount === own ? "−" : "+") : undefined} />
      ),
    },
    { header: "Status", cell: (row) => <Status value={row.transactionStatus} /> },
    { header: "Risk", cell: (row) => <RiskLevel level={row.riskCategory ?? "LOW"} score={row.riskScore ?? 0} /> },
  ];
}

export const alertColumns: Column<AlertSummary>[] = [
  {
    header: "Alert",
    cell: (row) => (
      <span className="flex gap-3">
        <span className="text-muted">
          <RuleMark name={row.alertType} />
        </span>
        <span className="min-w-0">
          <Link href={pathTo.alert(row.alertId)} className="font-semibold hover:underline">
            {alertName(row.alertType)}
          </Link>
          <span className="line-clamp-2 max-w-prose text-[13px] text-muted">
            <RecordText links={false}>{row.description}</RecordText>
          </span>
        </span>
      </span>
    ),
  },
  { header: "Severity", cell: (row) => <RiskLevel level={row.severity} /> },
  { header: "Status", cell: (row) => <Status value={row.status} /> },
  { header: "Raised", cell: (row) => <span className="whitespace-nowrap text-muted">{formatDate(row.createdAt)}</span>, extra: true },
];

export const caseColumns: Column<CaseSummary>[] = [
  {
    header: "Investigation",
    cell: (row) => (
      <Two
        first={
          <Link href={pathTo.case(row.caseId)} className="font-medium hover:underline">
            {row.title}
          </Link>
        }
        second={<span className="mono">{row.caseId}</span>}
      />
    ),
  },
  { header: "Priority", cell: (row) => <RiskLevel level={row.priority} /> },
  { header: "Status", cell: (row) => <Status value={row.status} /> },
];
