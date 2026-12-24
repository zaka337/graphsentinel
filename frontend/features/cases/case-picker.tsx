"use client";

import { useState } from "react";
import { Status } from "@/components/ui/risk";
import { Empty, Failed, Loading } from "@/components/ui/states";
import { useDebounced } from "@/hooks/use-debounced";
import { usePage } from "@/hooks/use-page";
import type { CaseRow } from "@/lib/types";

/** Choose one of the cases that are still being worked on. */
export function CasePicker({ chosen, onChange }: { chosen: string | null; onChange: (caseId: string) => void }) {
  const [text, setText] = useState("");
  const cases = usePage<CaseRow>("/investigations", { active: true, search: useDebounced(text), sort: "updated", pageSize: 25 });
  return (
    <div>
      <input
        type="search"
        autoFocus
        className="field rounded-b-none"
        placeholder="Case ID, title or investigator"
        aria-label="Search cases"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="max-h-64 overflow-y-auto rounded-b-md border border-t-0 border-line-strong">
        {cases.error && !cases.data ? (
          <Failed error={cases.error} retry={cases.refetch} />
        ) : !cases.data ? (
          <Loading rows={3} />
        ) : cases.data.items.length === 0 ? (
          <Empty>No open case matches.</Empty>
        ) : (
          <ul className="divide-y" role="radiogroup" aria-label="Cases">
            {cases.data.items.map((row) => (
              <li key={row.caseId}>
                <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-raised">
                  <input
                    type="radio"
                    name="case"
                    className="mt-1 accent-[var(--accent-fill)]"
                    checked={chosen === row.caseId}
                    onChange={() => onChange(row.caseId)}
                  />
                  <span className="min-w-0 grow">
                    <span className="block truncate">{row.title}</span>
                    <span className="flex gap-3 text-xs text-faint">
                      <span className="mono">{row.caseId}</span>
                      <Status value={row.status} />
                      {row.investigatorName ?? "Not assigned"}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
