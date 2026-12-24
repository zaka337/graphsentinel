"use client";

import { type ReactNode, useState } from "react";
import { FilterBar } from "@/components/ui/filters";
import { PageHeader } from "@/components/ui/layout";
import { Pagination } from "@/components/ui/pagination";
import { type Column, DataTable } from "@/components/ui/table";
import { useFilters } from "@/hooks/use-filters";
import { usePage } from "@/hooks/use-page";
import type { Params } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { Reader, useWide } from "./reader";

/** A filtered, sorted and paged list whose state lives in the address. */
export function RecordList<T>({
  title,
  path,
  names,
  params,
  filters,
  columns,
  rowKey,
  href,
  empty,
  actions,
  beside,
}: {
  title: string;
  path: string;
  /** The address parameters that the server understands under the same name. */
  names: string[];
  /** Values that need translation first, or fixed values. */
  params?: Params;
  filters: (state: ReturnType<typeof useFilters>) => ReactNode;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  href: (row: T) => string;
  empty: string;
  actions?: ReactNode;
  /** On a wide screen, the chosen record is shown beside the list, so that nobody has to go back and forth. */
  beside?: { name: string; columns: Column<T>[]; view: (id: string) => ReactNode };
}) {
  const state = useFilters();
  const page = Math.max(1, Number.parseInt(state.get("page"), 10) || 1);
  const chosen = { ...Object.fromEntries(names.map((name) => [name, state.get(name)])), page };
  const query = usePage<T>(path, { ...chosen, ...params });
  const wide = useWide() && Boolean(beside);
  const rows = query.data?.items;
  // The first record opens by itself. It stays open, even if a change makes it leave the list, until the filters change.
  // The address is left alone here: changing it could cancel a click on another page.
  const view = JSON.stringify(chosen);
  const first = rows?.[0] && !query.isPlaceholderData ? rowKey(rows[0]) : "";
  const [opened, setOpened] = useState({ view: "", key: "" });
  if (wide && first && opened.view !== view) setOpened({ view, key: first });
  const open = wide ? state.get("open") || (opened.view === view ? opened.key : "") : "";

  const list = (
    <>
      <PageHeader
        title={title}
        meta={query.data ? `${formatNumber(query.data.total)} ${state.active ? "match the filters" : "in total"}` : "Loading"}
        actions={actions}
      />
      <div className="sheet">
        <FilterBar active={state.active} onClear={state.clear}>
          {filters(state)}
        </FilterBar>
        <DataTable
          caption={title}
          columns={wide && beside ? beside.columns : columns}
          rows={rows}
          onOpen={wide ? (row) => state.set({ open: rowKey(row) }) : undefined}
          current={open || undefined}
          rowKey={rowKey}
          href={href}
          error={query.error}
          retry={query.refetch}
          stale={query.isPlaceholderData}
          empty={empty}
        />
        {query.data && (
          <Pagination {...query.data} onPage={(next) => state.set({ page: next > 1 ? String(next) : null })} />
        )}
      </div>
    </>
  );
  if (!wide || !beside) return list;
  return (
    <div className="grid grid-cols-[minmax(24rem,2fr)_minmax(0,3fr)] gap-x-12">
      <div className="min-w-0">{list}</div>
      <Reader
        name={beside.name}
        open={open}
        keys={rows?.map(rowKey) ?? []}
        href={(key) => `${path}/${encodeURIComponent(key)}`}
        onOpen={(key) => state.set({ open: key })}
      >
        {open && beside.view(open)}
      </Reader>
    </div>
  );
}
