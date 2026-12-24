"use client";

import { ExternalLink, EyeOff, LocateFixed, Maximize2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Facts, Panel } from "@/components/ui/layout";
import { RISK_FILL, RiskLevel, Status } from "@/components/ui/risk";
import { formatDate, formatDateTime, formatMoney, formatNumber, label, parameterLabel, plural } from "@/lib/format";
import type { Graph, GraphEdge, GraphNode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { KindIcon, KINDS, LineSample } from "./kinds";
import { isRisky, neighboursOf, relationName, statistics } from "./model";

function show(name: string, value: string | number | boolean, currency = "USD"): ReactNode {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (name === "confidence") return `${Math.round(Number(value) * 100)}%`;
  if (["amount", "currentBalance", "totalAmount"].includes(name)) return <span className="mono">{formatMoney(Number(value), currency)}</span>;
  if (typeof value === "number") return <span className="mono">{formatNumber(value)}</span>;
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return formatDateTime(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  return /^[A-Z][A-Z_]+$/.test(value) && value.length > 3 ? label(value) : value;
}

const factsOf = (properties: GraphNode["properties"]): [string, ReactNode][] =>
  Object.entries(properties)
    .filter(([name]) => name !== "description")
    .map(([name, value]) => [name === "isProxy" ? "Proxy" : name === "isp" ? "Provider" : parameterLabel(name), show(name, value, properties.currency as string)]);

export function NodeName({ node, onSelect }: { node: GraphNode; onSelect: (key: string) => void }) {
  return (
    <button type="button" onClick={() => onSelect(node.key)} className="link flex min-w-0 items-center gap-2 text-left">
      <KindIcon kind={node.kind} className="text-faint" />
      <span className="truncate">{node.label}</span>
      {isRisky(node) && <span className={cn("size-2 shrink-0", RISK_FILL[node.category!])} title={`${label(node.category!)} risk`} />}
    </button>
  );
}

export function NodeDetails({
  node,
  graph,
  busy,
  isAnchor,
  onSelect,
  onExpand,
  onHide,
  onStart,
}: {
  node: GraphNode;
  graph: Graph;
  busy: boolean;
  isAnchor: boolean;
  onSelect: (key: string) => void;
  onExpand: () => void;
  onHide: () => void;
  onStart: () => void;
}) {
  const kind = KINDS[node.kind];
  const nodes = new Map(graph.nodes.map((item) => [item.key, item]));
  const links = neighboursOf(graph, node.key);
  const hidden = node.degree - links.length;
  const subject = ["alert", "case"].includes(node.kind) ? (node.kind === "alert" ? "Severity" : "Priority") : "Risk";
  return (
    <Panel title={kind.one} action={node.status && <Status value={node.status} />}>
      <div className="border-b px-4 py-3">
        <p className="flex items-center gap-2 text-base font-semibold break-words">
          <KindIcon kind={node.kind} className="text-faint" />
          <span className="min-w-0">{node.label}</span>
        </p>
        {node.label !== node.id && <p className="mono mt-0.5 text-xs text-faint">{node.id}</p>}
        {node.properties.description && <p className="mt-2 text-muted">{String(node.properties.description)}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={onExpand} busy={busy} disabled={hidden <= 0}>
            {!busy && <Maximize2 />} {hidden > 0 ? "Expand" : "Fully expanded"}
          </Button>
          {kind.page && (
            <Button size="sm" asChild>
              <Link href={`/${kind.page}/${encodeURIComponent(node.id)}`}>
                <ExternalLink /> Open record
              </Link>
            </Button>
          )}
          {!isAnchor && (
            <>
              <Button size="sm" variant="ghost" onClick={onStart}>
                <LocateFixed /> Start here
              </Button>
              <Button size="sm" variant="ghost" onClick={onHide}>
                <EyeOff /> Hide
              </Button>
            </>
          )}
        </div>
      </div>
      <Facts items={[...(node.category ? ([[subject, <RiskLevel key="risk" level={node.category} score={node.riskScore} />]] as [string, ReactNode][]) : []), ...factsOf(node.properties)]} />
      <h3 className="label border-t px-4 pt-3 pb-1">
        {hidden > 0 ? `${links.length} of ${plural(node.degree, "relationship")} shown` : plural(node.degree, "relationship")}
      </h3>
      <ul className="max-h-64 overflow-y-auto pb-2">
        {links.map(({ edge, key }) => (
          <li key={edge.key} className="flex items-center gap-3 px-4 py-1">
            <button type="button" onClick={() => onSelect(edge.key)} className="flex w-32 shrink-0 items-center gap-2 text-left text-xs text-muted hover:text-ink">
              <LineSample type={edge.type} />
              {edge.source === node.key ? relationName(edge.type) : <span title="Points at this record">← {relationName(edge.type)}</span>}
            </button>
            <NodeName node={nodes.get(key)!} onSelect={onSelect} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function EdgeDetails({ edge, graph, onSelect }: { edge: GraphEdge; graph: Graph; onSelect: (key: string) => void }) {
  const end = (key: string) => <NodeName node={graph.nodes.find((node) => node.key === key)!} onSelect={onSelect} />;
  const facts = factsOf(edge.properties);
  return (
    <Panel title="Relationship" note={<span className="mono text-xs">{edge.type}</span>}>
      <div className="space-y-1.5 border-b px-4 py-3">
        {end(edge.source)}
        <p className="flex items-center gap-2 text-muted">
          <LineSample type={edge.type} /> {relationName(edge.type)}
        </p>
        {end(edge.target)}
      </div>
      {facts.length > 0 ? <Facts items={facts} /> : <p className="px-4 py-3 text-muted">No further details are stored for this relationship.</p>}
    </Panel>
  );
}

export function GraphStatistics({ graph, onSelect }: { graph: Graph; onSelect: (key: string) => void }) {
  const { relations, average, density, busiest, highRisk } = statistics(graph);
  return (
    <Panel title="Graph statistics">
      <Facts
        items={[
          ["Records", <span key="n" className="mono">{formatNumber(graph.nodes.length)}</span>],
          ["Relationships", <span key="e" className="mono">{formatNumber(graph.edges.length)}</span>],
          ["Relationships per record", <span key="a" className="mono">{average.toFixed(1)}</span>],
          ["Pairs directly connected", <span key="d" className="mono">{(density * 100).toFixed(1)}%</span>],
          ["Most connected", busiest ? <NodeName key="b" node={busiest.node} onSelect={onSelect} /> : "–"],
        ]}
      />
      {highRisk.length > 0 && (
        <>
          <h3 className="label border-t px-4 pt-3 pb-1">High or critical risk ({highRisk.length})</h3>
          <ul className="max-h-40 overflow-y-auto pb-2">
            {highRisk.map((node) => (
              <li key={node.key} className="flex items-center justify-between gap-3 px-4 py-1">
                <NodeName node={node} onSelect={onSelect} />
                <span className="mono text-xs text-muted">{node.riskScore}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="label border-t px-4 pt-3 pb-1">Lines</h3>
      <ul className="pb-3">
        {relations.map(([type, amount]) => (
          <li key={type} className="flex items-center gap-3 px-4 py-1">
            <LineSample type={type} />
            <span className="grow text-muted">{relationName(type)}</span>
            <span className="mono text-xs">{amount}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
