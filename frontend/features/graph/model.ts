import type { Graph, GraphEdge, GraphNode, NodeKind } from "@/lib/types";
import { KINDS, RELATIONS } from "./kinds";

/** One graph from several answers. Earlier parts win, so a node keeps its distance from the start. */
export function merge(...parts: Graph[]): Graph {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  for (const part of parts) {
    for (const node of part.nodes) if (!nodes.has(node.key)) nodes.set(node.key, node);
    for (const edge of part.edges) if (!edges.has(edge.key)) edges.set(edge.key, edge);
  }
  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()].filter((edge) => nodes.has(edge.source) && nodes.has(edge.target)),
  };
}

export function neighboursOf(graph: Graph, key: string): { edge: GraphEdge; key: string }[] {
  return graph.edges
    .filter((edge) => edge.source === key || edge.target === key)
    .map((edge) => ({ edge, key: edge.source === key ? edge.target : edge.source }));
}

/** Leaves out the given nodes and everything that is then no longer connected to a start. */
export function without(graph: Graph, leaveOut: (node: GraphNode) => boolean, starts: string[]): Graph {
  const allowed = new Set(graph.nodes.filter((node) => starts.includes(node.key) || !leaveOut(node)).map((node) => node.key));
  const links = new Map<string, string[]>();
  for (const { source, target } of graph.edges) {
    if (!allowed.has(source) || !allowed.has(target)) continue;
    links.set(source, [...(links.get(source) ?? []), target]);
    links.set(target, [...(links.get(target) ?? []), source]);
  }
  const reached = new Set(starts.filter((key) => allowed.has(key)));
  for (const key of reached) for (const next of links.get(key) ?? []) reached.add(next);
  return {
    nodes: graph.nodes.filter((node) => reached.has(node.key)),
    edges: graph.edges.filter((edge) => reached.has(edge.source) && reached.has(edge.target)),
  };
}

export interface Statistics {
  kinds: [NodeKind, number][];
  relations: [string, number][];
  average: number;
  /** Share of all possible pairs that are directly connected. */
  density: number;
  busiest: { node: GraphNode; links: number } | null;
  highRisk: GraphNode[];
}

export function statistics({ nodes, edges }: Graph): Statistics {
  const count = <K extends string>(values: K[]) => {
    const result = new Map<K, number>();
    for (const value of values) result.set(value, (result.get(value) ?? 0) + 1);
    return [...result].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const links = new Map(count(edges.flatMap((edge) => [edge.source, edge.target])));
  const pairs = new Set(edges.map((edge) => [edge.source, edge.target].sort().join(" "))).size;
  const possible = (nodes.length * (nodes.length - 1)) / 2;
  const busiest = nodes.reduce<GraphNode | null>(
    (best, node) => ((links.get(node.key) ?? 0) > (best ? (links.get(best.key) ?? 0) : 0) ? node : best),
    null,
  );
  return {
    kinds: count(nodes.map((node) => node.kind)),
    relations: count(edges.map((edge) => edge.type)),
    average: nodes.length ? (2 * edges.length) / nodes.length : 0,
    density: possible ? pairs / possible : 0,
    busiest: busiest && { node: busiest, links: links.get(busiest.key) ?? 0 },
    highRisk: nodes
      .filter((node) => isRisky(node))
      .sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0) || a.id.localeCompare(b.id)),
  };
}

/** Severity of an alert and priority of a case are not a risk score of their own. */
export const isRisky = (node: GraphNode) =>
  ["customer", "account", "transaction", "merchant"].includes(node.kind) && (node.category === "HIGH" || node.category === "CRITICAL");

export const nameOf = (node: GraphNode) => (node.label === node.id ? node.id : `${node.label} (${node.id})`);

const count = (amount: number, kind: NodeKind) => `${amount} ${(amount === 1 ? KINDS[kind].one : KINDS[kind].many).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`;

/** What the graph shows in words, as a first draft for evidence. */
export function summary(graph: Graph, intro: string): string {
  const { kinds, highRisk } = statistics(graph);
  const parts = kinds.map(([kind, amount]) => count(amount, kind)).join(", ");
  const risky = highRisk.slice(0, 8).map((node) => `${node.id}${node.riskScore == null ? "" : ` (score ${node.riskScore})`}`);
  const more = highRisk.length > 8 ? ` and ${highRisk.length - 8} more` : "";
  return `${intro}: ${parts}, ${graph.edges.length} relationships.${risky.length ? ` High risk: ${risky.join(", ")}${more}.` : ""}`;
}

/** A leading = + - or @ would make a spreadsheet run the cell as a formula. */
const cell = (value: unknown) => {
  const text = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export function toCsv(graph: Graph): string {
  const names = new Map(graph.nodes.map((node) => [node.key, node]));
  const header = ["relationship", "fromType", "fromId", "fromName", "toType", "toId", "toName", "count", "totalAmount"];
  const rows = graph.edges.map((edge) => {
    const [from, to] = [names.get(edge.source)!, names.get(edge.target)!];
    const { transferCount, paymentCount, totalAmount } = edge.properties;
    return [edge.type, from.kind, from.id, from.label, to.kind, to.id, to.label, transferCount ?? paymentCount, totalAmount];
  });
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
}

/** Record ids are internal to the database, so the export uses the business ids instead. */
export function toJson(graph: Graph): string {
  const name = new Map(graph.nodes.map((node) => [node.key, `${node.kind}:${node.id}`]));
  return JSON.stringify(
    {
      nodes: graph.nodes.map(({ key, depth: _, ...node }) => ({ key: name.get(key), ...node })),
      edges: graph.edges.map((edge) => ({ type: edge.type, source: name.get(edge.source), target: name.get(edge.target), properties: edge.properties })),
    },
    null,
    2,
  );
}

export const relationName = (type: string) => RELATIONS[type]?.name ?? type;
export const exploreLink = (kind: NodeKind, id: string) => `/graph?${new URLSearchParams({ kind, id })}`;
