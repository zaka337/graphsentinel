import { Panel } from "@/components/ui/layout";
import { DataTable } from "@/components/ui/table";
import type { AlertSummary, CaseSummary } from "@/lib/types";
import { alertColumns, caseColumns, pathTo } from "./columns";

export function AlertsAndCases({ alerts, cases }: { alerts: AlertSummary[]; cases: CaseSummary[] }) {
  return (
    <>
      <Panel title="Alerts" note={alerts.length}>
        <DataTable
          caption="Alerts"
          columns={alertColumns}
          rows={alerts}
          rowKey={(row) => row.alertId}
          href={(row) => pathTo.alert(row.alertId)}
          empty="No alert points to this record."
        />
      </Panel>
      <Panel title="Investigations" note={cases.length}>
        <DataTable
          caption="Investigations"
          columns={caseColumns}
          rows={cases}
          rowKey={(row) => row.caseId}
          href={(row) => pathTo.case(row.caseId)}
          empty="This record has not been part of an investigation."
        />
      </Panel>
    </>
  );
}
