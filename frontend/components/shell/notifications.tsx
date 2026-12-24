"use client";

import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import Link from "next/link";
import { Popover } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RiskLevel } from "@/components/ui/risk";
import { Empty, Failed, Loading } from "@/components/ui/states";
import { api } from "@/lib/api";
import { alertName, formatDate, formatNumber } from "@/lib/format";
import type { AlertRow, Page } from "@/lib/types";

/** Alerts nobody has looked at yet, most severe first. Checked again every minute. */
export function Notifications() {
  const [open, setOpen] = useState(false);
  const alerts = useQuery({
    queryKey: ["alerts", "new"],
    queryFn: () => api<Page<AlertRow>>("/alerts", { params: { status: "NEW", sort: "severity", pageSize: 6 } }),
    refetchInterval: 60_000,
  });
  const total = alerts.data?.total ?? 0;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="ghost" className="px-2.5" aria-label={`New alerts: ${total}`}>
          <Bell />
          {total > 0 && <span className="mono text-xs text-ink">{formatNumber(total)}</span>}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          className="z-50 w-96 max-w-[calc(100vw-1rem)] rounded-md border border-line-strong bg-panel shadow-2xl"
        >
          <h2 className="border-b px-4 py-2.5 text-sm font-semibold">New alerts</h2>
          {alerts.error && !alerts.data ? (
            <Failed error={alerts.error} retry={alerts.refetch} />
          ) : !alerts.data ? (
            <Loading rows={3} />
          ) : total === 0 ? (
            <Empty>Every alert has been looked at.</Empty>
          ) : (
            <ul className="divide-y">
              {alerts.data.items.map((alert) => (
                <li key={alert.alertId}>
                  <Link
                    href={`/alerts/${alert.alertId}`}
                    onClick={() => setOpen(false)}
                    className="block px-4 py-2.5 -outline-offset-2 hover:bg-raised"
                  >
                    <span className="flex justify-between gap-3">
                      <span className="font-medium">{alertName(alert.alertType)}</span>
                      <RiskLevel level={alert.severity} />
                    </span>
                    <span className="mt-0.5 line-clamp-1 text-xs text-muted">{alert.description}</span>
                    <span className="text-xs text-faint">{formatDate(alert.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/alerts?status=NEW"
            onClick={() => setOpen(false)}
            className="link block border-t px-4 py-2.5 text-sm -outline-offset-2"
          >
            Show all new alerts
          </Link>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
