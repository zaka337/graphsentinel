"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Play, Waypoints } from "lucide-react";
import Link from "next/link";
import { type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/form";
import { PageHeader, Panel } from "@/components/ui/layout";
import { RecordText } from "@/components/ui/record-text";
import { Failed, Loading } from "@/components/ui/states";
import { type Column, DataTable } from "@/components/ui/table";
import { useFilters } from "@/hooks/use-filters";
import { api, messageOf } from "@/lib/api";
import { formatNumber, parameterLabel, plural } from "@/lib/format";
import type { LabOutcome, LabQuery, LabResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Sql } from "./sql";

export function Lab() {
  const filters = useFilters();
  const queries = useQuery({ queryKey: ["lab"], queryFn: () => api<LabQuery[]>("/lab/queries"), staleTime: Infinity });
  const current = queries.data?.find((query) => query.id === filters.get("query")) ?? queries.data?.[0];
  return (
    <>
      <PageHeader title="Database Intelligence Lab" meta="Twelve prepared OrientDB queries, run live with a read-only database account" />
      {queries.error && !queries.data ? (
        <Failed error={queries.error} retry={queries.refetch} />
      ) : !current ? (
        <Loading />
      ) : (
        <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[17rem_1fr]">
          <nav aria-label="Queries" className="panel max-lg:hidden">
            <ol className="py-1.5">
              {queries.data!.map((query, index) => (
                <li key={query.id}>
                  <button
                    type="button"
                    aria-current={query === current ? "true" : undefined}
                    onClick={() => filters.set({ query: query.id })}
                    className={cn("flex w-full gap-3 px-4 py-2 text-left hover:bg-raised", query === current && "bg-accent-wash")}
                  >
                    <span className="mono w-5 shrink-0 text-right text-faint">{index + 1}</span>
                    <span>
                      <span className="block">{query.name}</span>
                      <span className="block text-xs text-faint">{query.technique}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <label className="block lg:hidden">
            <span className="label mb-1 block">Query</span>
            <select className="field" value={current.id} onChange={(event) => filters.set({ query: event.target.value })}>
              {queries.data!.map((query, index) => (
                <option key={query.id} value={query.id}>
                  {index + 1}. {query.name}
                </option>
              ))}
            </select>
          </label>
          <Workbench key={current.id} query={current} />
        </div>
      )}
    </>
  );
}

type Values = Record<string, string>;

function Workbench({ query }: { query: LabQuery }) {
  const form = useForm<Values>({ defaultValues: Object.fromEntries(query.parameters.map((item) => [item.name, String(item.default)])) });
  const run = useMutation({
    mutationFn: (parameters: Values) => api<LabOutcome>(`/lab/queries/${query.id}/run`, { method: "POST", body: { parameters } }),
  });
  const outcome = run.data;
  return (
    <div className="grid min-w-0 gap-8">
      <Panel title={query.name} note={query.technique}>
        <p className="max-w-prose px-4 pt-3 text-pretty">{query.purpose}</p>
        <form noValidate onSubmit={form.handleSubmit((values) => run.mutate(values))} className="flex flex-wrap items-start gap-3 px-4 py-3">
          {query.parameters.map((item) => (
            <div key={item.name} className="w-52">
              <Field
                label={item.label}
                hint={item.low === null ? undefined : `${formatNumber(item.low)} to ${formatNumber(item.high!)}`}
                error={form.formState.errors[item.name]?.message}
              >
                <input
                  className="field mono"
                  inputMode={item.low === null ? undefined : "numeric"}
                  maxLength={60}
                  {...form.register(item.name, {
                    setValueAs: (value: string) => value.trim(),
                    required: "Enter a value",
                    validate: (value) =>
                      item.low === null
                        ? /^[A-Za-z0-9][A-Za-z0-9-]*$/.test(value.trim()) || `Enter an ID such as ${item.default}`
                        : (/^\d+$/.test(value.trim()) && Number(value) >= item.low && Number(value) <= item.high!) || "Enter a whole number in this range",
                  })}
                />
              </Field>
            </div>
          ))}
          <Button type="submit" variant="primary" busy={run.isPending} className="mt-[1.4rem]">
            {!run.isPending && <Play />} {run.isPending ? "Running" : "Run query"}
          </Button>
        </form>
        {run.error && (
          <div className="px-4 pb-3">
            <FormError message={messageOf(run.error)} />
          </div>
        )}
        <div className="divide-y border-t">
          {(outcome?.results ?? query.statements).map((statement, index) => (
            <div key={index}>
              {statement.label && <h3 className="label px-4 pt-3">{statement.label}</h3>}
              <Sql name={`SQL command${statement.label ? `, ${statement.label.toLowerCase()}` : ""}`}>{statement.sql}</Sql>
            </div>
          ))}
        </div>
        <dl className="grid gap-x-8 gap-y-3 border-t px-4 py-3 xl:grid-cols-[3fr_2fr]">
          <div>
            <dt className="label mb-0.5">How it works</dt>
            <dd className="text-pretty text-muted">{query.explanation}</dd>
          </div>
          <div>
            <dt className="label mb-0.5">Expected result</dt>
            <dd className="text-pretty text-muted">{query.expected}</dd>
          </div>
        </dl>
      </Panel>
      {outcome && <Results outcome={outcome} stale={run.isPending} />}
    </div>
  );
}

/** The queries whose answer is a piece of the graph can be continued there. */
function graphLink({ id, parameters }: LabOutcome): string | null {
  const links: Record<string, Record<string, string | number>> = {
    traverse: { kind: "customer", id: parameters.customerId, depth: parameters.depth },
    "shortest-path": { from: `customer:${parameters.fromCustomer}`, to: `customer:${parameters.toCustomer}` },
    "case-entities": { kind: "case", id: parameters.caseId, depth: 3 },
  };
  return links[id] ? `/graph?${new URLSearchParams(links[id] as Record<string, string>)}` : null;
}

function Results({ outcome, stale }: { outcome: LabOutcome; stale: boolean }) {
  const link = outcome.results[0].records > 0 ? graphLink(outcome) : null;
  const [first, second] = outcome.results;
  return (
    <>
      {second && (
        <p role="status" className="note text-base">
          {first.label}: <span className="mono">{first.executionMs.toFixed(1)} ms</span>. {second.label}:{" "}
          <span className="mono">{second.executionMs.toFixed(1)} ms</span>.
          {second.executionMs > first.executionMs && ` That is ${(second.executionMs / first.executionMs).toFixed(1)} times as long.`}
        </p>
      )}
      {outcome.results.map((result, index) => (
        <Panel
          key={index}
          title={result.label ? `Result: ${result.label.toLowerCase()}` : "Result"}
          className={cn("transition-opacity", stale && "opacity-60")}
          action={
            link && (
              <Link href={link} className="link flex items-center gap-1.5 text-sm">
                <Waypoints className="size-4" aria-hidden /> Continue in the graph explorer
              </Link>
            )
          }
        >
          <dl className="flex flex-wrap gap-x-10 gap-y-3 border-b px-4 py-3">
            <Figure name="Execution time" hint={result.repetitions > 1 ? `median of ${result.repetitions} runs` : "one run"}>
              {result.executionMs.toFixed(1)} ms
            </Figure>
            <Figure name="Returned records">{formatNumber(result.records)}</Figure>
            {Object.entries(outcome.parameters).map(([name, value]) => (
              <Figure key={name} name={parameterLabel(name)}>
                {value}
              </Figure>
            ))}
          </dl>
          <ResultTable result={result} />
          <details className="border-t">
            <summary className="px-4 py-2.5 text-sm hover:bg-raised">Execution plan from OrientDB (PROFILE)</summary>
            <pre tabIndex={0} aria-label="Execution plan" className="max-h-96 overflow-auto bg-ground px-4 py-3 font-mono text-xs leading-relaxed text-muted">
              {result.plan}
            </pre>
          </details>
        </Panel>
      ))}
      <p className="text-xs text-faint">
        Time is measured in the API server and includes the request to OrientDB. The plan comes from an additional run and shows the time inside the
        database per step (μs = millionths of a second). Dates are in UTC.
      </p>
    </>
  );
}

const Figure = ({ name, hint, children }: { name: string; hint?: string; children: ReactNode }) => (
  <div>
    <dt className="label">{name}</dt>
    <dd>
      <span className="mono text-base">{children}</span>
      {hint && <span className="ml-1.5 text-xs text-faint">{hint}</span>}
    </dd>
  </div>
);

export function showValue(value: unknown): ReactNode {
  if (value === null || value === undefined) return <span className="text-faint">null</span>;
  if (typeof value === "number") return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return <RecordText>{value.map(String).join(", ")}</RecordText>;
  if (typeof value === "string" && !value.includes(" ")) return <span className="whitespace-nowrap"><RecordText>{value}</RecordText></span>;
  return <RecordText>{typeof value === "object" ? JSON.stringify(value) : String(value)}</RecordText>;
}

function ResultTable({ result }: { result: LabResult }) {
  type Row = { number: number; values: Record<string, unknown> };
  const columns: Column<Row>[] = [
    ...result.columns.map((name, index) => ({
      header: name,
      cell: (row: Row) => <span className="mono text-[13px]">{showValue(row.values[name])}</span>,
      right: index > 0 && result.rows.every((row) => row[name] === null || typeof row[name] === "number") && typeof result.rows[0]?.[name] === "number",
    })),
  ];
  return (
    <div className="max-h-[32rem] overflow-y-auto">
      <DataTable
        caption={`${result.label ?? "Result"}: ${plural(result.records, "record")}`}
        columns={columns}
        rows={result.rows.map((values, index) => ({ number: index + 1, values }))}
        rowKey={(row) => String(row.number)}
        empty="The query ran and found nothing for these values."
      />
    </div>
  );
}
