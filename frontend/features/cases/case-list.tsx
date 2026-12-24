"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchFilter, SelectFilter } from "@/components/ui/filters";
import type { Column } from "@/components/ui/table";
import { caseColumns, pathTo } from "@/features/records/columns";
import { RecordList } from "@/features/records/list";
import { useRole, useSession } from "@/hooks/use-session";
import { formatDate } from "@/lib/format";
import { CASE_STATUSES, type CaseRow, RISKS } from "@/lib/types";
import { CreateCaseDialog, useInvestigators } from "./create-case";

const columns: Column<CaseRow>[] = [
  ...(caseColumns as Column<CaseRow>[]),
  { header: "Investigator", cell: (row) => row.investigatorName ?? <span className="text-faint">Not assigned</span> },
  { header: "Alerts", cell: (row) => <span className="mono">{row.alertCount}</span>, right: true, extra: true },
  { header: "Opened", cell: (row) => <span className="whitespace-nowrap text-muted">{formatDate(row.createdAt)}</span>, extra: true },
  { header: "Last change", cell: (row) => <span className="whitespace-nowrap text-muted">{formatDate(row.updatedAt)}</span>, extra: true },
];

export function CaseList() {
  const [creating, setCreating] = useState(false);
  const { canInvestigate } = useRole();
  const email = useSession().data?.email;
  const investigators = useInvestigators().data ?? [];
  return (
    <>
      <RecordList<CaseRow>
        title="Investigations"
        path="/investigations"
        names={["search", "status", "priority", "investigatorId", "active", "sort"]}
        columns={columns}
        rowKey={(row) => row.caseId}
        href={(row) => pathTo.case(row.caseId)}
        empty="No investigation matches these filters."
        actions={
          canInvestigate && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus /> Open investigation
            </Button>
          )
        }
        filters={({ get, set }) => (
          <>
            <SearchFilter value={get("search")} onChange={(search) => set({ search })} placeholder="Case ID, title or investigator" />
            <SelectFilter
              name="Status"
              value={get("active") ? "active" : get("status")}
              options={[["active", "All active"], ...CASE_STATUSES]}
              onChange={(status) => set(status === "active" ? { active: "true", status: null } : { status, active: null })}
            />
            <SelectFilter name="Priority" value={get("priority")} options={RISKS} onChange={(priority) => set({ priority })} />
            <SelectFilter
              name="Investigator"
              value={get("investigatorId")}
              options={investigators.map((row): [string, string] => [row.investigatorId, row.email === email ? `${row.name} (you)` : row.name])}
              onChange={(investigatorId) => set({ investigatorId })}
            />
            <SelectFilter
              name="Sort by"
              value={get("sort")}
              all={null}
              options={[
                ["", "Newest"],
                ["updated", "Last change"],
                ["priority", "Priority"],
              ]}
              onChange={(sort) => set({ sort })}
            />
          </>
        )}
      />
      {creating && <CreateCaseDialog onClose={() => setCreating(false)} />}
    </>
  );
}
