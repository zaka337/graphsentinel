import type { Role } from "@/lib/types";

export const NAVIGATION = [
  {
    group: "Monitor",
    items: [
      { href: "/", name: "Dashboard" },
      { href: "/alerts", name: "Alerts" },
      { href: "/cases", name: "Investigations" },
      { href: "/graph", name: "Graph explorer" },
    ],
  },
  {
    group: "Records",
    items: [
      { href: "/customers", name: "Customers" },
      { href: "/accounts", name: "Accounts" },
      { href: "/transactions", name: "Transactions" },
    ],
  },
  {
    group: "Control",
    items: [
      { href: "/lab", name: "Database Intelligence Lab" },
      { href: "/benchmarks", name: "Benchmarks" },
      { href: "/rules", name: "Risk rules" },
      { href: "/audit", name: "Audit log", roles: ["ADMINISTRATOR", "AUDITOR"] as Role[] },
      { href: "/users", name: "Users", roles: ["ADMINISTRATOR"] as Role[] },
    ],
  },
];

export function navigationFor(role: Role) {
  return NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter((item) => !("roles" in item) || item.roles?.includes(role)),
  }));
}

export const isCurrent = (href: string, path: string) =>
  href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
