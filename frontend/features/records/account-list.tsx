"use client";

import { SearchFilter, SelectFilter } from "@/components/ui/filters";
import { RISKS } from "@/lib/types";
import type { Account } from "@/lib/types";
import { accountColumns, pathTo } from "./columns";
import { RecordList } from "./list";

export function AccountList() {
  return (
    <RecordList<Account>
      title="Accounts"
      path="/accounts"
      names={["search", "accountType", "status", "riskCategory", "highRisk", "sort"]}
      columns={accountColumns}
      rowKey={(row) => row.accountId}
      href={(row) => pathTo.account(row.accountId)}
      empty="No account matches these filters."
      filters={({ get, set }) => (
        <>
          <SearchFilter value={get("search")} onChange={(search) => set({ search })} placeholder="Account ID, number or owner" />
          <SelectFilter
            name="Risk level"
            value={get("highRisk") ? "highRisk" : get("riskCategory")}
            options={[["highRisk", "High or critical"], ...RISKS]}
            onChange={(value) => set(value === "highRisk" ? { highRisk: "true", riskCategory: null } : { riskCategory: value, highRisk: null })}
          />
          <SelectFilter
            name="Type"
            value={get("accountType")}
            options={["CHECKING", "SAVINGS", "BUSINESS"]}
            onChange={(accountType) => set({ accountType })}
          />
          <SelectFilter
            name="Status"
            value={get("status")}
            options={["ACTIVE", "FROZEN", "CLOSED"]}
            onChange={(status) => set({ status })}
          />
          <SelectFilter
            name="Sort by"
            value={get("sort") === "risk" ? "" : get("sort")}
            all={null}
            options={[
              ["", "Highest risk"],
              ["balance", "Highest balance"],
              ["activity", "Latest activity"],
            ]}
            onChange={(sort) => set({ sort })}
          />
        </>
      )}
    />
  );
}
