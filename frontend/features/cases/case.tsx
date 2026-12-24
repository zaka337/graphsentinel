"use client";

import { FilePlus2, Link2 } from "lucide-react";
import Link from "next/link";
import { Tabs } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { PageHeader, Panel } from "@/components/ui/layout";
import { RecordText } from "@/components/ui/record-text";
import { RiskLevel, Status } from "@/components/ui/risk";
import { Empty, Failed, Loading } from "@/components/ui/states";
import { type Column, DataTable } from "@/components/ui/table";
import { ExploreButton } from "@/features/graph/explore-button";
import { accountColumns, alertColumns, customerColumns, pathTo, transactionColumns } from "@/features/records/columns";
import { Sequence } from "@/features/records/sequence";
import { useAction } from "@/hooks/use-action";
import { useRecord } from "@/hooks/use-page";
import { useRole } from "@/hooks/use-session";
import { api, messageOf } from "@/lib/api";
import { formatDate, formatDateTime, label, plural } from "@/lib/format";
import { type CaseDetail, type CaseStatus, type Risk, RISKS } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AlertPicker } from "./alert-picker";
import { EvidenceDialog } from "./evidence-dialog";
import { useInvestigators } from "./create-case";
import { NoteForm } from "./note-form";
import { TextDialog } from "./resolution-dialog";

const FINISHED: CaseStatus[] = ["RESOLVED", "CLOSED"];

function useCaseAction<Input>(item: CaseDetail, method: "POST" | "PATCH", path: string, done: string, then?: () => void, quiet = false) {
  return useAction({
    run: (body: Input) => api<CaseDetail>(`/investigations/${item.caseId}${path}`, { method, body }),
    done,
    then,
    quiet,
  });
}

export function CaseView({ id }: { id: string }) {
  const { data, error, refetch } = useRecord<CaseDetail>("investigations", id);
  const { canInvestigate } = useRole();
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <Loading rows={12} />;
  const editable = canInvestigate && !FINISHED.includes(data.status);
  return (
    <>
      <PageHeader
        title={data.title}
        meta={
          <>
            <span className="mono">{data.caseId}</span>
            <RiskLevel level={data.priority} />
            <Status value={data.status} />
            <span>Opened {formatDate(data.createdAt)}</span>
          </>
        }
        actions={
          <>
            <ExploreButton kind="case" id={data.caseId} />
            {canInvestigate && data.nextStatuses.length > 0 && <StatusActions item={data} />}
          </>
        }
      />
      <Progress item={data} />
      <div className="mt-8 grid items-start gap-x-12 gap-y-8 xl:grid-cols-[1fr_26rem]">
        <div className="grid min-w-0 gap-8">
          <Panel title="Question">
            <p className="max-w-prose px-4 py-3 whitespace-pre-line">
              <RecordText>{data.description ?? "No description."}</RecordText>
            </p>
            {data.resolution && (
              <div className="border-t px-4 py-3">
                <p className="label">Resolution</p>
                <p className="mt-0.5 max-w-prose whitespace-pre-line">{data.resolution}</p>
              </div>
            )}
          </Panel>
          <Evidence item={data} editable={editable} />
          <Alerts item={data} editable={editable} />
          <Involved item={data} />
        </div>
        <div className="grid gap-8">
          <Assignment item={data} editable={editable} />
          <Panel title="Timeline">
            {editable && <NoteForm caseId={data.caseId} />}
            <Timeline item={data} />
          </Panel>
        </div>
      </div>
    </>
  );
}

const PATH: CaseStatus[] = ["OPEN", "UNDER_REVIEW", "ESCALATED", "RESOLVED", "CLOSED"];

/** Where the case stands. Escalation is optional, so it counts as passed only if it happened. */
function Progress({ item }: { item: CaseDetail }) {
  const reached = new Set(item.timeline.filter((entry) => entry.kind === "STATUS").map((entry) => entry.text.replace("Status: ", "")));
  return (
    <ol aria-label="Progress" tabIndex={0} className="panel flex overflow-x-auto">
      {PATH.map((status) => {
        const current = status === item.status;
        const passed = PATH.indexOf(status) < PATH.indexOf(item.status) && reached.has(label(status));
        return (
          <li
            key={status}
            aria-current={current ? "step" : undefined}
            className={cn(
              "grow border-b-2 px-4 py-2.5 whitespace-nowrap",
              current ? "border-accent bg-accent-wash font-medium" : passed ? "border-line-strong text-muted" : "border-transparent text-faint",
            )}
          >
            {label(status)}
            {passed && <span className="sr-only"> (passed)</span>}
          </li>
        );
      })}
    </ol>
  );
}

const ACTION: Record<CaseStatus, string> = {
  OPEN: "Open",
  UNDER_REVIEW: "Start review",
  ESCALATED: "Escalate",
  RESOLVED: "Resolve",
  CLOSED: "Close case",
};

function StatusActions({ item }: { item: CaseDetail }) {
  const [open, setOpen] = useState<CaseStatus | null>(null);
  const change = useCaseAction<{ status: CaseStatus; resolution?: string }>(item, "PATCH", "", "Status changed", () => setOpen(null), open === "RESOLVED");
  const text = (status: CaseStatus) =>
    status !== "UNDER_REVIEW" || item.status === "OPEN" ? ACTION[status] : item.status === "ESCALATED" ? "Back to review" : "Take up again";
  return (
    <>
      {item.nextStatuses.map((status) => (
        <Button
          key={status}
          variant={status === "RESOLVED" || item.nextStatuses.length === 1 ? "primary" : "secondary"}
          busy={change.isPending && change.variables?.status === status}
          onClick={() => {
            change.reset();
            if (status === "RESOLVED" || status === "CLOSED") setOpen(status);
            else change.mutate({ status });
          }}
        >
          {text(status)}
        </Button>
      ))}
      {open === "RESOLVED" && (
        <TextDialog
          open
          onOpenChange={() => setOpen(null)}
          title="Resolve this case"
          description={`${plural(item.alerts.length, "alert")} will be resolved with it. The case can be taken up again.`}
          field="Outcome and reason"
          action="Resolve case"
          busy={change.isPending}
          error={change.error}
          onSubmit={(resolution) => change.mutate({ status: "RESOLVED", resolution })}
        />
      )}
      <ConfirmDialog
        open={open === "CLOSED"}
        onOpenChange={() => setOpen(null)}
        title="Close this case?"
        description="A closed case is final. Nobody can change it or take it up again."
        action="Close case"
        danger
        busy={change.isPending}
        onConfirm={() => change.mutate({ status: "CLOSED" })}
      />
    </>
  );
}

function Assignment({ item, editable }: { item: CaseDetail; editable: boolean }) {
  const investigators = useInvestigators().data ?? [];
  const change = useCaseAction<{ priority?: Risk; investigatorId?: string }>(item, "PATCH", "", "Case updated");
  const listed = investigators.some((row) => row.investigatorId === item.investigatorId);
  return (
    <Panel title="Assignment">
      <div className="grid grid-cols-2 gap-4 px-4 py-3">
        <label className="block">
          <span className="label mb-1 block">Investigator</span>
          {editable ? (
            <select
              className="field"
              value={item.investigatorId ?? ""}
              disabled={change.isPending}
              onChange={(event) => change.mutate({ investigatorId: event.target.value })}
            >
              {!item.investigatorId && <option value="">Not assigned</option>}
              {item.investigatorId && !listed && <option value={item.investigatorId}>{item.investigatorName}</option>}
              {investigators.map((row) => (
                <option key={row.investigatorId} value={row.investigatorId}>
                  {row.name}
                </option>
              ))}
            </select>
          ) : (
            (item.investigatorName ?? "Not assigned")
          )}
        </label>
        <label className="block">
          <span className="label mb-1 block">Priority</span>
          {editable ? (
            <select
              className="field"
              value={item.priority}
              disabled={change.isPending}
              onChange={(event) => change.mutate({ priority: event.target.value as Risk })}
            >
              {RISKS.map((risk) => (
                <option key={risk} value={risk}>
                  {label(risk)}
                </option>
              ))}
            </select>
          ) : (
            label(item.priority)
          )}
        </label>
      </div>
    </Panel>
  );
}

type EvidenceRow = CaseDetail["evidence"][number];
const evidenceColumns: Column<EvidenceRow>[] = [
  {
    header: "Evidence",
    cell: (row) => (
      <>
        <span className="font-medium">{label(row.evidenceType)}</span>
        <span className="block max-w-prose text-muted">
          <RecordText>{row.description}</RecordText>
        </span>
      </>
    ),
  },
  { header: "Source", cell: (row) => <Source value={row.source} /> },
  { header: "Added", cell: (row) => <span className="whitespace-nowrap text-muted">{formatDate(row.createdAt)}</span>, extra: true },
];

/** Evidence saved from the graph explorer keeps the address of that view. */
const Source = ({ value }: { value: string | null }) =>
  value?.startsWith("/graph?") ? (
    <Link href={value} className="link whitespace-nowrap">
      Graph explorer
    </Link>
  ) : (
    <span className="text-muted">{value ?? "–"}</span>
  );

function Evidence({ item, editable }: { item: CaseDetail; editable: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Panel
      title="Evidence"
      note={item.evidence.length}
      action={
        editable && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <FilePlus2 /> Add evidence
          </Button>
        )
      }
    >
      <DataTable caption="Evidence" columns={evidenceColumns} rows={item.evidence} rowKey={(row) => row.evidenceId} empty="No evidence has been recorded." />
      {open && <EvidenceDialog caseId={item.caseId} onClose={() => setOpen(false)} />}
    </Panel>
  );
}

function Alerts({ item, editable }: { item: CaseDetail; editable: boolean }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const close = () => {
    setOpen(false);
    setChosen([]);
  };
  const link = useCaseAction<{ alertIds: string[] }>(item, "POST", "/alerts", "Alerts linked", close, true);
  return (
    <Panel
      title="Alerts in this case"
      note={item.alerts.length}
      action={
        editable && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Link2 /> Link alerts
          </Button>
        )
      }
    >
      <DataTable
        caption="Alerts in this case"
        columns={alertColumns}
        rows={item.alerts}
        rowKey={(row) => row.alertId}
        href={(row) => pathTo.alert(row.alertId)}
        empty="No alert belongs to this case."
      />
      <Dialog open={open} onOpenChange={close} wide title="Link more alerts" description="Alerts without a case can be added here.">
        <div className="space-y-4">
          <FormError message={link.error ? messageOf(link.error) : null} />
          <AlertPicker chosen={chosen} onChange={setChosen} />
          <div className="flex justify-end gap-2">
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" disabled={chosen.length === 0} busy={link.isPending} onClick={() => link.mutate({ alertIds: chosen })}>
              Link alerts
            </Button>
          </div>
        </div>
      </Dialog>
    </Panel>
  );
}

const caseTransactions = transactionColumns();

function Involved({ item }: { item: CaseDetail }) {
  const tabs = [
    { id: "sequence", name: "Money trail", count: item.transactions.length },
    { id: "customers", name: "Customers", count: item.customers.length },
    { id: "accounts", name: "Accounts", count: item.accounts.length },
    { id: "transactions", name: "Transactions", count: item.transactions.length },
  ];
  return (
    <Panel title="Involved records" note="reached through the alerts">
      <Tabs.Root defaultValue={item.transactions.length ? "sequence" : "customers"}>
        <Tabs.List className="flex overflow-x-auto border-b px-2" aria-label="Involved records">
          {tabs.map((tab) => (
            <Tabs.Trigger
              key={tab.id}
              value={tab.id}
              className="border-b-2 border-transparent px-3 py-2 whitespace-nowrap text-muted -outline-offset-2 hover:text-ink data-[state=active]:border-accent data-[state=active]:text-ink"
            >
              {tab.name} <span className="mono text-xs text-faint">{tab.count}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="sequence">
          {item.transactions.length ? <Sequence transactions={item.transactions} /> : <Empty>These alerts do not concern single transactions.</Empty>}
        </Tabs.Content>
        <Tabs.Content value="customers">
          <DataTable
            caption="Customers"
            columns={customerColumns}
            rows={item.customers}
            rowKey={(row) => row.customerId}
            href={(row) => pathTo.customer(row.customerId)}
            empty="These alerts point to accounts, not directly to customers."
          />
        </Tabs.Content>
        <Tabs.Content value="accounts">
          <DataTable
            caption="Accounts"
            columns={accountColumns}
            rows={item.accounts}
            rowKey={(row) => row.accountId}
            href={(row) => pathTo.account(row.accountId)}
            empty="These alerts point to customers, not directly to accounts."
          />
        </Tabs.Content>
        <Tabs.Content value="transactions">
          <DataTable
            caption="Transactions"
            columns={caseTransactions}
            rows={item.transactions}
            rowKey={(row) => row.transactionId}
            href={(row) => pathTo.transaction(row.transactionId)}
            empty="These alerts do not concern single transactions."
          />
        </Tabs.Content>
      </Tabs.Root>
    </Panel>
  );
}

const KIND = { STATUS: "Status", NOTE: "Note", EVIDENCE: "Evidence", ALERT: "Alert raised", CHANGE: "Change" };

function Timeline({ item }: { item: CaseDetail }) {
  return (
    <ol className="max-h-[44rem] overflow-y-auto px-4 py-3" tabIndex={0} aria-label="Events, newest first">
      {item.timeline.map((entry, index) => (
        <li key={`${entry.at}-${index}`} className="relative border-l border-line-strong pb-4 pl-4 last:pb-0">
          <span
            aria-hidden
            className={cn("absolute top-1.5 -left-1 size-[7px]", entry.kind === "STATUS" ? "bg-accent" : entry.kind === "NOTE" ? "bg-ink" : "bg-line-strong")}
          />
          <p className="text-xs text-faint">
            {KIND[entry.kind]}, <span className="tabular-nums">{formatDateTime(entry.at)}</span>
            {entry.by && <span className="block break-all">{entry.by}</span>}
          </p>
          <p className={cn("break-words whitespace-pre-line", entry.kind === "ALERT" || entry.kind === "EVIDENCE" ? "text-muted" : "")}>
            <RecordText>{entry.text.replace(/^Status: /, "")}</RecordText>
          </p>
        </li>
      ))}
    </ol>
  );
}
