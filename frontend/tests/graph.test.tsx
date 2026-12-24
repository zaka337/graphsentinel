import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALL_KINDS, KINDS, LineSample, RELATIONS } from "@/features/graph/kinds";
import { merge, statistics, summary, toCsv, toJson, without } from "@/features/graph/model";
import { NodeSearch } from "@/features/graph/node-search";
import { showValue } from "@/features/lab/lab";
import { tokens } from "@/features/lab/sql";
import type { Graph, GraphEdge, GraphNode, NodeKind } from "@/lib/types";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const node = (key: string, kind: NodeKind, more: Partial<GraphNode> = {}): GraphNode => ({
  key,
  kind,
  id: `ID-${key}`,
  label: `Name ${key}`,
  depth: 1,
  degree: 1,
  riskScore: null,
  category: null,
  status: null,
  properties: {},
  ...more,
});
const edge = (source: string, target: string, type = "TRANSFERS_TO", properties = {}): GraphEdge => ({ key: `${source}${target}${type}`, type, source, target, properties });

// a - b - c - d, with a second relationship between a and b.
const chain: Graph = {
  nodes: [node("a", "customer", { depth: 0, category: "CRITICAL", riskScore: 90 }), node("b", "account"), node("c", "device"), node("d", "account", { category: "HIGH", riskScore: 60 })],
  edges: [edge("a", "b", "OWNS"), edge("b", "a"), edge("b", "c"), edge("c", "d")],
};

describe("graph model", () => {
  it("merges answers without doubles and drops edges with a missing end", () => {
    const more: Graph = { nodes: [node("b", "account", { depth: 0 }), node("e", "merchant")], edges: [edge("b", "e", "PAYS"), edge("e", "x")] };
    const graph = merge(chain, more);
    expect(graph.nodes.map((item) => item.key)).toEqual(["a", "b", "c", "d", "e"]);
    expect(graph.nodes[1].depth).toBe(1);
    expect(graph.edges).toHaveLength(5);
  });
  it("hiding a record also hides what was reached only through it", () => {
    const graph = without(chain, (item) => item.kind === "device", ["a"]);
    expect(graph.nodes.map((item) => item.key)).toEqual(["a", "b"]);
    expect(graph.edges).toHaveLength(2);
  });
  it("never hides the start", () => {
    expect(without(chain, () => true, ["a"]).nodes.map((item) => item.key)).toEqual(["a"]);
  });
  it("counts what is shown", () => {
    const figures = statistics(chain);
    expect(figures.kinds[0]).toEqual(["account", 2]);
    expect(figures.average).toBe(2);
    // Three of six possible pairs; the double relationship counts once.
    expect(figures.density).toBe(0.5);
    expect(figures.busiest).toMatchObject({ node: { key: "b" }, links: 3 });
    expect(figures.highRisk.map((item) => item.key)).toEqual(["a", "d"]);
    expect(statistics({ nodes: [], edges: [] })).toMatchObject({ average: 0, density: 0, busiest: null });
  });
  it("does not call a severe alert a risky record", () => {
    expect(statistics({ nodes: [node("x", "alert", { category: "CRITICAL" })], edges: [] }).highRisk).toEqual([]);
  });
  it("describes the graph for the case file", () => {
    expect(summary(chain, "Surroundings of X")).toBe("Surroundings of X: 2 accounts, 1 customer, 1 device, 4 relationships. High risk: ID-a (score 90), ID-d (score 60).");
  });
  it("exports business ids, quotes text and disarms formulas", () => {
    const graph: Graph = {
      nodes: [node("#1:1", "customer", { label: '=HYPERLINK("x")' }), node("#2:2", "account", { label: "Smith, Ann" })],
      edges: [edge("#1:1", "#2:2", "TRANSFERS_TO", { transferCount: 2, totalAmount: 10.5 })],
    };
    const [, row] = toCsv(graph).split("\r\n");
    expect(row).toBe(`TRANSFERS_TO,customer,ID-#1:1,"'=HYPERLINK(""x"")",account,ID-#2:2,"Smith, Ann",2,10.5`);
    expect(JSON.parse(toJson(graph)).edges[0]).toMatchObject({ source: "customer:ID-#1:1", target: "account:ID-#2:2" });
  });
  it("draws every record type and relationship in its own way", () => {
    expect(new Set(ALL_KINDS.map((kind) => KINDS[kind].icon)).size).toBe(ALL_KINDS.length);
    const looks = Object.keys(RELATIONS).map((type) => render(<LineSample type={type} />).container.innerHTML);
    // "sent" and "received by" are the two halves of one transaction and look the same on purpose.
    expect(new Set(looks).size).toBe(looks.length - 1);
  });
});

it("finds a record with the keyboard and reports it", async () => {
  const hits = [
    { kind: "customer", id: "C-00001", label: "Ann" },
    { kind: "device", id: "D-00001", label: "D-00001" },
  ];
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(hits))));
  const choose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NodeSearch label="Start from" onChoose={choose} />
    </QueryClientProvider>,
  );
  await userEvent.type(screen.getByRole("combobox", { name: "Start from" }), "0001");
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2), { timeout: 2000 });
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(choose).toHaveBeenCalledWith(hits[1]);
  expect(screen.queryByRole("listbox")).toBeNull();
});

describe("Lab", () => {
  it("marks up SQL without changing it", () => {
    const sql = "SELECT name FROM Customer WHERE id = :id AND kind = 'FROM'";
    const parts = tokens(sql);
    expect(parts.map((part) => part.text).join("")).toBe(sql);
    expect(parts.filter((part) => part.kind === "keyword").map((part) => part.text)).toEqual(["SELECT", "FROM", "WHERE", "AND"]);
    expect(parts.find((part) => part.kind === "parameter")?.text).toBe(":id");
  });
  it("shows every kind of value", () => {
    const { container } = render(<>{[null, 1234.5, false, ["C-00001", "C-00002"]].map((value, index) => <p key={index}>{showValue(value)}</p>)}</>);
    expect([...container.querySelectorAll("p")].map((item) => item.textContent)).toEqual(["null", "1,234.5", "false", "C-00001, C-00002"]);
  });
});
