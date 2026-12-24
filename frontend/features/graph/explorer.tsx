"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, Download, FilePlus2, List, Maximize, Minus, Network, Orbit, Plus, RotateCw, Tag } from "lucide-react";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectFilter } from "@/components/ui/filters";
import { PageHeader, Panel } from "@/components/ui/layout";
import { Menu, MenuItem } from "@/components/ui/menu";
import { RecordText } from "@/components/ui/record-text";
import { RiskLevel } from "@/components/ui/risk";
import { Failed, Loading } from "@/components/ui/states";
import { type Column, DataTable } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { useFilters } from "@/hooks/use-filters";
import { usePage } from "@/hooks/use-page";
import { useRole } from "@/hooks/use-session";
import { api, messageOf } from "@/lib/api";
import { alertName, formatNumber, label, plural } from "@/lib/format";
import type { AlertRow, Graph, GraphHit, GraphNode, GraphPath, GraphTotals, Neighbourhood, NodeKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { type Arrangement, type CanvasHandle, GraphCanvas } from "./canvas";
import { EdgeDetails, GraphStatistics, NodeDetails } from "./details";
import { ALL_KINDS, DEFAULT_KINDS, isKind, KindIcon, KINDS } from "./kinds";
import { merge, nameOf, statistics, summary, toCsv, toJson, without } from "./model";
import { NodeSearch } from "./node-search";
import { SaveEvidence } from "./save-evidence";

const LIMIT = 150;
/** Beyond this the picture cannot be read and the browser slows down. */
const MOST = 600;
const ROUTES: [string, string][] = [
  ["any", "Any relationship"],
  ["money", "Money and ownership"],
  ["identity", "Devices, addresses, associates"],
];
const EMPTY: Graph = { nodes: [], edges: [] };

type Place = Pick<GraphNode, "kind" | "id">;
const place = (value: string): Place | null => {
  const at = value.indexOf(":");
  const [kind, id] = [value.slice(0, at), value.slice(at + 1)];
  return isKind(kind) && id ? { kind, id } : null;
};
const code = ({ kind, id }: Place) => `${kind}:${id}`;

/** The address holds what was asked for, so a view can be shared and reopened. */
function useQuestion() {
  const { get, set } = useFilters();
  const [kind, id, depth, chosen] = [get("kind"), get("id"), Number(get("depth")), get("show")];
  const [from, to, route] = [get("from"), get("to"), get("route")];
  return useMemo(() => {
    const kinds = chosen ? chosen.split(",").filter(isKind) : DEFAULT_KINDS;
    return {
      set,
      path: !!(from || to),
      start: isKind(kind) && id ? { kind, id } : null,
      depth: [1, 2, 3, 4].includes(depth) ? depth : kind === "merchant" ? 1 : 2,
      kinds: kinds.length ? kinds : DEFAULT_KINDS,
      from: place(from),
      to: place(to),
      route: ROUTES.some(([name]) => name === route) ? route : "any",
    };
  }, [kind, id, depth, chosen, from, to, route, set]);
}

export function GraphExplorer() {
  const question = useQuestion();
  const { set, start, depth, kinds, from, to, route } = question;
  const [asPath, setAsPath] = useState(question.path);
  const pathMode = asPath || question.path;

  const around = useQuery({
    queryKey: ["graph", "around", start, depth, kinds],
    queryFn: ({ signal }) => api<Neighbourhood>("/graph/neighbourhood", { method: "POST", body: { ...start, depth, kinds, limit: LIMIT }, signal }),
    enabled: !pathMode && !!start,
    staleTime: Infinity,
    // Another depth or filter for the same start keeps the picture until the answer is there.
    placeholderData: (previous, query) => (query && code(query.queryKey[2] as Place) === (start && code(start)) ? previous : undefined),
  });
  const between = useQuery({
    queryKey: ["graph", "path", from, to, route],
    queryFn: ({ signal }) =>
      api<GraphPath>("/graph/path", { params: { fromKind: from!.kind, fromId: from!.id, toKind: to!.kind, toId: to!.id, route }, signal }),
    enabled: pathMode && !!from && !!to,
    staleTime: Infinity,
  });
  const answer = pathMode ? between : around;
  const subject = pathMode ? (from && to ? `${code(from)} ${code(to)} ${route}` : "") : start ? code(start) : "";

  return (
    <>
      <Question
        question={question}
        pathMode={pathMode}
        onMode={(next) => {
          setAsPath(next);
          if (next) set({ kind: null, id: null, depth: null, from: start ? code(start) : null });
          else set({ from: null, to: null, route: null, kind: from?.kind ?? null, id: from?.id ?? null });
        }}
      />
      {!subject ? (
        <Beginning pathMode={pathMode} onStart={(hit) => (pathMode ? set({ from: code(hit) }) : set({ kind: hit.kind, id: hit.id }))} />
      ) : answer.error && !answer.data ? (
        <div className="panel">
          <Failed error={answer.error} retry={answer.refetch} />
        </div>
      ) : !answer.data ? (
        <div className="panel h-[60dvh]">
          <Loading />
        </div>
      ) : (
        <Workspace
          // Another subject begins without the expansions of the last one.
          key={subject}
          base={answer.data}
          stale={answer.isPlaceholderData}
          path={pathMode ? between.data : undefined}
          kinds={kinds}
          depth={depth}
          onKinds={(next) => set({ show: next.join() === DEFAULT_KINDS.join() ? null : next.join() })}
          onStart={(node) => {
            setAsPath(false);
            set({ from: null, to: null, route: null, kind: node.kind, id: node.id });
          }}
        />
      )}
    </>
  );
}

function Question({ question, pathMode, onMode }: { question: ReturnType<typeof useQuestion>; pathMode: boolean; onMode: (path: boolean) => void }) {
  const { set, start, depth, from, to, route } = question;
  const mode = (path: boolean, text: string) => (
    <button
      type="button"
      aria-pressed={pathMode === path}
      onClick={() => pathMode !== path && onMode(path)}
      className={cn("h-9 px-3 text-sm first:rounded-l-md last:rounded-r-md", pathMode === path ? "bg-accent-wash font-medium text-ink" : "text-muted hover:bg-raised")}
    >
      {text}
    </button>
  );
  return (
    <>
      <PageHeader title="Graph explorer" meta="Follow how customers, accounts, devices and cases are connected in OrientDB" />
      <div className="panel mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
        <div role="group" aria-label="Question" className="flex divide-x rounded-md border border-line-strong">
          {mode(false, "Surroundings")}
          {mode(true, "Path between two")}
        </div>
        {pathMode ? (
          <>
            <div className="w-full sm:w-56">
              <NodeSearch label="From" value={from?.id} onChoose={(hit) => set({ from: code(hit) })} />
            </div>
            <div className="w-full sm:w-56">
              <NodeSearch label="To" value={to?.id} onChoose={(hit) => set({ to: code(hit) })} />
            </div>
            <SelectFilter name="Connected by" value={route} all={null} options={ROUTES} onChange={(value) => set({ route: value === "any" ? null : value })} />
          </>
        ) : (
          <>
            <div className="w-full sm:w-72">
              <NodeSearch label="Start from" value={start?.id} onChoose={(hit) => set({ kind: hit.kind, id: hit.id, depth: null })} />
            </div>
            <SelectFilter
              name="Depth"
              value={String(depth)}
              all={null}
              options={[
                ["1", "1 step"],
                ["2", "2 steps"],
                ["3", "3 steps"],
                ["4", "4 steps"],
              ]}
              onChange={(value) => set({ depth: value })}
            />
          </>
        )}
      </div>
    </>
  );
}

/** Before anything is chosen: real starting points instead of an empty canvas. */
function Beginning({ pathMode, onStart }: { pathMode: boolean; onStart: (hit: GraphHit) => void }) {
  const alerts = usePage<AlertRow>("/alerts", { sort: "severity", pageSize: 8 });
  const totals = useQuery({ queryKey: ["graph", "totals"], queryFn: () => api<GraphTotals>("/graph/totals") });
  if (pathMode) {
    return (
      <p className="panel px-4 py-6 text-muted">
        Choose two records above. The shortest connection between them is searched in the database, at most 12 steps long.
      </p>
    );
  }
  return (
    <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[1fr_20rem]">
      <Panel title="Start with an alert" note="most severe first">
        {alerts.error && !alerts.data ? (
          <Failed error={alerts.error} retry={alerts.refetch} />
        ) : !alerts.data ? (
          <Loading />
        ) : (
          <ul className="divide-y">
            {alerts.data.items.map((alert) => (
              <li key={alert.alertId} className="flex items-start gap-4 px-4 py-2.5">
                <div className="min-w-0 grow">
                  <p className="flex flex-wrap items-center gap-x-3 font-medium">
                    {alertName(alert.alertType)} <RiskLevel level={alert.severity} />
                  </p>
                  <p className="line-clamp-2 text-muted">
                    <RecordText links={false}>{alert.description}</RecordText>
                  </p>
                </div>
                <Button size="sm" onClick={() => onStart({ kind: "alert", id: alert.alertId, label: alertName(alert.alertType) })}>
                  Explore <span className="sr-only">{alertName(alert.alertType)}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="In the database">
        {totals.error && !totals.data ? (
          <Failed error={totals.error} retry={totals.refetch} />
        ) : !totals.data ? (
          <Loading />
        ) : (
          <ul className="py-2">
            {ALL_KINDS.map((kind) => (
              <li key={kind} className="flex items-center gap-3 px-4 py-1">
                <KindIcon kind={kind} className="text-faint" />
                <span className="grow">{KINDS[kind].many}</span>
                <span className="mono">{formatNumber(totals.data.nodes[kind] ?? 0)}</span>
              </li>
            ))}
            <li className="mt-2 flex justify-between border-t px-4 pt-2.5 pb-1">
              Relationships
              <span className="mono">{formatNumber(Object.values(totals.data.edges).reduce((sum, amount) => sum + amount, 0))}</span>
            </li>
          </ul>
        )}
      </Panel>
    </div>
  );
}

interface WorkspaceProps {
  base: Neighbourhood | GraphPath;
  stale: boolean;
  path?: GraphPath;
  kinds: NodeKind[];
  depth: number;
  onKinds: (kinds: NodeKind[]) => void;
  onStart: (node: GraphNode) => void;
}

function Workspace({ base, stale, path, kinds, depth, onKinds, onStart }: WorkspaceProps) {
  const toast = useToast();
  const { canInvestigate } = useRole();
  const canvas = useRef<CanvasHandle>(null);
  const [extra, setExtra] = useState<Graph>(EMPTY);
  const [hidden, setHidden] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [rings, setRings] = useState(false);
  const [names, setNames] = useState(false);
  const [asList, setAsList] = useState(false);
  const [saving, setSaving] = useState(false);

  const root = "root" in base ? base.root : null;
  const anchors = useMemo(() => (root ? [root] : path?.found ? [path.steps[0], path.steps.at(-1)!] : base.nodes.map((node) => node.key)), [root, path, base]);
  const graph = useMemo(() => {
    const all = merge(base, extra);
    const fixed = path?.steps ?? [];
    return without(all, (node) => hidden.includes(node.key) || (!kinds.includes(node.kind) && !fixed.includes(node.key)), anchors);
  }, [base, extra, hidden, kinds, path, anchors]);
  const figures = useMemo(() => statistics(graph), [graph]);
  const node = graph.nodes.find((item) => item.key === selected);
  const edge = graph.edges.find((item) => item.key === selected);

  const expand = useMutation({
    mutationFn: (target: GraphNode) =>
      api<Neighbourhood>("/graph/neighbourhood", {
        method: "POST",
        body: { kind: target.kind, id: target.id, depth: 1, kinds, limit: LIMIT, known: graph.nodes.map((item) => item.key) },
      }),
    onSuccess: (more, target) => {
      setHidden((keys) => keys.filter((key) => !more.nodes.some((item) => item.key === key)));
      // Not merged here: most new edges end at records of 'base', which merge() would find missing.
      setExtra((current) => ({ nodes: [...current.nodes, ...more.nodes], edges: [...current.edges, ...more.edges] }));
      setSelected(target.key);
      const visible = more.nodes.length;
      if (!visible) toast.success(`Nothing new around ${target.id}. Its other relationships lead to record types that are switched off.`);
      else toast.success(`${plural(visible, "record")} added around ${target.id}${more.truncated ? `. Only the first ${LIMIT} are shown.` : ""}`);
    },
    onError: (error) => toast.failure(messageOf(error)),
  });
  const expandKey = (key: string) => {
    const target = graph.nodes.find((item) => item.key === key);
    if (!target || expand.isPending) return;
    if (graph.nodes.length >= MOST) toast.failure(`The view already holds ${MOST} records. Hide some or start from a new record.`);
    else expand.mutate(target);
  };
  const select = useCallback((key: string | null) => setSelected(key), []);
  const toggle = (kind: NodeKind) => {
    const next = ALL_KINDS.filter((item) => (item === kind ? !kinds.includes(kind) : kinds.includes(item)));
    if (!next.length) return toast.failure("At least one record type has to stay visible.");
    // Added records would lack their edges to earlier expansions, so those start over.
    if (!kinds.includes(kind)) setExtra(EMPTY);
    onKinds(next);
  };

  const save = (content: string, name: string) => {
    const link = document.createElement("a");
    link.href = content;
    link.download = name;
    link.click();
  };
  const saveText = (text: string, type: string, name: string) => {
    const address = URL.createObjectURL(new Blob([text], { type }));
    save(address, name);
    setTimeout(() => URL.revokeObjectURL(address), 1000);
  };
  const file = `graph-${(graph.nodes.find((item) => item.key === anchors[0])?.id ?? "view").replace(/[^\w-]/g, "")}`;
  const arrangement: Arrangement = path?.found ? "path" : rings ? "rings" : "network";
  const ends = anchors.map((key) => graph.nodes.find((item) => item.key === key)).filter((item) => !!item);
  const intro = path
    ? path.found
      ? `Shortest connection between ${ends.map(nameOf).join(" and ")}, ${plural(path.steps.length - 1, "step")}`
      : `No connection found between ${ends.map(nameOf).join(" and ")}`
    : `Surroundings of ${ends.map(nameOf).join("")} up to ${plural(depth, "step")}`;

  return (
    <div className="grid items-start gap-x-12 gap-y-8 xl:grid-cols-[1fr_20rem]">
      <section aria-label="Graph" className="panel min-w-0">
        <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
          <p role="status" className="mr-auto px-1 text-sm">
            <span className="font-semibold">{plural(graph.nodes.length, "record")}</span>
            <span className="text-faint">, {plural(graph.edges.length, "relationship")}</span>
            {path && <span className="text-faint">{path.found ? `, path of ${plural(path.steps.length - 1, "step")}` : ""}</span>}
          </p>
          {!path && (
            <Button size="sm" variant="ghost" aria-pressed={rings} disabled={asList} onClick={() => setRings(!rings)} className={cn(rings && "bg-accent-wash text-ink")}>
              <Orbit /> Rings
            </Button>
          )}
          <Button size="sm" variant="ghost" aria-pressed={names} disabled={asList} onClick={() => setNames(!names)} className={cn(names && "bg-accent-wash text-ink")}>
            <Tag /> Name lines
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsList(!asList)}>
            {asList ? <Network /> : <List />} {asList ? "Graph view" : "List view"}
          </Button>
          <Menu
            trigger={
              <Button size="sm">
                <Download /> Export <ChevronDown />
              </Button>
            }
          >
            <MenuItem
              disabled={asList}
              className="data-disabled:opacity-50"
              onSelect={() => {
                const image = canvas.current?.png();
                if (image) save(image, `${file}.png`);
              }}
            >
              Image (PNG){asList && ", from the graph view"}
            </MenuItem>
            <MenuItem onSelect={() => saveText(toCsv(graph), "text/csv;charset=utf-8", `${file}.csv`)}>Relationships (CSV)</MenuItem>
            <MenuItem onSelect={() => saveText(toJson(graph), "application/json", `${file}.json`)}>Records and relationships (JSON)</MenuItem>
          </Menu>
          {canInvestigate && (
            <Button size="sm" onClick={() => setSaving(true)}>
              <FilePlus2 /> Add to a case
            </Button>
          )}
        </div>
        {path && !path.found && (
          <p role="alert" className="border-b px-4 py-3">
            These two records are not connected within 12 steps by the chosen relationships. Try another choice under “Connected by”, or expand one of them.
          </p>
        )}
        {"truncated" in base && base.truncated && (
          <p className="border-b px-4 py-2 text-sm text-muted">
            Only the {LIMIT} nearest records are shown. Reduce the depth or the record types to see a complete picture.
          </p>
        )}
        {asList ? (
          <NodeTable graph={graph} selected={selected} onSelect={select} onExpand={expandKey} />
        ) : (
          <div className={cn("relative h-[calc(100dvh-26rem)] min-h-[26rem] overflow-hidden bg-ground transition-opacity", stale && "opacity-50")}>
            <GraphCanvas
              graph={graph}
              anchors={anchors}
              arrangement={arrangement}
              steps={path?.steps}
              selected={selected}
              onSelect={select}
              onExpand={expandKey}
              names={names}
              handle={canvas}
            />
            <div className="absolute right-3 bottom-3 flex flex-col divide-y rounded-md border border-line-strong bg-panel" role="group" aria-label="View">
              <Control text="Zoom in" onClick={() => canvas.current?.zoom(1.3)} icon={<Plus />} />
              <Control text="Zoom out" onClick={() => canvas.current?.zoom(1 / 1.3)} icon={<Minus />} />
              <Control text="Fit to view" onClick={() => canvas.current?.fit()} icon={<Maximize />} />
              <Control text="Arrange again" onClick={() => canvas.current?.arrange()} icon={<RotateCw />} />
            </div>
            <p className="pointer-events-none absolute bottom-3 left-3 text-xs text-faint max-sm:hidden">
              Click for details, double-click to expand, drag to move, scroll to zoom
            </p>
          </div>
        )}
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 border-t px-4 py-3">
          <legend className="sr-only">Record types shown</legend>
          {ALL_KINDS.map((kind) => (
            <label key={kind} className={cn("flex cursor-pointer items-center gap-1.5 text-sm", !kinds.includes(kind) && "text-faint")}>
              <input type="checkbox" className="accent-[var(--accent-fill)]" checked={kinds.includes(kind)} onChange={() => toggle(kind)} />
              <KindIcon kind={kind} />
              {KINDS[kind].many}
              <span className="mono text-xs text-faint" aria-hidden>
                {figures.kinds.find(([name]) => name === kind)?.[1] ?? ""}
              </span>
            </label>
          ))}
        </fieldset>
      </section>
      <div className="grid min-w-0 gap-8 md:max-xl:grid-cols-2 md:max-xl:items-start">
        {node ? (
          <NodeDetails
            node={node}
            graph={graph}
            busy={expand.isPending}
            isAnchor={anchors.includes(node.key)}
            onSelect={select}
            onExpand={() => expandKey(node.key)}
            onHide={() => {
              setHidden([...hidden, node.key]);
              setSelected(null);
            }}
            onStart={() => onStart(node)}
          />
        ) : edge ? (
          <EdgeDetails edge={edge} graph={graph} onSelect={select} />
        ) : path?.found ? (
          <Stations path={path} onSelect={select} />
        ) : null}
        {hidden.length > 0 && (
          <Button size="sm" className="justify-self-start" onClick={() => setHidden([])}>
            Show {plural(hidden.length, "hidden record")} again
          </Button>
        )}
        <GraphStatistics graph={graph} onSelect={select} />
      </div>
      {saving && (
        <SaveEvidence draft={summary(graph, intro)} source={(window.location.pathname + window.location.search).slice(0, 200)} onClose={() => setSaving(false)} />
      )}
    </div>
  );
}

const Control = ({ text, icon, onClick }: { text: string; icon: ReactNode; onClick: () => void }) => (
  <Tooltip text={text}>
    <Button variant="ghost" size="icon" className="rounded-none first:rounded-t-md last:rounded-b-md" aria-label={text} onClick={onClick}>
      {icon}
    </Button>
  </Tooltip>
);

function Stations({ path, onSelect }: { path: GraphPath; onSelect: (key: string) => void }) {
  const nodes = new Map(path.nodes.map((node) => [node.key, node]));
  return (
    <Panel title="Path" note={plural(path.steps.length - 1, "step")}>
      <ol className="py-2">
        {path.steps.map((key) => (
          <li key={key} className="flex items-center gap-2 px-4 py-1">
            <KindIcon kind={nodes.get(key)!.kind} className="text-faint" />
            <button type="button" className="link min-w-0 grow truncate text-left" onClick={() => onSelect(key)}>
              {nodes.get(key)!.label}
            </button>
            <span className="text-xs text-faint">{KINDS[nodes.get(key)!.kind].one}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** The same graph for the keyboard and for screen readers. */
function NodeTable({ graph, selected, onSelect, onExpand }: { graph: Graph; selected: string | null; onSelect: (key: string) => void; onExpand: (key: string) => void }) {
  const links = useMemo(() => {
    const result = new Map<string, number>();
    for (const edge of graph.edges) for (const key of [edge.source, edge.target]) result.set(key, (result.get(key) ?? 0) + 1);
    return result;
  }, [graph]);
  const rows = useMemo(() => [...graph.nodes].sort((a, b) => (a.depth ?? 9) - (b.depth ?? 9) || (b.riskScore ?? 0) - (a.riskScore ?? 0)), [graph]);
  const columns: Column<GraphNode>[] = [
    {
      header: "Record",
      cell: (row) => (
        <button type="button" className="link flex items-center gap-2 text-left" aria-pressed={row.key === selected} onClick={() => onSelect(row.key)}>
          <KindIcon kind={row.kind} className="text-faint" />
          {row.label}
          {row.key === selected && <ArrowRight className="size-3.5" aria-hidden />}
        </button>
      ),
    },
    { header: "Type", cell: (row) => KINDS[row.kind].one },
    { header: "Steps", cell: (row) => <span className="mono">{row.depth ?? "–"}</span>, right: true },
    { header: "Risk", cell: (row) => (row.category ? <RiskLevel level={row.category} score={row.riskScore} /> : "–"), extra: true },
    { header: "Status", cell: (row) => (row.status ? label(row.status) : "–"), extra: true },
    {
      header: "Relationships shown",
      cell: (row) => (
        <span className="mono whitespace-nowrap">
          {links.get(row.key) ?? 0} of {row.degree}
        </span>
      ),
      right: true,
    },
    {
      header: "Action",
      cell: (row) =>
        (links.get(row.key) ?? 0) < row.degree && (
          <Button size="sm" onClick={() => onExpand(row.key)}>
            Expand <span className="sr-only">{row.label}</span>
          </Button>
        ),
    },
  ];
  return (
    <div className="max-h-[calc(100dvh-26rem)] min-h-[26rem] overflow-y-auto">
      <DataTable caption="Records in the graph" columns={columns} rows={rows} rowKey={(row) => row.key} empty="Nothing to show." />
    </div>
  );
}
