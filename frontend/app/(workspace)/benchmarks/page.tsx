import type { Metadata } from "next";
import { Benchmarks } from "@/features/benchmarks/benchmarks";

export const metadata: Metadata = { title: "Benchmarks" };

export default function Page() {
  return <Benchmarks />;
}
