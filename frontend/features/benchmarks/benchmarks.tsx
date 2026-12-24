"use client";

import { useQuery } from "@tanstack/react-query";
import { PageHeader, Panel } from "@/components/ui/layout";
import { Empty, Failed, Loading } from "@/components/ui/states";
import { type Column, DataTable } from "@/components/ui/table";
import { useFilters } from "@/hooks/use-filters";
import { api } from "@/lib/api";
import { formatCompact, formatDateTime, formatNumber } from "@/lib/format";
import type { BenchmarkRun, BenchmarkSize, Measurement } from "@/lib/types";
import { formatMs, type Series, SizeChart } from "./size-chart";

const AVERAGE = (key: string): Series[] => [{ key, name: "Average" }];
const PAIR = (key: string): Series[] => [
  { key: `${key}-with`, name: "With index" },
  { key: `${key}-without`, name: "Without index" },
];
const SECTIONS: { title: string; note: string; charts: [string, Series[]][] }[] = [
  {
    title: "With and without an index",
    note: "the same statement, before and after DROP INDEX",
    charts: [
      ["Find a transaction by its id", PAIR("lookup-id")],
      ["Transactions of one day", PAIR("lookup-range")],
    ],
  },
  {
    title: "Following relationships",
    note: "starting from one random account",
    charts: [
      ["Accounts within 1 transfer", AVERAGE("hops-1")],
      ["Accounts within 2 transfers", AVERAGE("hops-2")],
      ["Accounts within 3 transfers", AVERAGE("hops-3")],
      ["Accounts within 4 transfers", AVERAGE("hops-4")],
      ["Shortest path between two accounts", AVERAGE("shortest-path")],
    ],
  },
  {
    title: "Whole graph",
    note: "patterns and totals over all records",
    charts: [
      ["Pairs of customers sharing a device", AVERAGE("shared-devices")],
      ["Circular transfers over three accounts", AVERAGE("rings")],
      ["Transactions and volume per day", AVERAGE("per-day")],
      ["Payments per merchant category", AVERAGE("per-category")],
    ],
  },
  {
    title: "Single records",
    note: "reading and writing",
    charts: [
      ["Read one document by record id", AVERAGE("by-rid")],
      ["Insert 1 record", AVERAGE("insert-1")],
      [
        "Insert 100 records",
        [
          { key: "insert-100-together", name: "One transaction" },
          { key: "insert-100-apart", name: "100 transactions" },
        ],
      ],
    ],
  },
];

export function Benchmarks() {
  const run = useQuery({ queryKey: ["benchmarks"], queryFn: () => api<BenchmarkRun | null>("/benchmarks/latest") });
  return (
    <>
      <PageHeader
        title="Benchmarks"
        meta={run.data ? `Measured ${formatDateTime(run.data.startedAt)} UTC on ${run.data.sizes.length} sizes of the synthetic dataset` : "OrientDB measured on growing datasets"}
      />
      {run.error && !run.data ? (
        <Failed error={run.error} retry={run.refetch} />
      ) : run.data === undefined ? (
        <Loading />
      ) : run.data === null ? (
        <div className="sheet">
          <Empty>
            No measurement is stored yet. Run <code className="font-mono">python database/benchmark.py --store</code> in the project folder.
          </Empty>
        </div>
      ) : (
        <Report run={run.data} />
      )}
    </>
  );
}

function Report({ run }: { run: BenchmarkRun }) {
  const largest = run.sizes.at(-1)!;
  const at = (key: string) => run.results.find((row) => row.key === key && row.customers === largest.customers);
  const [fast, slow, empty] = [at("lookup-id-with"), at("lookup-id-without"), at("empty")];
  return (
    <div className="grid gap-8">
      {fast && slow && (
        <p className="note text-base">
          Among {formatNumber(largest.transactions)} transactions, finding one by its id takes <span className="mono">{formatMs(fast.avgMs)}</span> with an index
          and <span className="mono">{formatMs(slow.avgMs)}</span> without.{" "}
          {empty && (
            <span className="text-muted">
              An empty request already takes <span className="mono">{formatMs(empty.avgMs)}</span>.
            </span>
          )}
        </p>
      )}
      {SECTIONS.map((section) => (
        <Panel key={section.title} title={section.title} note={section.note}>
          <p className="px-4 pt-3 text-xs text-faint">Average time in ms, by number of transactions in the database</p>
          <div className="grid md:grid-cols-2 xl:grid-cols-3">
            {section.charts.map(([title, lines]) => (
              <SizeChart key={title} title={title} lines={lines} sizes={run.sizes} results={run.results} />
            ))}
          </div>
        </Panel>
      ))}
      <Sizes sizes={run.sizes} />
      <AllResults run={run} />
      <Panel title="How it was measured">
        <ul className="list-disc space-y-1.5 py-3 pr-4 pl-9 text-pretty text-muted">
          <li>One client sends one request at a time. The time runs from sending the request to receiving the whole answer, so it includes HTTP and JSON.</li>
          <li>Every query ran five times unmeasured and then {run.results[0]?.executions} times measured, each time with another record.</li>
          <li>The largest value can come from a pause of the Java server or from other programs. The median is less sensitive to that.</li>
          <li>The data fits into memory, so reading from disk was not tested. Several users at once were not tested either.</li>
          <li>Only OrientDB was measured. The numbers say nothing about other databases.</li>
        </ul>
        <dl className="grid gap-x-8 gap-y-2 border-t px-4 py-3 sm:grid-cols-2">
          {Object.entries(run.environment).map(([name, value]) => (
            <div key={name}>
              <dt className="label capitalize">{name}</dt>
              <dd className="text-sm">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}

function Sizes({ sizes }: { sizes: BenchmarkSize[] }) {
  const columns: Column<BenchmarkSize>[] = [
    ...(["customers", "transactions", "vertices", "edges"] as const).map((name) => ({
      header: name[0].toUpperCase() + name.slice(1),
      right: true,
      cell: (row: BenchmarkSize) => <span className="mono">{formatNumber(row[name])}</span>,
    })),
    { header: "Load time", right: true, cell: (row) => <span className="mono">{row.loadSeconds.toFixed(1)} s</span> },
    { header: "Records per second", right: true, cell: (row) => <span className="mono">{formatNumber(row.recordsPerSecond)}</span> },
  ];
  return (
    <Panel title="Datasets" note="loaded in transactions of 500 records, once per size">
      <DataTable caption="Datasets" columns={columns} rows={sizes} rowKey={(row) => String(row.customers)} empty="No sizes." />
    </Panel>
  );
}

function AllResults({ run }: { run: BenchmarkRun }) {
  const filters = useFilters();
  const chosen = run.sizes.find((size) => String(size.customers) === filters.get("size")) ?? run.sizes.at(-1)!;
  const time = (header: string, key: "avgMs" | "minMs" | "medianMs" | "maxMs"): Column<Measurement> => ({
    header,
    right: true,
    cell: (row) => <span className="mono whitespace-nowrap">{formatMs(row[key])}</span>,
  });
  const columns: Column<Measurement>[] = [
    {
      header: "Query",
      cell: (row) => (
        <details>
          <summary>{row.title}</summary>
          <code className="mt-1 block max-w-xl font-mono text-xs break-words whitespace-pre-wrap text-muted">{row.query}</code>
        </details>
      ),
    },
    time("Average", "avgMs"),
    time("Minimum", "minMs"),
    time("Median", "medianMs"),
    time("Maximum", "maxMs"),
    { header: "Runs", right: true, cell: (row) => <span className="mono">{row.executions}</span> },
    { header: "Results", right: true, cell: (row) => <span className="mono">{row.resultCount.toLocaleString("en-US")}</span> },
    { header: "Index", extra: true, cell: (row) => <span className="text-muted">{row.index}</span> },
  ];
  return (
    <Panel
      title="All measurements"
      action={
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">Transactions</span>
          <select aria-label="Transactions" className="field h-8 w-auto py-0" value={chosen.customers} onChange={(event) => filters.set({ size: event.target.value })}>
            {run.sizes.map((size) => (
              <option key={size.customers} value={size.customers}>
                {formatCompact(size.transactions)}
              </option>
            ))}
          </select>
        </label>
      }
    >
      <DataTable
        caption="All measurements"
        columns={columns}
        rows={run.results.filter((row) => row.customers === chosen.customers)}
        rowKey={(row) => row.key}
        empty="Nothing was measured for this size."
      />
      <p className="border-t px-4 py-2 text-xs text-faint">Results: average number of records found, accounts reached, or records inserted. Open a query to see its SQL.</p>
    </Panel>
  );
}
