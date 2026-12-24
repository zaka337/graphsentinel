"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatNumber } from "@/lib/format";
import type { BenchmarkSize, Measurement } from "@/lib/types";

const COLORS = ["var(--chart-1)", "var(--chart-2)"];
const TICK = { fill: "var(--faint)", fontSize: 11 };

export const formatMs = (value: number) =>
  `${value.toLocaleString("en-US", { minimumFractionDigits: value < 100 ? 1 : 0, maximumFractionDigits: value < 100 ? 1 : 0 })} ms`;

export interface Series {
  key: string;
  name: string;
}

/** Average time against the number of transactions in the database. */
export function SizeChart({ title, lines, sizes, results }: { title: string; lines: Series[]; sizes: BenchmarkSize[]; results: Measurement[] }) {
  const find = (key: string, customers: number) => results.find((row) => row.key === key && row.customers === customers);
  const data = sizes.map((size) => ({
    transactions: size.transactions,
    rows: lines.map((line) => find(line.key, size.customers)),
  }));
  const last = data.at(-1)!;
  return (
    <figure className="min-w-0 px-4 py-3">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      {lines.length > 1 && (
        <ul className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
          {lines.map((line, index) => (
            <li key={line.key} className="flex items-center gap-1.5">
              <span className="h-0.5 w-3.5" style={{ background: COLORS[index] }} aria-hidden /> {line.name}
            </li>
          ))}
        </ul>
      )}
      <div role="img" aria-label={`${title}: ${lines.map((line, index) => `${line.name} ${formatMs(last.rows[index]?.avgMs ?? 0)}`).join(", ")} with ${formatNumber(last.transactions)} transactions. All values are in the table below.`}>
        <ResponsiveContainer width="100%" height={170}>
          <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="transactions"
              type="number"
              domain={[0, "dataMax"]}
              ticks={[0, ...data.map((row) => row.transactions)]}
              tickFormatter={formatCompact}
              tickLine={false}
              axisLine={{ stroke: "var(--line-strong)" }}
              tick={TICK}
            />
            <YAxis width={44} domain={[0, "auto"]} tickFormatter={formatCompact} tickLine={false} axisLine={false} tick={TICK} />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--line-strong)" }}
              content={({ active, payload }) => {
                const point = active && (payload?.[0]?.payload as (typeof data)[number] | undefined);
                return point ? (
                  <div className="rounded-sm border border-line-strong bg-raised px-3 py-2 text-xs shadow-xl">
                    <p className="mb-1 text-faint">{formatNumber(point.transactions)} transactions</p>
                    {point.rows.map((row, index) =>
                      row ? (
                        <p key={row.key} className="flex items-center gap-2">
                          <span className="size-2" style={{ background: COLORS[index] }} aria-hidden />
                          {lines[index].name}
                          <span className="mono ml-auto pl-3">{formatMs(row.avgMs)}</span>
                          <span className="mono text-faint">
                            {formatMs(row.minMs)} to {formatMs(row.maxMs)}
                          </span>
                        </p>
                      ) : null,
                    )}
                  </div>
                ) : null;
              }}
            />
            {lines.map((line, index) => (
              <Line
                key={line.key}
                dataKey={(row: (typeof data)[number]) => row.rows[index]?.avgMs}
                name={line.name}
                type="linear"
                stroke={COLORS[index]}
                strokeWidth={2}
                dot={{ r: 4, fill: COLORS[index], stroke: "var(--panel)", strokeWidth: 2 }}
                activeDot={{ r: 5, stroke: "var(--panel)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
