import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  meta,
  actions,
  level: Title = "h1",
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  /** "h2" when a record is shown inside another page. */
  level?: "h1" | "h2";
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <Title className="text-2xl leading-tight font-bold tracking-tight text-balance">{title}</Title>
        {meta && <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  note,
  action,
  children,
  className,
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("sheet min-w-0", className)} aria-label={title}>
      <div className="flex min-h-9 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line-strong px-4 pb-1.5">
        <h2 className="text-base font-bold">
          {title}
          {note && <span className="ml-2 font-normal text-faint">{note}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="divide-y">
      {items.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-4 px-4 py-1.5">
          <dt className="shrink-0 text-faint">{name}</dt>
          <dd className="min-w-0 text-right break-words">{value ?? "–"}</dd>
        </div>
      ))}
    </dl>
  );
}
