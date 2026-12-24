"use client";

import { useQueries } from "@tanstack/react-query";
import { MoveRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Facts, PageHeader, Panel } from "@/components/ui/layout";
import { RiskLevel, Status } from "@/components/ui/risk";
import { Failed, Loading } from "@/components/ui/states";
import { ExploreButton } from "@/features/graph/explore-button";
import { AssessmentPanel } from "@/features/risk/assessment";
import { useRecord } from "@/hooks/use-page";
import { api } from "@/lib/api";
import { alertName, formatDateTime, formatMoney, label, parameterLabel } from "@/lib/format";
import type { Account, AlertDetail, AlertSummary, Transaction, TransactionDetail } from "@/lib/types";
import { IdLink, pathTo } from "./columns";
import { AlertsAndCases } from "./related";
import { Sequence } from "./sequence";

export function TransactionView({ id }: { id: string }) {
  const { data, error, refetch } = useRecord<TransactionDetail>("transactions", id);
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <Loading rows={12} />;
  return (
    <>
      <PageHeader
        title={
          <>
            {label(data.transactionType)} <span className="mono">{data.transactionId}</span>
          </>
        }
        meta={
          <>
            <span className="tabular-nums">{formatDateTime(data.timestamp)}</span>
            <Status value={data.transactionStatus} />
            <RiskLevel level={data.riskCategory ?? "LOW"} score={data.riskScore ?? 0} />
          </>
        }
        actions={<ExploreButton kind="transaction" id={data.transactionId} />}
      />
      <Flow transaction={data} />
      <div className="mt-8 grid items-start gap-x-12 gap-y-8 xl:grid-cols-[1fr_24rem]">
        <div className="grid min-w-0 gap-8">
          <AssessmentPanel assessment={data.assessment} subject="transaction" />
          <Sequences alerts={data.alerts} transaction={id} />
          <AlertsAndCases alerts={data.alerts} cases={data.investigations} />
        </div>
        <Panel title="Details" className="max-xl:order-first">
          <Facts
            items={[
              ["Channel", label(data.channel)],
              ["Currency", data.currency],
              ["Description", data.description],
              ...Object.entries(data.metadata ?? {}).map(
                ([name, value]): [string, ReactNode] => [parameterLabel(name), typeof value === "object" ? JSON.stringify(value) : String(value)],
              ),
            ]}
          />
        </Panel>
      </div>
    </>
  );
}

/** Who paid whom, read from left to right. */
function Flow({ transaction }: { transaction: TransactionDetail }) {
  return (
    <section aria-label="Money flow" className="panel grid items-stretch md:grid-cols-[1fr_auto_1fr]">
      <Party title="From" account={transaction.sender} other="Cash or an external bank" />
      <div className="flex flex-col items-center justify-center gap-1 border-line bg-raised px-8 py-4 max-md:border-y md:border-x">
        <span className="mono text-xl font-medium">{formatMoney(transaction.amount, transaction.currency)}</span>
        <MoveRight className="size-6 text-accent max-md:rotate-90" aria-hidden />
      </div>
      <Party title="To" account={transaction.receiver} other={transaction.merchantName ?? "Cash"} detail={transaction.merchantId ? `Merchant ${transaction.merchantId}` : undefined} />
    </section>
  );
}

function Party({ title, account, other, detail }: { title: string; account: Account | null; other: string; detail?: string }) {
  return (
    <div className="px-4 py-4">
      <p className="label">{title}</p>
      {account ? (
        <>
          <p className="mt-1 text-base font-medium">
            {account.customerId ? (
              <Link href={pathTo.customer(account.customerId)} className="hover:underline">
                {account.customerName}
              </Link>
            ) : (
              "Unknown owner"
            )}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <IdLink kind="account" id={account.accountId} />
            <RiskLevel level={account.riskCategory} score={account.riskScore} />
          </p>
        </>
      ) : (
        <>
          <p className="mt-1 text-base font-medium">{other}</p>
          {detail && <p className="mono mt-0.5 text-xs text-faint">{detail}</p>}
        </>
      )}
    </div>
  );
}

/** The other transactions of the same findings. Two findings about the same transactions share one panel. */
function Sequences({ alerts, transaction }: { alerts: AlertSummary[]; transaction: string }) {
  const details = useQueries({
    queries: alerts.map(({ alertId }) => ({
      queryKey: ["alerts", "record", alertId],
      queryFn: () => api<AlertDetail>(`/alerts/${encodeURIComponent(alertId)}`),
    })),
  });
  const groups = new Map<string, { names: string[]; transactions: Transaction[] }>();
  for (const { data } of details) {
    if (!data || data.transactions.length < 2) continue;
    const key = data.transactions.map((row) => row.transactionId).toSorted().join();
    const group = groups.get(key);
    if (group) group.names.push(alertName(data.alertType).toLowerCase());
    else groups.set(key, { names: [alertName(data.alertType)], transactions: data.transactions });
  }
  return [...groups].map(([key, group]) => (
    <Panel key={key} title={group.names.join(", ")} note={`${group.transactions.length} linked transactions`}>
      <Sequence transactions={group.transactions} current={transaction} />
    </Panel>
  ));
}
