"use client";

import { Play, SlidersHorizontal } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { PageHeader, Panel } from "@/components/ui/layout";
import { RiskLevel } from "@/components/ui/risk";
import { type Column, DataTable } from "@/components/ui/table";
import { useRules } from "@/features/cases/alert-list";
import { useAction } from "@/hooks/use-action";
import { useRole } from "@/hooks/use-session";
import { api, messageOf } from "@/lib/api";
import { formatNumber, parameterLabel, plural } from "@/lib/format";
import type { RiskRule, RunSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

const limits = (rule: RiskRule) =>
  Object.entries(rule.parameters).map(([name, value]) => `${parameterLabel(name)}: ${formatNumber(value)}`);

export function RuleList() {
  const rules = useRules();
  const { isAdmin } = useRole();
  const [editing, setEditing] = useState<RiskRule | null>(null);
  const [asking, setAsking] = useState(false);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const run = useAction({
    run: () => api<RunSummary>("/risk/runs", { method: "POST" }),
    done: (result) => `Risk engine finished in ${result.seconds} seconds, ${plural(result.newAlerts, "new alert")}`,
    then: (result) => {
      setSummary(result);
      setAsking(false);
    },
  });

  const columns: Column<RiskRule>[] = [
    {
      header: "Rule",
      cell: (rule) => (
        <div className={cn(!rule.enabled && "opacity-60")}>
          <span className="mono mr-2 text-xs text-faint">{rule.ruleId}</span>
          <span className="font-medium">{rule.name}</span>
          <span className="block max-w-prose text-muted">{rule.description}</span>
        </div>
      ),
    },
    { header: "Severity", cell: (rule) => <RiskLevel level={rule.severity} /> },
    { header: "Points", cell: (rule) => <span className="mono">{rule.points}</span>, right: true },
    {
      header: "Limits",
      cell: (rule) => (
        <ul className="text-xs text-muted">
          {limits(rule).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      ),
    },
    { header: "State", cell: (rule) => <span className="text-xs text-muted">{rule.enabled ? "On" : "Off"}</span> },
    ...(summary
      ? [{ header: "Found", right: true, cell: (rule: RiskRule) => <span className="mono">{summary.findingsPerRule[rule.ruleId] ?? 0}</span> }]
      : []),
    ...(isAdmin
      ? [
          {
            header: "Change",
            right: true,
            cell: (rule: RiskRule) => (
              <Button size="sm" onClick={() => setEditing(rule)} aria-label={`Adjust ${rule.name}`}>
                <SlidersHorizontal /> Adjust
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Risk rules"
        meta="A score is the sum of the points of all rules that apply, at most 100."
        actions={
          isAdmin && (
            <Button variant="primary" onClick={() => setAsking(true)}>
              <Play /> Run risk engine
            </Button>
          )
        }
      />
      {summary && (
        <p role="status" className="note mb-6">
          Last run: {plural(summary.assessed.Customer ?? 0, "customer")}, {plural(summary.assessed.Account ?? 0, "account")} and{" "}
          {plural(summary.assessed.Transaction ?? 0, "transaction")} have at least one finding. {plural(summary.newAlerts, "new alert")}.
        </p>
      )}
      <Panel title="Rules">
        <DataTable caption="Risk rules" columns={columns} rows={rules.data} rowKey={(rule) => rule.ruleId} error={rules.error} retry={rules.refetch} empty="There are no rules." />
      </Panel>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Run the risk engine?"
        description="It recalculates every score with the current rules and adds alerts for new findings. Existing alerts keep their status."
        action="Run"
        busy={run.isPending}
        onConfirm={() => run.mutate()}
      />
      {editing && <RuleDialog rule={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function RuleDialog({ rule, onClose }: { rule: RiskRule; onClose: () => void }) {
  const [points, setPoints] = useState(String(rule.points));
  const [enabled, setEnabled] = useState(rule.enabled);
  const [values, setValues] = useState(Object.fromEntries(Object.entries(rule.parameters).map(([name, value]) => [name, String(value)])));
  const [touched, setTouched] = useState(false);
  const save = useAction({
    run: () =>
      api(`/risk/rules/${rule.ruleId}`, {
        method: "PATCH",
        body: {
          points: Number(points),
          enabled,
          parameters: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, Number(value)])),
        },
      }),
    done: `${rule.name} saved. Run the risk engine to apply it.`,
    then: onClose,
    quiet: true,
  });
  const whole = (text: string, low: number, high: number) => {
    const value = Number(text);
    return text.trim() !== "" && Number.isInteger(value) && value >= low && value <= high ? undefined : `Enter a whole number from ${low} to ${formatNumber(high)}`;
  };
  const problems = {
    points: whole(points, 0, 100),
    ...Object.fromEntries(Object.entries(values).map(([name, value]) => [name, whole(value, 1, 10_000_000)])),
  } as Record<string, string | undefined>;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!Object.values(problems).some(Boolean)) save.mutate();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Adjust ${rule.name}`} description={rule.description}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormError message={save.error ? messageOf(save.error) : null} />
        <Field label="Points" hint="Added to the score once, however often the rule applies" error={touched ? problems.points : undefined}>
          <input inputMode="numeric" className="field mono" value={points} onChange={(event) => setPoints(event.target.value)} />
        </Field>
        {Object.entries(values).map(([name, value]) => (
          <Field key={name} label={parameterLabel(name)} error={touched ? problems[name] : undefined}>
            <input inputMode="numeric" className="field mono" value={value} onChange={(event) => setValues({ ...values, [name]: event.target.value })} />
          </Field>
        ))}
        <label className="flex items-center gap-2">
          <input type="checkbox" className="accent-[var(--accent-fill)]" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
          Use this rule
        </label>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
