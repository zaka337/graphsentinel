import { cn } from "@/lib/utils";
import type { NodeKind } from "@/lib/types";

interface Kind {
  one: string;
  many: string;
  shape: "ellipse" | "round-rectangle" | "diamond" | "round-pentagon" | "round-hexagon" | "round-octagon" | "round-triangle" | "rectangle" | "round-tag";
  /** Lucide outlines (ISC licence), used both on the canvas and in the legend. */
  icon: string;
  page?: string;
}

/** Type is told by shape and icon. Color stays free for risk. */
export const KINDS: Record<NodeKind, Kind> = {
  customer: {
    one: "Customer",
    many: "Customers",
    shape: "ellipse",
    icon: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    page: "customers",
  },
  account: {
    one: "Account",
    many: "Accounts",
    shape: "round-rectangle",
    icon: '<path d="M10 18v-7"/><path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/>',
    page: "accounts",
  },
  transaction: {
    one: "Transaction",
    many: "Transactions",
    shape: "diamond",
    icon: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
    page: "transactions",
  },
  merchant: {
    one: "Merchant",
    many: "Merchants",
    shape: "round-pentagon",
    icon: '<path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5"/><path d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244"/><path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05"/>',
  },
  device: {
    one: "Device",
    many: "Devices",
    shape: "round-hexagon",
    icon: '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>',
  },
  address: {
    one: "IP address",
    many: "IP addresses",
    shape: "round-octagon",
    icon: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  },
  alert: {
    one: "Alert",
    many: "Alerts",
    shape: "round-triangle",
    icon: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
    page: "alerts",
  },
  case: {
    one: "Investigation",
    many: "Investigations",
    shape: "rectangle",
    icon: '<path d="M12 12h.01"/><path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M22 13a18.15 18.15 0 0 1-20 0"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    page: "cases",
  },
  evidence: {
    one: "Evidence",
    many: "Evidence",
    shape: "round-tag",
    icon: '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  },
  investigator: {
    one: "Investigator",
    many: "Investigators",
    shape: "ellipse",
    icon: '<path d="m16 11 2 2 4-4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
  },
};
export const ALL_KINDS = Object.keys(KINDS) as NodeKind[];
/** Transactions are left out at first: the edges between accounts already sum them up. */
export const DEFAULT_KINDS: NodeKind[] = ["customer", "account", "merchant", "device", "address", "alert", "case"];
export const isKind = (value: string | null | undefined): value is NodeKind => !!value && value in KINDS;

export type LineStyle = "solid" | "dashed" | "dotted";
interface Relation {
  name: string;
  line: LineStyle;
  width: number;
  dash?: [number, number];
  arrow: "triangle" | "vee" | "circle" | "diamond" | "none";
  faint?: boolean;
}

/** Money is solid, shared identity is broken, our own case work is faint. */
export const RELATIONS: Record<string, Relation> = {
  TRANSFERS_TO: { name: "transfers to", line: "solid", width: 2.5, arrow: "triangle" },
  PAYS: { name: "pays", line: "solid", width: 1.5, arrow: "triangle" },
  INITIATED: { name: "sent", line: "solid", width: 1.5, arrow: "vee" },
  RECEIVED_BY: { name: "received by", line: "solid", width: 1.5, arrow: "vee" },
  OWNS: { name: "owns", line: "solid", width: 1.5, arrow: "circle" },
  USES_DEVICE: { name: "uses device", line: "dashed", width: 1.5, dash: [7, 4], arrow: "none" },
  ACCESSED_FROM: { name: "signed in from", line: "dotted", width: 1.5, arrow: "none" },
  LOCATED_AT: { name: "seen at", line: "dotted", width: 1, arrow: "none" },
  ASSOCIATED_WITH: { name: "associated with", line: "dashed", width: 2.5, dash: [12, 4], arrow: "none" },
  GENERATED_ALERT: { name: "raised", line: "solid", width: 1, arrow: "vee", faint: true },
  INVESTIGATED_IN: { name: "investigated in", line: "solid", width: 1, arrow: "diamond", faint: true },
  ASSIGNED_TO: { name: "assigned to", line: "dashed", width: 1, dash: [4, 4], arrow: "none", faint: true },
  CONTAINS_EVIDENCE: { name: "contains", line: "dashed", width: 1, dash: [4, 4], arrow: "diamond", faint: true },
};

export function KindIcon({ kind, className }: { kind: NodeKind; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
      // Constant markup from the table above, never data.
      dangerouslySetInnerHTML={{ __html: KINDS[kind].icon }}
    />
  );
}

export function LineSample({ type }: { type: string }) {
  const relation = RELATIONS[type];
  return (
    <svg viewBox="0 0 34 10" className={cn("h-2.5 w-[34px] shrink-0", relation.faint ? "text-faint" : "text-muted")} aria-hidden>
      <line
        x1={0}
        y1={5}
        x2={relation.arrow === "none" ? 34 : 27}
        y2={5}
        stroke="currentColor"
        strokeWidth={relation.width}
        strokeDasharray={relation.dash?.join(" ") ?? (relation.line === "dotted" ? "1.5 3" : undefined)}
      />
      {relation.arrow === "triangle" && <path d="M26 1l8 4-8 4z" fill="currentColor" />}
      {relation.arrow === "vee" && <path d="M26 1l7 4-7 4" fill="none" stroke="currentColor" strokeWidth={1.5} />}
      {relation.arrow === "circle" && <circle cx={30} cy={5} r={3} fill="currentColor" />}
      {relation.arrow === "diamond" && <path d="M26 5l4-3.5L34 5l-4 3.5z" fill="currentColor" />}
    </svg>
  );
}
