"use client";

import { SearchFilter, SelectFilter } from "@/components/ui/filters";
import { RISKS } from "@/lib/types";
import type { Customer } from "@/lib/types";
import { customerColumns, pathTo } from "./columns";
import { RecordList } from "./list";

export function CustomerList() {
  return (
    <RecordList<Customer>
      title="Customers"
      path="/customers"
      names={["search", "riskLevel", "status", "sort"]}
      columns={customerColumns}
      rowKey={(row) => row.customerId}
      href={(row) => pathTo.customer(row.customerId)}
      empty="No customer matches these filters."
      filters={({ get, set }) => (
        <>
          <SearchFilter value={get("search")} onChange={(search) => set({ search })} placeholder="Name, e-mail or customer ID" />
          <SelectFilter name="Risk level" value={get("riskLevel")} options={RISKS} onChange={(riskLevel) => set({ riskLevel })} />
          <SelectFilter
            name="Status"
            value={get("status")}
            options={["ACTIVE", "SUSPENDED", "CLOSED"]}
            onChange={(status) => set({ status })}
          />
          <SelectFilter
            name="Sort by"
            value={get("sort")}
            all={null}
            options={[
              ["", "Highest risk"],
              ["name", "Name"],
              ["newest", "Newest customer"],
            ]}
            onChange={(sort) => set({ sort })}
          />
        </>
      )}
    />
  );
}
