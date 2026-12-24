"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Filters live in the address, so a filtered list can be bookmarked, shared and reached with "back". */
export function useFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const set = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params);
      // Another filter starts at the first page; opening a record beside the list changes neither.
      if (!("page" in changes) && !("open" in changes)) next.delete("page");
      if (!("open" in changes)) next.delete("open");
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );
  const get = useCallback((name: string) => params.get(name) ?? "", [params]);
  return { get, set, clear: () => router.replace(pathname, { scroll: false }), active: [...params.keys()].some((name) => name !== "page" && name !== "open") };
}
