"use client";

import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterBar, InputFilter, SelectFilter } from "@/components/ui/filters";
import { PageHeader } from "@/components/ui/layout";
import { Pagination } from "@/components/ui/pagination";
import { type Column, DataTable } from "@/components/ui/table";
import { useFilters } from "@/hooks/use-filters";
import { usePage } from "@/hooks/use-page";
import { useRole } from "@/hooks/use-session";
import { api, withParams } from "@/lib/api";
import { formatDateTime, formatNumber, label, parameterLabel } from "@/lib/format";
import type { AuditEvent } from "@/lib/types";
import { Restricted } from "./restricted";

function readable(value: unknown): string {
  if (value === null || value === undefined) return "none";
  if (Array.isArray(value)) return value.map(readable).join(", ");
  if (typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 2 && "from" in value && "to" in value) return `${readable(value.from)} → ${readable(value.to)}`;
    return entries.map(([name, item]) => `${parameterLabel(name)} ${readable(item)}`).join("; ");
  }
  return String(value);
}

const columns: Column<AuditEvent>[] = [
  { header: "Time", cell: (row) => <span className="whitespace-nowrap tabular-nums">{formatDateTime(row.occurredAt)}</span> },
  { header: "Event", cell: (row) => <span className="font-medium whitespace-nowrap">{label(row.eventType)}</span> },
  { header: "Who", cell: (row) => <span className="text-muted">{row.actor}</span> },
  {
    header: "Details",
    cell: (row) => (
      <dl className="max-w-2xl text-xs">
        {Object.entries(row.details ?? {}).map(([name, value]) => (
          <div key={name} className="flex gap-2">
            <dt className="shrink-0 text-faint">{parameterLabel(name)}</dt>
            <dd className="min-w-0 break-words text-muted">{readable(value)}</dd>
          </div>
        ))}
      </dl>
    ),
  },
];

export function AuditLog() {
  const { canAudit } = useRole();
  return canAudit ? <Events /> : <Restricted />;
}

function Events() {
  const { get, set, clear, active } = useFilters();
  const chosen = {
    eventType: get("eventType"),
    actor: get("actor"),
    since: get("from") && `${get("from")}T00:00:00Z`,
    until: get("to") && `${get("to")}T23:59:59Z`,
  };
  const page = Math.max(1, Number.parseInt(get("page"), 10) || 1);
  const query = usePage<AuditEvent>("/audit-events", { ...chosen, page });
  const types = useQuery({ queryKey: ["audit-events", "types"], queryFn: () => api<string[]>("/audit-events/types") }).data ?? [];
  return (
    <>
      <PageHeader
        title="Audit log"
        meta={query.data ? `${formatNumber(query.data.total)} events. The application adds events and never edits them.` : "Loading"}
        actions={
          <Button asChild>
            <a href={withParams("/api/v1/audit-events/report", chosen)} download>
              <Download /> Download report (CSV)
            </a>
          </Button>
        }
      />
      <div className="sheet">
        <FilterBar active={active} onClear={clear}>
          <SelectFilter name="Event" value={get("eventType")} options={types} onChange={(eventType) => set({ eventType })} />
          <InputFilter name="Who (e-mail)" type="text" value={get("actor")} onChange={(actor) => set({ actor })} />
          <InputFilter name="From" type="date" value={get("from")} onChange={(from) => set({ from })} />
          <InputFilter name="To" type="date" value={get("to")} onChange={(to) => set({ to })} />
        </FilterBar>
        <DataTable
          caption="Audit log"
          columns={columns}
          rows={query.data?.items}
          rowKey={(row) => row.eventId}
          error={query.error}
          retry={query.refetch}
          stale={query.isPlaceholderData}
          empty="No event matches these filters."
        />
        {query.data && <Pagination {...query.data} onPage={(next) => set({ page: next > 1 ? String(next) : null })} />}
      </div>
    </>
  );
}
