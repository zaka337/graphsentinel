"use client";

import { type ReactNode, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompact, formatDate, formatShortDate } from "@/lib/format";
import { Button } from "./button";

export interface Series<T> {
  key: keyof T & string;
  name: string;
  format: (value: number) => string;
}

const COLORS = ["var(--chart-1)", "var(--chart-2)"];

interface Props<T> {
  data: T[];
  series: Series<T>[];
  kind: "area" | "bar";
  height?: number;
  /** Charts with the same id share one crosshair. */
  sync?: string;
}

/** A daily series. Every row needs a "day". */
export function DailyChart<T extends { day: string }>({ data, series, kind, height = 200, sync }: Props<T>) {
  const Chart = kind === "area" ? AreaChart : BarChart;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <Chart data={data} syncId={sync} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis
          dataKey="day"
          tickFormatter={formatShortDate}
          minTickGap={48}
          tickLine={false}
          axisLine={{ stroke: "var(--line-strong)" }}
          tick={{ fill: "var(--faint)", fontSize: 11 }}
        />
        <YAxis
          width={44}
          allowDecimals={false}
          tickFormatter={formatCompact}
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--faint)", fontSize: 11 }}
        />
        <Tooltip
          isAnimationActive={false}
          cursor={kind === "area" ? { stroke: "var(--line-strong)" } : { fill: "var(--raised)" }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <div className="rounded-sm border border-line-strong bg-raised px-3 py-2 text-xs shadow-xl">
                <p className="mb-1 text-faint">{formatDate(String(label))}</p>
                {series.map((item, index) => (
                  <p key={item.key} className="flex items-center gap-2">
                    <span className="size-2" style={{ background: COLORS[index] }} aria-hidden />
                    {item.name}
                    <span className="mono ml-auto pl-3">{item.format(Number(payload[0].payload[item.key]))}</span>
                  </p>
                ))}
              </div>
            ) : null
          }
        />
        {series.length > 1 && (
          <Legend
            verticalAlign="top"
            align="left"
            height={28}
            iconType="square"
            iconSize={8}
            formatter={(name) => <span style={{ color: "var(--muted)", fontSize: 12 }}>{name}</span>}
          />
        )}
        {series.map((item, index) =>
          kind === "area" ? (
            <Area
              key={item.key}
              dataKey={(row: T) => Number(row[item.key])}
              name={item.name}
              type="linear"
              stroke={COLORS[index]}
              strokeWidth={2}
              fill={COLORS[index]}
              fillOpacity={0.1}
              activeDot={{ r: 4, stroke: "var(--panel)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ) : (
            <Bar
              key={item.key}
              dataKey={(row: T) => Number(row[item.key])}
              name={item.name}
              fill={COLORS[index]}
              maxBarSize={24}
              radius={[2, 2, 0, 0]}
              isAnimationActive={false}
            />
          ),
        )}
      </Chart>
    </ResponsiveContainer>
  );
}

/** The same numbers as a chart or as a table. */
export function ChartOrTable<T extends { day: string }>({
  caption,
  data,
  series,
  children,
  controls,
}: {
  caption: string;
  data: T[];
  series: Series<T>[];
  children: ReactNode;
  controls?: ReactNode;
}) {
  const [table, setTable] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-3">
        {controls ?? <span />}
        <Button size="sm" variant="ghost" onClick={() => setTable(!table)}>
          {table ? "Show chart" : "Show as table"}
        </Button>
      </div>
      {table ? (
        <div className="m-4 max-h-80 overflow-auto border" tabIndex={0} role="group" aria-label="Values, scrollable">
          <table className="w-full text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="sticky top-0 bg-raised">
              <tr>
                <th scope="col" className="label px-3 py-1.5 text-left">
                  Day
                </th>
                {series.map((item) => (
                  <th key={item.key} scope="col" className="label px-3 py-1.5 text-right">
                    {item.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.toReversed().map((row) => (
                <tr key={row.day}>
                  <td className="px-3 py-1">{formatDate(row.day)}</td>
                  {series.map((item) => (
                    <td key={item.key} className="mono px-3 py-1 text-right">
                      {item.format(Number(row[item.key]))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-4 pb-3">{children}</div>
      )}
    </>
  );
}
