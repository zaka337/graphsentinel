"use client";

import { Globe, Landmark, Laptop, Smartphone, Tablet, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Facts, PageHeader, Panel } from "@/components/ui/layout";
import { RiskLevel, Status } from "@/components/ui/risk";
import { Empty, Failed, Loading } from "@/components/ui/states";
import { DataTable } from "@/components/ui/table";
import { ExploreButton } from "@/features/graph/explore-button";
import { AssessmentPanel } from "@/features/risk/assessment";
import { useRecord } from "@/hooks/use-page";
import { formatDate, label, plural } from "@/lib/format";
import type { CustomerDetail } from "@/lib/types";
import { cn } from "@/lib/utils";
import { accountColumns, IdLink, pathTo } from "./columns";
import { TransactionHistory } from "./history";
import { AlertsAndCases } from "./related";

export function CustomerView({ id }: { id: string }) {
  const { data, error, refetch } = useRecord<CustomerDetail>("customers", id);
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <Loading rows={12} />;
  return (
    <>
      <PageHeader
        title={data.fullName}
        meta={
          <>
            <span className="mono">{data.customerId}</span>
            <RiskLevel level={data.riskLevel} score={data.riskScore} />
            <Status value={data.accountStatus} />
          </>
        }
        actions={<ExploreButton kind="customer" id={data.customerId} />}
      />
      <div className="grid items-start gap-x-12 gap-y-8 xl:grid-cols-[1fr_22rem]">
        <div className="grid min-w-0 gap-8">
          <AssessmentPanel assessment={data.assessment} subject="customer" />
          <Panel title="Accounts" note={data.accounts.length}>
            <DataTable
              caption="Accounts of this customer"
              columns={accountColumns.filter((column) => column.header !== "Owner")}
              rows={data.accounts}
              rowKey={(row) => row.accountId}
              href={(row) => pathTo.account(row.accountId)}
              empty="This customer has no account."
            />
          </Panel>
          <TransactionHistory path={`/customers/${encodeURIComponent(id)}/transactions`} />
          <AlertsAndCases alerts={data.alerts} cases={data.investigations} />
        </div>
        <div className="grid gap-x-12 gap-y-8 max-xl:order-first max-xl:md:grid-cols-2">
          <Panel title="Profile">
            <Facts
              items={[
                ["E-mail", data.email],
                ["Phone", data.phone],
                ["Date of birth", formatDate(data.dateOfBirth)],
                ["Identity reference", <span key="id" className="mono">{data.nationalIdReference}</span>],
                ["Customer since", formatDate(data.registrationDate)],
              ]}
            />
          </Panel>
          <Connections customer={data} />
        </div>
      </div>
    </>
  );
}

const DEVICE = { MOBILE: Smartphone, TABLET: Tablet };

/** What the graph connects this customer to. A link shared with others stands out. */
function Connections({ customer }: { customer: CustomerDetail }) {
  const people = new Map(customer.deviceSharers.map((row) => [row.customerId, { name: row.fullName, why: "Same device" }]));
  for (const row of customer.associates) {
    const why = row.relationshipType ? label(row.relationshipType) : "Associated";
    const known = people.get(row.customerId);
    people.set(row.customerId, { name: row.fullName, why: known && known.why !== why ? `${known.why}, ${why.toLowerCase()}` : why });
  }
  return (
    <Panel title="Connections" note="from the graph">
      <Group title="Connected customers" icon={<Users />}>
        {people.size === 0 && <Empty>No shared device or known relation.</Empty>}
        {[...people].map(([id, person]) => (
          <Item key={id} strong note={person.why}>
            <Link href={pathTo.customer(id)} className="link">
              {person.name}
            </Link>
          </Item>
        ))}
      </Group>
      <Group title="Accounts owned" icon={<Landmark />}>
        {customer.accounts.map((row) => (
          <Item key={row.accountId} note={label(row.accountType)}>
            <IdLink kind="account" id={row.accountId} />
          </Item>
        ))}
      </Group>
      <Group title="Devices used" icon={<Laptop />}>
        {customer.devices.map((row) => {
          const Icon = DEVICE[row.deviceType as keyof typeof DEVICE] ?? Laptop;
          return (
            <Item key={row.deviceId} strong={row.customerCount > 1} note={shared(row.customerCount)}>
              <Icon className="mr-1.5 inline size-3.5 text-faint" aria-label={label(row.deviceType)} />
              <span className="mono">{row.deviceId}</span>
              <span className="block text-xs text-faint">
                {[row.operatingSystem, row.browser].filter(Boolean).join(", ")}, last seen {formatDate(row.lastSeen)}
              </span>
            </Item>
          );
        })}
      </Group>
      <Group title="Addresses used" icon={<Globe />}>
        {customer.addresses.map((row) => (
          <Item key={row.ipId} strong={row.customerCount > 1 || row.isProxy} note={shared(row.customerCount)}>
            <span className="mono">{row.ipAddress}</span>
            <span className="block text-xs text-faint">
              {[row.city, row.country].filter(Boolean).join(", ")}
              {row.isProxy && ", proxy"}
            </span>
          </Item>
        ))}
      </Group>
    </Panel>
  );
}

const shared = (count: number) => (count > 1 ? `Shared by ${plural(count, "customer")}` : "Only this customer");

function Group({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="border-b py-2 last:border-b-0">
      <h3 className="label flex items-center gap-1.5 px-4 py-1 [&_svg]:size-3.5">
        {icon} {title}
      </h3>
      <ul>{children}</ul>
    </div>
  );
}

function Item({ children, note, strong }: { children: ReactNode; note: string; strong?: boolean }) {
  return (
    <li className="flex items-baseline justify-between gap-3 px-4 py-1">
      <span className="min-w-0">{children}</span>
      <span className={cn("shrink-0 text-right text-xs", strong ? "font-medium text-ink" : "text-faint")}>{note}</span>
    </li>
  );
}
