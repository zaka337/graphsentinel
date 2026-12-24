"use client";

import { useState } from "react";
import { SelectFilter } from "@/components/ui/filters";
import { Panel } from "@/components/ui/layout";
import { Pagination } from "@/components/ui/pagination";
import { DataTable } from "@/components/ui/table";
import { usePage } from "@/hooks/use-page";
import type { Transaction } from "@/lib/types";
import { pathTo, transactionColumns } from "./columns";

/** The transactions of one customer or account. */
export function TransactionHistory({ path, account }: { path: string; account?: string }) {
  const [page, setPage] = useState(1);
  const [direction, setDirection] = useState("all");
  const query = usePage<Transaction>(path, { page, pageSize: 10, direction: account && direction });
  return (
    <Panel
      title="Transaction history"
      action={
        account && (
          <SelectFilter
            name="Direction"
            value={direction}
            all={null}
            options={[
              ["all", "In and out"],
              ["in", "Incoming"],
              ["out", "Outgoing"],
            ]}
            onChange={(value) => {
              setDirection(value);
              setPage(1);
            }}
          />
        )
      }
    >
      <DataTable
        caption="Transaction history"
        columns={transactionColumns(account).filter((column) => account || column.header !== "Type")}
        rows={query.data?.items}
        rowKey={(row) => row.transactionId}
        href={(row) => pathTo.transaction(row.transactionId)}
        error={query.error}
        retry={query.refetch}
        stale={query.isPlaceholderData}
        empty="There are no transactions here."
      />
      {query.data && <Pagination {...query.data} onPage={setPage} />}
    </Panel>
  );
}
