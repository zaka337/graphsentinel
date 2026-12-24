"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAVIGATION } from "./navigation";

const NAMES: Record<string, string> = {
  ...Object.fromEntries(NAVIGATION.flatMap((group) => group.items).map((item) => [item.href.slice(1), item.name])),
  profile: "Your profile",
};

export function Breadcrumbs() {
  const parts = usePathname().split("/").filter(Boolean);
  if (parts.length < 2) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1 text-xs text-faint">
      <Link href={`/${parts[0]}`} className="hover:text-ink hover:underline">
        {NAMES[parts[0]] ?? parts[0]}
      </Link>
      <ChevronRight className="size-3" aria-hidden />
      <span aria-current="page" className="mono text-muted">
        {decodeURIComponent(parts[1])}
      </span>
    </nav>
  );
}
