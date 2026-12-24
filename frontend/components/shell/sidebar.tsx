"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { isCurrent, navigationFor } from "./navigation";

/** Words only: with twelve entries, names are found faster than small pictures. */
export function Sidebar({
  role,
  onNavigate,
  onHide,
  onKeep,
}: {
  role: Role;
  onNavigate?: () => void;
  onHide?: () => void;
  /** Offered in the drawer when the menu beside the page is hidden on a wide screen. */
  onKeep?: () => void;
}) {
  const path = usePathname();
  const change = onHide ?? onKeep;
  return (
    <div className="flex h-full flex-col text-rail-ink [&_:focus-visible]:outline-rail-ink">
      <Link href="/" onClick={onNavigate} className="flex h-16 items-center px-4 -outline-offset-2" aria-label="GraphSentinel, dashboard">
        <Logo />
      </Link>
      <nav aria-label="Main" className="grow overflow-y-auto pb-3">
        {navigationFor(role).map((group) => (
          <ul key={group.group} aria-label={group.group} className="mb-5">
            {group.items.map((item) => {
              const current = isCurrent(item.href, path);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "block px-4 py-1.5 -outline-offset-2 max-lg:py-2.5",
                      current ? "bg-panel font-semibold text-ink" : "text-rail-muted hover:bg-rail-raised hover:text-rail-ink",
                    )}
                  >
                    {item.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </nav>
      {change && (
        <button
          type="button"
          onClick={change}
          className={cn("px-4 py-3 text-left text-sm text-rail-muted -outline-offset-2 hover:text-rail-ink", onKeep && "max-lg:hidden")}
        >
          {onHide ? "Hide menu" : "Keep menu open"}
        </button>
      )}
    </div>
  );
}
