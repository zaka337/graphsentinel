"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useId, useState } from "react";
import { useDebounced } from "@/hooks/use-debounced";
import { api, messageOf } from "@/lib/api";
import type { GraphHit } from "@/lib/types";
import { cn } from "@/lib/utils";
import { KindIcon, KINDS } from "./kinds";

/** Finds any record of the graph. The chosen one is reported and the field shows its name. */
export function NodeSearch({ label, value, onChoose, autoFocus }: { label: string; value?: string; onChoose: (hit: GraphHit) => void; autoFocus?: boolean }) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const query = useDebounced((text ?? "").trim(), 200);
  const hits = useQuery({
    queryKey: ["graph", "search", query],
    queryFn: ({ signal }) => api<GraphHit[]>("/graph/search", { params: { q: query }, signal }),
    enabled: query.length >= 2,
    placeholderData: (previous) => previous,
  });
  const open = text !== null && text.trim().length >= 2;
  const entries = open && query.length >= 2 ? (hits.data ?? []) : [];
  const current = Math.min(selected, entries.length - 1);
  const choose = (hit: GraphHit | undefined) => {
    if (!hit) return;
    setText(null);
    onChoose(hit);
  };

  return (
    <div className="relative min-w-0" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setText(null)}>
      <label htmlFor={id} className="label mb-1 block">
        {label}
      </label>
      <Search className="absolute bottom-2.5 left-2.5 size-4 text-faint" aria-hidden />
      <input
        id={id}
        type="text"
        autoFocus={autoFocus}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={entries.length ? `${id}-${current}` : undefined}
        className="field pl-8"
        placeholder="Name or ID"
        maxLength={100}
        value={text ?? value ?? ""}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setText(event.target.value);
          setSelected(0);
        }}
        onKeyDown={(event) => {
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (step && entries.length) {
            event.preventDefault();
            setSelected((current + step + entries.length) % entries.length);
          } else if (event.key === "Enter") {
            event.preventDefault();
            choose(entries[current]);
          } else if (event.key === "Escape") setText(null);
        }}
      />
      {open && (
        <div className="absolute top-full right-0 left-0 z-20 mt-1 min-w-64 rounded-md border border-line-strong bg-panel shadow-2xl">
          <ul id={`${id}-list`} role="listbox" aria-label={`${label}: results`} className="max-h-72 overflow-y-auto">
            {entries.map((hit, index) => (
              <li
                key={`${hit.kind}-${hit.id}`}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === current}
                // Keeps the focus in the field until the click is complete.
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => setSelected(index)}
                onClick={() => choose(hit)}
                className={cn("flex cursor-pointer items-center gap-2.5 px-2.5 py-1.5", index === current && "bg-accent-wash")}
              >
                <KindIcon kind={hit.kind} className="text-faint" />
                <span className="min-w-0 grow truncate">{hit.label}</span>
                <span className="mono shrink-0 text-xs text-faint">{hit.label === hit.id ? KINDS[hit.kind].one : hit.id}</span>
              </li>
            ))}
          </ul>
          {!entries.length && (
            <p role="status" className="px-2.5 py-2 text-xs text-faint">
              {hits.error ? messageOf(hits.error) : hits.isFetching || query !== text?.trim() ? "Searching…" : `Nothing matches “${query}”.`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
