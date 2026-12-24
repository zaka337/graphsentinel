"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Empty, Failed, Skeleton } from "./states";

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  right?: boolean;
  /** Left out where the table has little room. */
  extra?: boolean;
}

interface Props<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  /** The page of a row. Its first cell should hold the same link, for the keyboard. */
  href?: (row: T) => string;
  /** Opens a row beside the list instead of on its own page. */
  onOpen?: (row: T) => void;
  /** The key of the row that is open beside the list. */
  current?: string;
  error?: unknown;
  retry?: () => void;
  empty: ReactNode;
  stale?: boolean;
}

export function DataTable<T>({ caption, columns, rows, rowKey, href, onOpen, current, error, retry, empty, stale }: Props<T>) {
  const router = useRouter();
  if (error && !rows) return <Failed error={error} retry={retry} />;
  if (rows?.length === 0) return typeof empty === "string" ? <Empty>{empty}</Empty> : empty;
  const hidden = (column: Column<T>) => column.extra && "@max-3xl:hidden";

  return (
    <div className="@container relative overflow-x-auto" tabIndex={0} role="group" aria-label={`${caption}, scrollable`}>
      <table className={cn("w-full text-sm transition-opacity", stale && "opacity-60")} aria-busy={!rows || stale}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line-strong">
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={cn("label px-3 py-2 text-left whitespace-nowrap first:pl-4 last:pr-4", column.right && "text-right", hidden(column))}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows
            ? rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className={cn(
                    "hover:bg-accent-wash",
                    current === rowKey(row) ? "bg-accent-wash" : "even:bg-raised",
                    (href || onOpen) && "cursor-pointer",
                  )}
                  aria-current={current === rowKey(row) || undefined}
                  onClick={(event) => {
                    const target = event.target as HTMLElement;
                    // A plain click opens beside the list; with Ctrl or the middle button the link opens as usual.
                    if (onOpen && !event.ctrlKey && !event.metaKey && !event.shiftKey && !target.closest("button, input, label")) {
                      event.preventDefault();
                      onOpen(row);
                      return;
                    }
                    const onControl = target.closest("a, button, input, label");
                    if (href && !onControl && !window.getSelection()?.toString()) router.push(href(row));
                  }}
                >
                  {columns.map((column) => (
                    <td
                      key={column.header}
                      className={cn("px-3 py-2 align-top max-lg:first:min-w-44 first:pl-4 last:pr-4", column.right && "text-right", hidden(column))}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            : Array.from({ length: 8 }, (_, index) => (
                <tr key={index}>
                  {columns.map((column) => (
                    <td key={column.header} className={cn("px-3 py-2.5 first:pl-4 last:pr-4", hidden(column))}>
                      <Skeleton className="h-4" />
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}
