import type { Metadata } from "next";
import { GraphExplorer } from "@/features/graph/explorer";

export const metadata: Metadata = { title: "Graph explorer" };

export default function Page() {
  return <GraphExplorer />;
}
