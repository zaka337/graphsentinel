"use client";

import { BriefcaseBusiness, Check, Link2, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Facts, PageHeader, Panel } from "@/components/ui/layout";
import { RecordText } from "@/components/ui/record-text";
import { RiskLevel, Status } from "@/components/ui/risk";
import { Failed, Loading } from "@/components/ui/states";
import { DataTable } from "@/components/ui/table";
import { ExploreButton } from "@/features/graph/explore-button";
import { accountColumns, customerColumns, IdLink, pathTo } from "@/features/records/columns";
import { Sequence } from "@/features/records/sequence";
import { useAction } from "@/hooks/use-action";
import { useRecord } from "@/hooks/use-page";
import { useRole } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { alertName, formatDateTime, label } from "@/lib/format";
import type { AlertDetail, AlertStatus } from "@/lib/types";
import { useRules } from "./alert-list";
import { CreateCaseDialog } from "./create-case";
import { LinkAlertDialog } from "./link-alert";
import { TextDialog } from "./resolution-dialog";

/** On its own page, or beside the list of alerts. */
export function AlertView({ id, beside }: { id: string; beside?: boolean }) {
  const { data, error, refetch } = useRecord<AlertDetail>("alerts", id);
  const rule = useRules().data?.find((item) => item.ruleId === data?.rule);
  const { canInvestigate } = useRole();
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <Loading rows={12} />;
  const resolution = data.details?.resolution;
  const handledBy = data.details?.handledBy;
  return (
    <div className="@container">
      <PageHeader
        level={beside ? "h2" : "h1"}
        title={alertName(data.alertType)}
        meta={
          <>
            <RiskLevel level={data.severity} />
            <Status value={data.status} />
            <span>Raised {formatDateTime(data.createdAt)}</span>
          </>
        }
        actions={
          <>
            <ExploreButton kind="alert" id={data.alertId} />
            {canInvestigate && !data.caseId && <Actions alert={data} />}
          </>
        }
      />
      <p className="mb-8 max-w-prose text-lg leading-snug text-pretty">
        <RecordText>{data.description}</RecordText>
      </p>
      <div className="grid items-start gap-x-12 gap-y-8 @4xl:grid-cols-[1fr_20rem]">
        <div className="grid min-w-0 gap-8">
          {data.transactions.length > 0 && (
            <Panel title="Money trail" note={data.transactions.length}>
              <Sequence transactions={data.transactions} />
            </Panel>
          )}
          {data.customers.length > 0 && (
            <Panel title="Customers involved" note={data.customers.length}>
              <DataTable
                caption="Customers involved"
                columns={customerColumns}
                rows={data.customers}
                rowKey={(row) => row.customerId}
                href={(row) => pathTo.customer(row.customerId)}
                empty=""
              />
            </Panel>
          )}
          {data.accounts.length > 0 && (
            <Panel title="Accounts involved" note={data.accounts.length}>
              <DataTable
                caption="Accounts involved"
                columns={accountColumns}
                rows={data.accounts}
                rowKey={(row) => row.accountId}
                href={(row) => pathTo.account(row.accountId)}
                empty=""
              />
            </Panel>
          )}
        </div>
        <div className="grid gap-8">
          <Panel title="Handling">
            <Facts
              items={[
                ["Investigation", data.caseId ? <IdLink key="case" kind="case" id={data.caseId} /> : "None"],
                ["Status", <Status key="status" value={data.status} />],
                ...(handledBy ? ([["Last handled by", String(handledBy)]] as [string, string][]) : []),
                ["Score when raised", <span key="score" className="mono">{data.riskScore}</span>],
              ]}
            />
            {Boolean(resolution) && (
              <div className="border-t px-4 py-3">
                <p className="label">Resolution</p>
                <p className="mt-0.5">{String(resolution)}</p>
              </div>
            )}
            {data.caseId && <p className="border-t px-4 py-2.5 text-xs text-faint">The status follows the investigation.</p>}
          </Panel>
          {rule && (
            <Panel title="Rule behind this alert" note={rule.ruleId}>
              <p className="px-4 py-3 text-muted">
                {rule.description} It adds {rule.points} points to the risk score.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function Actions({ alert }: { alert: AlertDetail }) {
  const [open, setOpen] = useState<"case" | "link" | "resolve" | null>(null);
  const close = () => setOpen(null);
  const change = useAction({
    run: (body: { status: AlertStatus; resolution?: string }) =>
      api<AlertDetail>(`/alerts/${encodeURIComponent(alert.alertId)}`, { method: "PATCH", body }),
    done: (updated) => (updated.status === "NEW" ? "Alert reopened" : `Alert marked as ${updated.status.toLowerCase()}`),
    then: close,
    quiet: open === "resolve",
  });
  if (alert.status === "RESOLVED") {
    return (
      <Button busy={change.isPending} onClick={() => change.mutate({ status: "NEW" })}>
        <RotateCcw /> Reopen
      </Button>
    );
  }
  return (
    <>
      {alert.status === "NEW" && (
        <Button busy={change.isPending && open === null} onClick={() => change.mutate({ status: "REVIEWED" })}>
          <Check /> Mark reviewed
        </Button>
      )}
      <Button
        onClick={() => {
          change.reset();
          setOpen("resolve");
        }}
      >
        Resolve
      </Button>
      <Button onClick={() => setOpen("link")}>
        <Link2 /> Link to case
      </Button>
      <Button variant="primary" onClick={() => setOpen("case")}>
        <BriefcaseBusiness /> Investigate
      </Button>
      {open === "case" && <CreateCaseDialog alert={alert} onClose={close} />}
      {open === "link" && <LinkAlertDialog alertId={alert.alertId} onClose={close} />}
      {open === "resolve" && (
        <TextDialog
          open
          onOpenChange={close}
          title="Resolve this alert"
          description="Use this when the alert needs no investigation. It can be reopened."
          field="Why is it settled?"
          action="Resolve alert"
          busy={change.isPending}
          error={change.error}
          onSubmit={(resolution) => change.mutate({ status: "RESOLVED", resolution })}
        />
      )}
    </>
  );
}
