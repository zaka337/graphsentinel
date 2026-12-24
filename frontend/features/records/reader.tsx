"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const WIDE = "(min-width: 1280px)";

/** Whether a record fits beside a list. */
export const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );

/** The open record of a list, with "previous" and "next", also as the keys K and J. */
export function Reader({
  name,
  open,
  keys,
  href,
  onOpen,
  children,
}: {
  name: string;
  open: string;
  keys: string[];
  href: (key: string) => string;
  onOpen: (key: string) => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const place = keys.indexOf(open);
  // A record that has left the list keeps its former place, so that "next" goes on from there.
  const known = useRef(0);
  useEffect(() => {
    if (place >= 0) known.current = place;
  }, [place]);
  useEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [open]);

  const go = (step: 1 | -1) => {
    const next = place >= 0 ? place + step : step > 0 ? known.current : known.current - 1;
    if (keys[next]) onOpen(keys[next]);
  };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || target.closest("input, select, textarea, [role=dialog], [role=menu]")) return;
      if (event.key === "j") go(1);
      if (event.key === "k") go(-1);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });

  return (
    <section
      ref={box}
      aria-label={name}
      tabIndex={0}
      className="sticky top-12 -my-6 -mr-8 h-[calc(100dvh-3rem)] min-w-0 overflow-y-auto border-l px-8 pb-10 -outline-offset-2"
    >
      <div className="sticky top-0 z-10 -mx-4 mb-4 flex items-center gap-1 border-b bg-panel px-4 py-2 text-sm text-muted">
        <span className="mr-auto tabular-nums">
          {place >= 0 ? `${place + 1} of ${keys.length} on this page` : keys.length > 0 && open && "No longer in this list"}
        </span>
        <Button size="sm" variant="ghost" disabled={place === 0 || !keys.length} onClick={() => go(-1)}>
          Previous <Key>K</Key>
        </Button>
        <Button size="sm" variant="ghost" disabled={place === keys.length - 1} onClick={() => go(1)}>
          Next <Key>J</Key>
        </Button>
        {open && (
          <Link href={href(open)} className="link ml-2">
            Full page
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const Key = ({ children }: { children: string }) => (
  <kbd className="mono rounded-sm border border-line-strong px-1 text-xs" aria-hidden>
    {children}
  </kbd>
);
