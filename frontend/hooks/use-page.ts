"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, type Params } from "@/lib/api";
import type { Page } from "@/lib/types";

/** One page of a list. The previous page stays visible until the next one has arrived. */
export function usePage<T>(path: string, params: Params = {}) {
  return useQuery({
    queryKey: [...path.split("/").filter(Boolean), "list", params],
    queryFn: ({ signal }) => api<Page<T>>(path, { params, signal }),
    placeholderData: keepPreviousData,
  });
}

export function useRecord<T>(collection: string, id: string) {
  return useQuery({
    queryKey: [collection, "record", id],
    queryFn: () => api<T>(`/${collection}/${encodeURIComponent(id)}`),
  });
}
