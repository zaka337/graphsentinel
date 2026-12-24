"use client";

import { InputFilter, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { useFilters } from "@/hooks/use-filters";
import { RISKS } from "@/lib/types";
import type { Transaction } from "@/lib/types";
import { pathTo, transactionColumns } from "./columns";
import { RecordList } from "./list";

const columns = transactionColumns();

export function TransactionList() {
  const { get } = useFilters();
  const [from, to] = [get("from"), get("to")];
  return (
    <RecordList<Transaction>
      title="Transactions"
      path="/transactions"
      names={["search", "minAmount", "maxAmount", "status", "transactionType", "riskCategory", "sort"]}
      params={{ since: from && `${from}T00:00:00Z`, until: to && `${to}T23:59:59Z` }}
      columns={columns}
      rowKey={(row) => row.transactionId}
      href={(row) => pathTo.transaction(row.transactionId)}
      empty="No transaction matches these filters."
      filters={({ get, set }) => (
        <>
          <SearchFilter value={get("search")} onChange={(search) => set({ search })} placeholder="Transaction ID" />
          <InputFilter name="From" type="date" value={from} onChange={(value) => set({ from: value })} />
          <InputFilter name="To" type="date" value={to} onChange={(value) => set({ to: value })} />
          <InputFilter name="Min. amount" type="number" value={get("minAmount")} onChange={(minAmount) => set({ minAmount })} />
          <InputFilter name="Max. amount" type="number" value={get("maxAmount")} onChange={(maxAmount) => set({ maxAmount })} />
          <SelectFilter
            name="Type"
            value={get("transactionType")}
            options={["TRANSFER", "PAYMENT", "DEPOSIT", "WITHDRAWAL"]}
            onChange={(transactionType) => set({ transactionType })}
          />
          <SelectFilter
            name="Status"
            value={get("status")}
            options={["PENDING", "COMPLETED", "FAILED", "REVERSED"]}
            onChange={(status) => set({ status })}
          />
          <SelectFilter name="Risk level" value={get("riskCategory")} options={RISKS} onChange={(riskCategory) => set({ riskCategory })} />
          <SelectFilter
            name="Sort by"
            value={get("sort")}
            all={null}
            options={[
              ["", "Newest"],
              ["oldest", "Oldest"],
              ["amount", "Largest amount"],
              ["risk", "Highest risk"],
            ]}
            onChange={(sort) => set({ sort })}
          />
        </>
      )}
    />
  );
}
