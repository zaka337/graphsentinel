"use client";

import { useState } from "react";
import { RiskLevel } from "@/components/ui/risk";
import { Empty, Failed, Loading } from "@/components/ui/states";
import { useDebounced } from "@/hooks/use-debounced";
import { usePage } from "@/hooks/use-page";
import { alertName, plural } from "@/lib/format";
import type { AlertRow } from "@/lib/types";

/** Choose among the open alerts that no case has taken yet. */
export function AlertPicker({ chosen, onChange }: { chosen: string[]; onChange: (ids: string[]) => void }) {
  const [text, setText] = useState("");
  const alerts = usePage<AlertRow>("/alerts", { unassigned: true, search: useDebounced(text), pageSize: 25 });
  return (
    <fieldset>
      <legend className="label mb-1">Alerts ({chosen.length} chosen)</legend>
      <input
        type="search"
        className="field rounded-b-none"
        placeholder="Search by account, customer or text"
        aria-label="Search alerts"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
      />
      <div className="max-h-56 overflow-y-auto rounded-b-md border border-t-0 border-line-strong">
        {alerts.error && !alerts.data ? (
          <Failed error={alerts.error} retry={alerts.refetch} />
        ) : !alerts.data ? (
          <Loading rows={3} />
        ) : alerts.data.items.length === 0 ? (
          <Empty>No open alert without a case matches.</Empty>
        ) : (
          <ul className="divide-y">
            {alerts.data.items.map((alert) => (
              <li key={alert.alertId}>
                <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-raised">
                  <input
                    type="checkbox"
                    className="mt-1 accent-[var(--accent-fill)]"
                    checked={chosen.includes(alert.alertId)}
                    onChange={(event) =>
                      onChange(event.target.checked ? [...chosen, alert.alertId] : chosen.filter((id) => id !== alert.alertId))
                    }
                  />
                  <span className="min-w-0 grow">
                    <span className="flex justify-between gap-3">
                      <span className="font-medium">{alertName(alert.alertType)}</span>
                      <RiskLevel level={alert.severity} />
                    </span>
                    <span className="line-clamp-2 text-xs text-muted">{alert.description}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
      {alerts.data && alerts.data.total > alerts.data.items.length && (
        <p className="mt-1 text-xs text-faint">
          Showing {alerts.data.items.length} of {plural(alerts.data.total, "alert")}. Search to narrow the list.
        </p>
      )}
    </fieldset>
  );
}
