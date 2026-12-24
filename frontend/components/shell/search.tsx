"use client";

import { useQuery } from "@tanstack/react-query";
import { CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useEffect, useId, useMemo, useState } from "react";
import { useDebounced } from "@/hooks/use-debounced";
import { api, messageOf } from "@/lib/api";
import { formatDateTime, label } from "@/lib/format";
import type { Role, SearchHit } from "@/lib/types";
import { cn } from "@/lib/utils";
import { navigationFor } from "./navigation";

const PATHS = { customer: "customers", account: "accounts", transaction: "transactions", alert: "alerts", case: "cases" };
const GROUPS = { customer: "Customers", account: "Accounts", transaction: "Transactions", alert: "Alerts", case: "Investigations" };

interface Entry {
  key: string;
  group: string;
  href: string;
  title: string;
  detail: string;
}

function entryOf(hit: SearchHit): Entry {
  const named = hit.kind === "customer" || hit.kind === "case" || hit.kind === "alert";
  const detail = hit.kind === "transaction" ? formatDateTime(`${hit.detail.replace(" ", "T")}Z`) : hit.detail;
  return {
    key: `${hit.kind}-${hit.id}`,
    group: GROUPS[hit.kind],
    href: `/${PATHS[hit.kind]}/${encodeURIComponent(hit.id)}`,
    title: named ? hit.title : hit.id,
    detail: named ? `${hit.id}, ${/^[A-Z_]+$/.test(detail) ? label(detail) : detail}` : `${/^[A-Z_]+$/.test(hit.title) ? label(hit.title) : hit.title}, ${/^[A-Z_]+$/.test(detail) ? label(detail) : detail}`,
  };
}

export function SearchPalette({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="flex h-9 w-full max-w-md items-center gap-2 rounded-md border border-line-strong bg-ground px-2.5 text-left text-faint hover:text-muted">
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="grow truncate">Search records and pages</span>
        <kbd className="mono rounded-sm border px-1.5 text-xs max-sm:hidden">Ctrl K</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[12dvh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-md border border-line-strong bg-panel shadow-2xl"
        >
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Results role={role} close={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Results({ role, close }: { role: Role; close: () => void }) {
  const router = useRouter();
  const listId = useId();
  const [text, setText] = useState("");
  const [selected, setSelected] = useState(0);
  const query = useDebounced(text.trim(), 200);
  const hits = useQuery({
    queryKey: ["search", query],
    queryFn: ({ signal }) => api<SearchHit[]>("/search", { params: { q: query }, signal }),
    enabled: query.length >= 2,
    placeholderData: (previous) => previous,
  });

  const entries = useMemo<Entry[]>(() => {
    const words = text.trim().toLowerCase();
    const pages = navigationFor(role)
      .flatMap((group) => group.items)
      .filter((item) => item.name.toLowerCase().includes(words))
      .map((item) => ({ key: item.href, group: "Pages", href: item.href, title: item.name, detail: "" }));
    return [...pages, ...(query.length >= 2 && words ? (hits.data ?? []).map(entryOf) : [])];
  }, [text, query, hits.data, role]);
  const current = Math.min(selected, entries.length - 1);

  useEffect(() => {
    document.getElementById(`${listId}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current, listId]);

  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    close();
    router.push(entry.href);
  };

  return (
    <>
      <div className="flex items-center gap-2.5 border-b px-4">
        <Search className="size-4 text-faint" aria-hidden />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={entries.length ? `${listId}-${current}` : undefined}
          aria-label="Search records and pages"
          placeholder="Name, e-mail, or an ID such as C-00089"
          className="h-12 grow bg-transparent outline-none placeholder:text-faint"
          value={text}
          maxLength={100}
          onChange={(event) => {
            setText(event.target.value);
            setSelected(0);
          }}
          onKeyDown={(event) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (step && entries.length) {
              event.preventDefault();
              setSelected((current + step + entries.length) % entries.length);
            } else if (event.key === "Enter") go(entries[current]);
          }}
        />
      </div>
      <ul id={listId} role="listbox" aria-label="Results" className="max-h-[55dvh] overflow-y-auto py-2">
        {entries.map((entry, index) => (
          <li key={entry.key} role="presentation">
            {entry.group !== entries[index - 1]?.group && (
              <p role="presentation" className="label px-4 pt-2 pb-1">
                {entry.group}
              </p>
            )}
            <div
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === current}
              onMouseMove={() => setSelected(index)}
              onClick={() => go(entry)}
              className={cn("flex cursor-pointer items-center gap-3 px-4 py-1.5", index === current && "bg-accent-wash")}
            >
              <span className="truncate">{entry.title}</span>
              <span className="mono grow truncate text-right text-xs text-faint">{entry.detail}</span>
              {index === current && <CornerDownLeft className="size-3.5 shrink-0 text-faint" aria-hidden />}
            </div>
          </li>
        ))}
      </ul>
      <p role="status" className="border-t px-4 py-2 text-xs text-faint">
        {hits.error
          ? messageOf(hits.error)
          : query.length < 2
            ? "Type at least two characters to search records."
            : hits.isFetching
              ? "Searching…"
              : hits.data?.length
                ? "Up to five records of each kind."
                : `No record matches “${query}”.`}
      </p>
    </>
  );
}
