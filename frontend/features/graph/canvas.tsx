"use client";

import type { Core, ElementDefinition, StylesheetJson } from "cytoscape";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Failed } from "@/components/ui/states";
import type { Graph, NodeKind } from "@/lib/types";
import { ALL_KINDS, KINDS, RELATIONS } from "./kinds";
import { isRisky } from "./model";

export type Arrangement = "network" | "rings" | "path";

export interface CanvasHandle {
  fit: () => void;
  zoom: (factor: number) => void;
  show: (key: string) => void;
  png: () => string | undefined;
  arrange: () => void;
}

interface Props {
  graph: Graph;
  /** Drawn filled: the start, or both ends of a path. */
  anchors: string[];
  arrangement: Arrangement;
  /** The stations of a path in order. */
  steps?: string[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  onExpand: (key: string) => void;
  names: boolean;
  handle: Ref<CanvasHandle>;
}

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
const picture = (kind: NodeKind, color: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${KINDS[kind].icon}</svg>`,
  )}`;

function buildStyle(): StylesheetJson {
  const [ink, muted, faint, ground, raised, strong, accent] = ["ink", "muted", "faint", "ground", "raised", "line-strong", "accent"].map(token);
  return [
    {
      selector: "node",
      style: {
        width: 34,
        height: 34,
        "background-color": raised,
        "border-width": 1.5,
        "border-color": strong,
        "background-width": "52%",
        "background-height": "52%",
        label: "data(short)",
        color: ink,
        "font-family": "Atkinson Hyperlegible Next Variable, system-ui, sans-serif",
        "font-size": 10,
        "text-valign": "bottom",
        "text-margin-y": 4,
        "text-background-color": ground,
        "text-background-opacity": 0.85,
        "text-background-padding": "2px",
        "min-zoomed-font-size": 7,
      },
    },
    ...ALL_KINDS.map((kind) => ({
      selector: `node[kind = "${kind}"]`,
      style: { shape: KINDS[kind].shape, "background-image": picture(kind, ink) },
    })),
    { selector: 'node[risk = "HIGH"]', style: { "border-color": token("high"), "border-width": 3.5 } },
    { selector: 'node[risk = "CRITICAL"]', style: { "border-color": token("critical"), "border-width": 3.5 } },
    { selector: "node.anchor", style: { width: 46, height: 46, "background-color": ink, "font-size": 12, "z-index": 5 } },
    ...ALL_KINDS.map((kind) => ({
      selector: `node.anchor[kind = "${kind}"]`,
      style: { "background-image": picture(kind, ground) },
    })),
    {
      selector: "edge",
      style: {
        "curve-style": "bezier",
        "line-color": muted,
        "target-arrow-color": muted,
        "arrow-scale": 0.8,
        opacity: 0.75,
        color: ink,
        "font-family": "Atkinson Hyperlegible Next Variable, system-ui, sans-serif",
        "font-size": 9,
        "text-background-color": ground,
        "text-background-opacity": 0.9,
        "text-background-padding": "2px",
        "min-zoomed-font-size": 7,
      },
    },
    ...Object.entries(RELATIONS).map(([type, relation]) => ({
      selector: `edge[type = "${type}"]`,
      style: {
        width: relation.width,
        "line-style": relation.line,
        ...(relation.dash && { "line-dash-pattern": relation.dash }),
        "target-arrow-shape": relation.arrow,
        ...(relation.faint && { "line-color": faint, "target-arrow-color": faint }),
      },
    })),
    { selector: "edge.named", style: { label: "data(name)" } },
    { selector: ".away", style: { opacity: 0.14 } },
    { selector: "node.hover", style: { label: "data(full)", "z-index": 20 } },
    { selector: "edge.near", style: { opacity: 1, label: "data(name)", "z-index": 10 } },
    { selector: "node.chosen", style: { "outline-color": accent, "outline-width": 3, "outline-offset": 2, "z-index": 15 } },
    { selector: "edge.chosen", style: { "line-color": accent, "target-arrow-color": accent, opacity: 1, label: "data(name)" } },
  ] as StylesheetJson;
}

const shorten = (text: string) => (text.length > 20 ? `${text.slice(0, 19)}…` : text);

function elementsOf(graph: Graph): ElementDefinition[] {
  return [
    ...graph.nodes.map((node) => ({
      group: "nodes" as const,
      data: {
        id: node.key,
        kind: node.kind,
        record: node.id,
        short: shorten(node.label),
        full: node.label === node.id ? node.id : `${node.label}, ${node.id}`,
        risk: isRisky(node) ? node.category : null,
        depth: node.depth ?? 9,
      },
    })),
    ...graph.edges.map((edge) => ({
      group: "edges" as const,
      data: { id: edge.key, source: edge.source, target: edge.target, type: edge.type, name: RELATIONS[edge.type]?.name ?? edge.type },
    })),
  ];
}

function arrange(cy: Core, arrangement: Arrangement, steps: string[] | undefined, fixed?: Set<string>) {
  if (cy.nodes().empty()) return;
  if (arrangement === "path" && steps?.length && !fixed) {
    const gap = Math.min(150, Math.max(90, cy.width() / steps.length));
    steps.forEach((key, index) => cy.$id(key).position({ x: index * gap, y: index % 2 ? 60 : 0 }));
    cy.fit(undefined, 50);
    if (cy.zoom() > 1.4) cy.zoom(1.4), cy.center();
    return;
  }
  if (arrangement === "rings" && !fixed) {
    cy.layout({
      name: "concentric",
      animate: false,
      padding: 40,
      minNodeSpacing: 26,
      concentric: (node) => 10 - node.data("depth"),
      levelWidth: () => 1,
    }).run();
  } else {
    const old = fixed ? cy.nodes().filter((node) => fixed.has(node.id())) : cy.collection();
    old.lock();
    cy.layout({
      name: "cose",
      animate: false,
      randomize: !fixed,
      fit: !fixed,
      padding: 40,
      nodeRepulsion: () => 9000,
      idealEdgeLength: () => 70,
      nodeOverlap: 18,
      gravity: 0.35,
      numIter: 900,
      componentSpacing: 80,
    }).run();
    old.unlock();
  }
  if (cy.zoom() > 1.5) {
    cy.zoom(1.5);
    cy.center();
  }
}

/** Moves each of these records to the nearest free spot, so that none covers another and all can be clicked. */
function separate(cy: Core, keys: string[]) {
  const GAP = 58;
  for (const key of keys) {
    const node = cy.$id(key);
    const others = cy
      .nodes()
      .toArray()
      .filter((other) => other.id() !== key)
      .map((other) => ({ ...other.position() }));
    const from = { ...node.position() };
    for (let step = 0; step < 400; step += 1) {
      const angle = step * 2.4;
      const reach = step === 0 ? 0 : 14 * Math.sqrt(step);
      const spot = { x: from.x + reach * Math.cos(angle), y: from.y + reach * Math.sin(angle) };
      if (others.some((other) => Math.hypot(other.x - spot.x, other.y - spot.y) < GAP)) continue;
      node.position(spot);
      break;
    }
  }
}

export function GraphCanvas({ graph, anchors, arrangement, steps, selected, onSelect, onExpand, names, handle }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [cy, setCy] = useState<Core | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const actions = useRef({ onSelect, onExpand });
  useEffect(() => {
    actions.current = { onSelect, onExpand };
  });

  useEffect(() => {
    let core: Core | undefined;
    let left = false;
    // Loaded with this page only: the library is larger than the rest of the workspace.
    import("cytoscape")
      .then(({ default: cytoscape }) => {
        if (left || !box.current) return;
        core = cytoscape({ container: box.current, style: buildStyle(), minZoom: 0.15, maxZoom: 3, boxSelectionEnabled: false });
        core.on("tap", (event) => actions.current.onSelect(event.target === core ? null : event.target.id()));
        core.on("dbltap", "node", (event) => actions.current.onExpand(event.target.id()));
        core.on("mouseover", "node, edge", (event) => {
          event.target.addClass("hover");
          box.current!.style.cursor = "pointer";
        });
        core.on("mouseout", "node, edge", (event) => {
          event.target.removeClass("hover");
          box.current!.style.cursor = "";
        });
        setCy(core);
      })
      .catch(setFailure);
    return () => {
      left = true;
      core?.destroy();
    };
  }, []);

  useEffect(() => {
    if (!cy) return;
    const observer = new MutationObserver(() => cy.style(buildStyle()));
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [cy]);

  // Only the difference is applied, so nodes stay where they are when others come or go.
  const shape = useRef({ start: "", arrangement });
  // Where records were when they were hidden, so that they come back to the same place.
  const places = useRef(new Map<string, { x: number; y: number }>());
  useEffect(() => {
    if (!cy) return;
    const start = anchors.join();
    const fresh = shape.current.start !== start || shape.current.arrangement !== arrangement;
    shape.current = { start, arrangement };
    const wanted = elementsOf(graph);
    const ids = new Set(wanted.map((element) => element.data.id!));
    const before = new Set(cy.nodes().map((node) => node.id()));
    const added = wanted.filter((element) => element.group === "nodes" && !before.has(element.data.id!));
    if (fresh) places.current.clear();
    else cy.nodes().forEach((node) => void places.current.set(node.id(), { ...node.position() }));
    cy.batch(() => {
      cy.elements().filter((element) => !ids.has(element.id())).remove();
      for (const element of wanted) {
        const known = cy.$id(element.data.id!);
        if (known.nonempty()) known.data(element.data);
        else cy.add(element);
      }
      cy.nodes().removeClass("anchor");
      for (const key of anchors) cy.$id(key).addClass("anchor");
    });
    const kept = [...before].filter((key) => ids.has(key));
    if (fresh || kept.length < 2) arrange(cy, arrangement, steps);
    else if (added.length) {
      // New nodes start next to a neighbour that is already placed; the layout then spreads them out.
      const returning = added.map((element) => element.data.id!).filter((key) => places.current.has(key));
      const unplaced = added.filter((element) => !places.current.has(element.data.id!));
      for (const key of returning) cy.$id(key).position({ ...places.current.get(key)! });
      unplaced.forEach((element, index) => {
        const node = cy.$id(element.data.id!);
        const placed = node.neighborhood("node").filter((other) => before.has(other.id()));
        const { x, y } = placed.nonempty() ? placed[0].position() : { x: 0, y: 0 };
        const angle = (index / unplaced.length) * 2 * Math.PI;
        node.position({ x: x + 90 * Math.cos(angle), y: y + 90 * Math.sin(angle) });
      });
      if (unplaced.length) arrange(cy, arrangement, steps, new Set([...kept, ...returning]));
      separate(cy, added.map((element) => element.data.id!));
      cy.fit(undefined, 40);
    }
  }, [cy, graph, anchors, arrangement, steps]);

  useEffect(() => {
    if (!cy) return;
    cy.batch(() => {
      cy.elements().removeClass("away near chosen");
      cy.edges().toggleClass("named", names);
      const item = selected ? cy.$id(selected) : cy.collection();
      if (item.empty()) return;
      const close = item.is("node") ? item.closedNeighborhood() : item.union(item.connectedNodes());
      cy.elements().not(close).addClass("away");
      close.edges().addClass("near");
      item.addClass("chosen");
    });
  }, [cy, graph, selected, names]);

  useImperativeHandle(
    handle,
    () => ({
      fit: () => cy?.fit(undefined, 40),
      zoom: (factor) => cy?.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } }),
      show: (key) => cy?.center(cy.$id(key)),
      png: () => cy?.png({ full: true, scale: 2, bg: token("ground"), maxWidth: 6000, maxHeight: 6000 }),
      arrange: () => cy && arrange(cy, arrangement, steps),
    }),
    [cy, arrangement, steps],
  );

  if (failure) return <Failed error={failure} />;
  return <div ref={box} data-graph-canvas data-ready={cy ? true : undefined} className="h-full w-full" aria-hidden />;
}
