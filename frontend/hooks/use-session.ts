"use client";

import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";

/** The signed-in user, or null. The server checks every request itself; this only shapes the page. */
export function useSession() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api<User>("/auth/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

export function useRole() {
  const role = useSession().data?.role;
  return {
    role,
    isAdmin: role === "ADMINISTRATOR",
    canInvestigate: role === "ADMINISTRATOR" || role === "INVESTIGATOR",
    canAudit: role === "ADMINISTRATOR" || role === "AUDITOR",
  };
}
