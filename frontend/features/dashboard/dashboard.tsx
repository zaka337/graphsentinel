"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChartOrTable, DailyChart, type Series } from "@/components/ui/charts";
import { SelectFilter } from "@/components/ui/filters";
import { PageHeader, Panel } from "@/components/ui/layout";
import { RuleMark } from "@/components/ui/rule-mark";
import { RISK_FILL, RiskLevel, Status } from "@/components/ui/risk";
import { Empty, Failed, Skeleton } from "@/components/ui/states";
import { DataTable } from "@/components/ui/table";
import { alertColumns, pathTo } from "@/features/records/columns";
import { useFilters } from "@/hooks/use-filters";
import { usePage } from "@/hooks/use-page";
import { api } from "@/lib/api";
import { alertName, formatDate, formatMoney, formatNumber, label } from "@/lib/format";
import type { AlertRow, Dashboard } from "@/lib/types";
import { cn } from "@/lib/utils";

type Day = Dashboard["activity"][number];
const VOLUME: Series<Day> = { key: "volume", name: "Volume", format: (value) => formatMoney(value) };
const COUNT: Series<Day> = { key: "transactions", name: "Transactions", format: formatNumber };
const FLAGGED: Series<Day> = { key: "flagged", name: "Flagged transactions", format: formatNumber };

export function DashboardView() {
  const filters = useFilters();
  const days = ["30", "90", "180"].includes(filters.get("days")) ? filters.get("days") : "90";
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["dashboard", days],
    queryFn: () => api<Dashboard>("/dashboard", { params: { days } }),
    placeholderData: (previous) => previous,
  });
  if (error && !data) return <Failed error={error} retry={refetch} />;
  const last = data?.activity.at(-1)?.day;

  return (
    <>
      <PageHeader title="Dashboard" meta={last ? `Counted from the database just now. Newest transaction: ${formatDate(last)}` : "Loading figures"} />
      <Figures totals={data?.totals} />
      <div className="mt-10 grid gap-x-12 gap-y-10 xl:grid-cols-[2fr_1fr]">
        <NextAlerts />
        <Panel title="What the rules found" note="unresolved alerts">
          {data ? <AlertTypes rows={data.alertsByType} /> : <Skeleton className="m-4 h-64" />}
        </Panel>
        <Panel title="Transaction activity" note="completed, per day" className={cn("self-start", isPlaceholderData && "opacity-60")}>
          {data ? (
            <ChartOrTable
              caption="Transactions per day"
              data={data.activity}
              series={[VOLUME, COUNT, FLAGGED]}
              controls={
                <SelectFilter
                  name="Period"
                  value={days}
                  all={null}
                  options={[
                    ["30", "Last 30 days"],
                    ["90", "Last 90 days"],
                    ["180", "Last 180 days"],
                  ]}
                  onChange={(value) => filters.set({ days: value })}
                />
              }
            >
              <h3 className="label mt-4 mb-1">Volume in USD</h3>
              <DailyChart data={data.activity} series={[VOLUME]} kind="area" height={220} sync="activity" />
              <h3 className="label mt-4 mb-1">Transactions flagged by at least one risk rule</h3>
              <DailyChart data={data.activity} series={[FLAGGED]} kind="bar" height={130} sync="activity" />
            </ChartOrTable>
          ) : (
            <Skeleton className="m-4 h-96" />
          )}
        </Panel>
        <div className="grid content-start gap-10">
          <Panel title="Risk levels">{data ? <Distribution rows={data.riskDistribution} /> : <Skeleton className="m-4 h-36" />}</Panel>
          <Panel title="Recent investigations" action={<More href="/cases" />}>
            {data ? <RecentCases data={data} /> : <Skeleton className="m-4 h-64" />}
          </Panel>
        </div>
      </div>
    </>
  );
}

const More = ({ href }: { href: string }) => (
  <Link href={href} className="link text-xs">
    Show all
  </Link>
);

/** The state of things as a sentence. Every number leads to the records it counts. */
function Figures({ totals }: { totals?: Dashboard["totals"] }) {
  if (!totals) return <Skeleton className="h-24 max-w-3xl" />;
  const count = (value: number, href: string) => (
    <Link href={href} className="font-bold tabular-nums underline decoration-accent decoration-2 underline-offset-4 hover:bg-accent-wash">
      {formatNumber(value)}
    </Link>
  );
  return (
    <section aria-label="Key figures">
      <p className="max-w-3xl text-2xl leading-snug text-balance sm:text-[1.75rem]">
        {count(totals.highRiskAlerts, "/alerts?highRisk=true")} high-risk alerts are unresolved, {count(totals.activeInvestigations, "/cases?active=true")}{" "}
        investigations are active and {count(totals.suspiciousAccounts, "/accounts?highRisk=true")} accounts look suspicious.
      </p>
      <p className="mt-3 text-muted">
        Among{" "}
        <Link href="/customers" className="link">
          {formatNumber(totals.customers)} customers
        </Link>
        ,{" "}
        <Link href="/accounts" className="link">
          {formatNumber(totals.accounts)} accounts
        </Link>{" "}
        and{" "}
        <Link href="/transactions" className="link">
          {formatNumber(totals.transactions)} transactions
        </Link>
        , with a completed volume of {formatMoney(totals.volume)}.
      </p>
    </section>
  );
}

/** The work itself comes before any chart: the worst alerts that nobody has taken into a case. */
function NextAlerts() {
  const { data, error, refetch } = usePage<AlertRow>("/alerts", { unassigned: "true", sort: "severity", pageSize: 6 });
  return (
    <Panel title="Next to review" note="without a case, most severe first" action={<More href="/alerts?unassigned=true" />}>
      <DataTable
        caption="Next to review"
        columns={alertColumns}
        rows={data?.items}
        rowKey={(row) => row.alertId}
        href={(row) => pathTo.alert(row.alertId)}
        error={error}
        retry={refetch}
        empty="Every alert has been resolved or belongs to a case."
      />
    </Panel>
  );
}

function Distribution({ rows }: { rows: Dashboard["riskDistribution"] }) {
  const highest = rows.toReversed();
  const strip = (name: string, kind: "customers" | "accounts") => {
    const total = rows.reduce((sum, row) => sum + row[kind], 0);
    return (
      <div className="flex h-3 gap-[2px]" aria-hidden title={name}>
        {highest.map(
          (row) =>
            row[kind] > 0 && (
              <span key={row.category} className={RISK_FILL[row.category]} style={{ width: `${(row[kind] / total) * 100}%`, minWidth: 3 }} />
            ),
        )}
      </div>
    );
  };
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="label">
          <th scope="col" className="px-4 pt-3 text-left font-medium">
            Level
          </th>
          <th scope="col" className="px-3 pt-3 text-right font-medium">
            Customers
          </th>
          <th scope="col" className="px-4 pt-3 text-right font-medium">
            Accounts
          </th>
        </tr>
      </thead>
      <tbody>
        {highest.map((row) => (
          <tr key={row.category}>
            <th scope="row" className="px-4 py-1 text-left font-normal">
              <RiskLevel level={row.category} />
            </th>
            <td className="px-3 py-1 text-right">
              <Link className="mono hover:underline" href={`/customers?riskLevel=${row.category}`}>
                {formatNumber(row.customers)}
              </Link>
            </td>
            <td className="px-4 py-1 text-right">
              <Link className="mono hover:underline" href={`/accounts?riskCategory=${row.category}`}>
                {formatNumber(row.accounts)}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={3} className="space-y-1.5 px-4 pt-2 pb-4">
            <p className="label">Customers</p>
            {strip("Customers", "customers")}
            <p className="label pt-1">Accounts</p>
            {strip("Accounts", "accounts")}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

function AlertTypes({ rows }: { rows: Dashboard["alertsByType"] }) {
  const most = Math.max(1, ...rows.map((row) => row.open));
  if (rows.length === 0) return <Empty>There are no alerts. Run the risk engine to look for some.</Empty>;
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.alertType} className="grid grid-cols-[1.75rem_1fr_2.5rem] items-center gap-x-3 px-4 py-1.5 even:bg-raised">
          <span className="text-muted">
            <RuleMark name={row.alertType} />
          </span>
          <span>
            {alertName(row.alertType)}
            <span className="mt-0.5 block h-1 bg-[var(--chart-1)]" style={{ width: `${(row.open / most) * 100}%` }} aria-hidden />
          </span>
          <span className="mono text-right">{row.open}</span>
        </li>
      ))}
    </ul>
  );
}

function Row({ href, title, right, children }: { href: string; title: string; right: ReactNode; children: ReactNode }) {
  return (
    <li>
      <Link href={href} className="block px-4 py-2.5 -outline-offset-2 hover:bg-raised">
        <span className="flex items-baseline justify-between gap-4">
          <span className="truncate font-medium">{title}</span>
          {right}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-4 text-xs text-faint">{children}</span>
      </Link>
    </li>
  );
}

function RecentCases({ data }: { data: Dashboard }) {
  const rows = data.recentInvestigations;
  if (rows.length === 0) return <Empty>No investigation has been opened yet.</Empty>;
  return (
    <>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 border-b px-4 py-2.5">
        {data.casesByStatus.map((item) => (
          <div key={item.status} className="flex items-center gap-2">
            <dt>
              <Link href={`/cases?status=${item.status}`} className="hover:underline">
                <Status value={item.status} />
              </Link>
            </dt>
            <dd className="mono text-xs">{item.cases}</dd>
          </div>
        ))}
      </dl>
      <ul className="divide-y">
        {rows.map((row) => (
          <Row key={row.caseId} href={`/cases/${row.caseId}`} title={row.title} right={<RiskLevel level={row.priority} />}>
            <span className="mono">{row.caseId}</span>
            <Status value={row.status} />
            <span>{row.investigatorName ?? "Not assigned"}</span>
            <span>{formatDate(row.createdAt)}</span>
          </Row>
        ))}
      </ul>
    </>
  );
}
