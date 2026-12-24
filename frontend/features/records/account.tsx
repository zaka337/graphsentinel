"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { ChartOrTable, DailyChart, type Series } from "@/components/ui/charts";
import { PageHeader, Panel } from "@/components/ui/layout";
import { RiskLevel, Status } from "@/components/ui/risk";
import { Empty, Failed, Loading } from "@/components/ui/states";
import { type Column, DataTable } from "@/components/ui/table";
import { ExploreButton } from "@/features/graph/explore-button";
import { AssessmentPanel } from "@/features/risk/assessment";
import { useRecord } from "@/hooks/use-page";
import { api } from "@/lib/api";
import { formatDate, formatMoney, formatNumber, label, plural } from "@/lib/format";
import type { AccountDetail, ActivityDay } from "@/lib/types";
import { IdLink, Money, pathTo } from "./columns";
import { TransactionHistory } from "./history";
import { AlertsAndCases } from "./related";

const SERIES: Series<ActivityDay>[] = [
  { key: "received", name: "Received", format: (value) => formatMoney(value) },
  { key: "sent", name: "Sent", format: (value) => formatMoney(value) },
];

type Connected = AccountDetail["connectedAccounts"][number];

const connectedColumns: Column<Connected>[] = [
  { header: "Account", cell: (row) => <IdLink kind="account" id={row.accountId} /> },
  { header: "Owner", cell: (row) => row.customerName ?? "–" },
  {
    header: "Direction",
    cell: (row) => (
      <span className="flex items-center gap-1.5 whitespace-nowrap text-muted">
        {row.direction === "in" ? <ArrowDownLeft className="size-3.5" aria-hidden /> : <ArrowUpRight className="size-3.5" aria-hidden />}
        {row.direction === "in" ? "Received from" : "Sent to"}
      </span>
    ),
  },
  { header: "Transfers", cell: (row) => <span className="mono">{row.transferCount}</span>, right: true },
  { header: "Total", cell: (row) => <Money value={row.totalAmount} />, right: true },
  { header: "Risk", cell: (row) => <span className="mono">{row.riskScore ?? 0}</span>, right: true },
  { header: "Last transfer", cell: (row) => <span className="text-muted">{formatDate(row.lastTransferAt)}</span>, extra: true },
];

export function AccountView({ id }: { id: string }) {
  const { data, error, refetch } = useRecord<AccountDetail>("accounts", id);
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <Loading rows={12} />;
  return (
    <>
      <PageHeader
        title={<span className="mono text-[1em]">{data.accountId}</span>}
        meta={
          <>
            <span>
              {label(data.accountType)} account of{" "}
              {data.customerId ? (
                <Link href={pathTo.customer(data.customerId)} className="link">
                  {data.customerName}
                </Link>
              ) : (
                "an unknown owner"
              )}
            </span>
            <span className="mono">{data.accountNumber}</span>
            <RiskLevel level={data.riskCategory} score={data.riskScore} />
            <Status value={data.accountStatus} />
          </>
        }
        actions={<ExploreButton kind="account" id={data.accountId} />}
      />
      <Balance account={data} />
      <div className="mt-8 grid items-start gap-x-12 gap-y-8 xl:grid-cols-[3fr_2fr]">
        <div className="grid min-w-0 gap-8">
          <Activity id={id} />
          <Panel title="Connected accounts" note={`${data.connectedAccounts.length}, by direct transfers`}>
            <DataTable
              caption="Connected accounts"
              columns={connectedColumns}
              rows={data.connectedAccounts}
              rowKey={(row) => `${row.accountId}-${row.direction}`}
              href={(row) => pathTo.account(row.accountId)}
              empty="This account has no transfers with other accounts."
            />
          </Panel>
        </div>
        <AssessmentPanel assessment={data.assessment} subject="account" />
      </div>
      <div className="mt-8 grid gap-8">
        <TransactionHistory path={`/accounts/${encodeURIComponent(id)}/transactions`} account={id} />
        <AlertsAndCases alerts={data.alerts} cases={data.investigations} />
      </div>
    </>
  );
}

/** Opening balance + received − sent = balance: the same sum the database check makes. */
function Balance({ account }: { account: AccountDetail }) {
  const { openingBalance, received, sent, currency } = account;
  const parts = [
    ...(openingBalance === null ? [] : [{ sign: "", name: "Opening balance", value: openingBalance, note: `Opened ${formatDate(account.openedAt)}` }]),
    { sign: "+", name: "Received", value: received.total ?? 0, note: received.transactions ? `${plural(received.transactions, "transaction")}, largest ${formatMoney(received.largest)}` : "No transactions" },
    { sign: "−", name: "Sent", value: sent.total ?? 0, note: sent.transactions ? `${plural(sent.transactions, "transaction")}, largest ${formatMoney(sent.largest)}` : "No transactions" },
  ];
  return (
    <section aria-label="Balance" className="panel grid sm:grid-cols-2 lg:grid-cols-4">
      {parts.map((part) => (
        <div key={part.name} className="border-b px-4 py-3 lg:border-r lg:border-b-0">
          <p className="text-muted">{part.name}</p>
          <p className="mono mt-0.5 text-lg">
            {part.sign && <span className="mr-1 text-faint">{part.sign}</span>}
            {formatMoney(part.value, currency)}
          </p>
          <p className="text-xs text-faint">{part.note}</p>
        </div>
      ))}
      <div className="bg-raised px-4 py-3">
        <p className="text-muted">Balance</p>
        <p className="mono mt-0.5 text-lg font-medium">
          <span className="mr-1 text-faint">=</span>
          {formatMoney(account.currentBalance, currency)}
        </p>
        <p className="text-xs text-faint">Last activity {formatDate(account.lastActivityAt)}</p>
      </div>
    </section>
  );
}

const DAY = 86_400_000;

/** Fills silent periods, so that they look silent. More than two months are drawn as weeks. */
export function periods(days: ActivityDay[]): { step: "day" | "week"; rows: ActivityDay[] } {
  const start = new Date(days[0].day).getTime();
  const count = Math.round((new Date(days[days.length - 1].day).getTime() - start) / DAY) + 1;
  const length = count > 62 ? 7 : 1;
  const rows = Array.from({ length: Math.ceil(count / length) }, (_, index) => ({
    day: new Date(start + index * length * DAY).toISOString().slice(0, 10),
    sent: 0,
    received: 0,
    transactions: 0,
  }));
  for (const day of days) {
    const row = rows[Math.floor(Math.round((new Date(day.day).getTime() - start) / DAY) / length)];
    row.sent += day.sent;
    row.received += day.received;
    row.transactions += day.transactions;
  }
  return { step: length === 7 ? "week" : "day", rows };
}

function Activity({ id }: { id: string }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["accounts", "activity", id],
    queryFn: () => api<ActivityDay[]>(`/accounts/${encodeURIComponent(id)}/activity`),
  });
  const active = data?.length ?? 0;
  const drawn = data && active > 0 ? periods(data) : null;
  return (
    <Panel title="Activity" note={active > 0 ? `${plural(active, "active day")}, ${formatNumber(data!.reduce((sum, day) => sum + day.transactions, 0))} transactions` : undefined}>
      {error && !data ? (
        <Failed error={error} retry={refetch} />
      ) : !data ? (
        <Loading rows={5} />
      ) : !drawn ? (
        <Empty>This account has no completed transactions.</Empty>
      ) : (
        <ChartOrTable caption="Money received and sent per day" data={data} series={SERIES}>
          {drawn.step === "week" && <p className="mt-2 text-xs text-faint">One bar per week, labelled with its first day</p>}
          <DailyChart data={drawn.rows} series={SERIES} kind="bar" height={220} />
        </ChartOrTable>
      )}
    </Panel>
  );
}
