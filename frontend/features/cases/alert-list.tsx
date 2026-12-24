"use client";

import { useQuery } from "@tanstack/react-query";
import { SearchFilter, SelectFilter } from "@/components/ui/filters";
import { RiskLevel, Status } from "@/components/ui/risk";
import type { Column } from "@/components/ui/table";
import { alertColumns, IdLink, pathTo } from "@/features/records/columns";
import { RecordList } from "@/features/records/list";
import { api } from "@/lib/api";
import { ALERT_STATUSES, type AlertRow, type RiskRule, RISKS } from "@/lib/types";
import { AlertView } from "./alert";

const columns: Column<AlertRow>[] = [
  ...(alertColumns as Column<AlertRow>[]),
  { header: "Score", cell: (row) => <span className="mono">{row.riskScore}</span>, right: true },
  { header: "Case", cell: (row) => (row.caseId ? <IdLink kind="case" id={row.caseId} /> : <span className="text-faint">None</span>) },
];

/** The list is narrower with an alert beside it: what it is, how bad, and whether someone has it. */
const narrow: Column<AlertRow>[] = [
  alertColumns[0] as Column<AlertRow>,
  {
    header: "Severity",
    cell: (row) => (
      <span className="grid gap-0.5">
        <RiskLevel level={row.severity} score={row.riskScore} />
        <Status value={row.status} />
      </span>
    ),
  },
];

export function useRules() {
  return useQuery({ queryKey: ["risk", "rules"], queryFn: () => api<RiskRule[]>("/risk/rules") });
}

/** Alerts to work through: the queue on the left, everything about the chosen alert on the right. */
export function AlertList() {
  const rules = useRules().data ?? [];
  return (
    <RecordList<AlertRow>
      title="Alerts"
      path="/alerts"
      names={["search", "severity", "status", "rule", "unassigned", "highRisk", "sort"]}
      columns={columns}
      rowKey={(row) => row.alertId}
      href={(row) => pathTo.alert(row.alertId)}
      beside={{ name: "Selected alert", columns: narrow, view: (id) => <AlertView key={id} id={id} beside /> }}
      empty="No alert matches these filters."
      filters={({ get, set }) => (
        <>
          <SearchFilter value={get("search")} onChange={(search) => set({ search })} placeholder="Account, customer or text" />
          <SelectFilter
            name="Severity"
            value={get("highRisk") ? "highRisk" : get("severity")}
            options={[["highRisk", "High or critical, unresolved"], ...RISKS]}
            onChange={(value) => set(value === "highRisk" ? { highRisk: "true", severity: null } : { severity: value, highRisk: null })}
          />
          <SelectFilter name="Status" value={get("status")} options={ALERT_STATUSES} onChange={(status) => set({ status })} />
          <SelectFilter
            name="Rule"
            value={get("rule")}
            options={rules.filter((rule) => rule.ruleId !== "R09").map((rule) => [rule.ruleId, rule.name])}
            onChange={(rule) => set({ rule })}
          />
          <SelectFilter
            name="Case"
            value={get("unassigned")}
            options={[["true", "Open, without a case"]]}
            onChange={(unassigned) => set({ unassigned })}
          />
          <SelectFilter
            name="Sort by"
            value={get("sort")}
            all={null}
            options={[
              ["", "Severity"],
              ["risk", "Highest score"],
              ["newest", "Newest"],
              ["oldest", "Oldest"],
            ]}
            onChange={(sort) => set({ sort })}
          />
        </>
      )}
    />
  );
}
