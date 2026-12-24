import type { Metadata } from "next";
import { RuleList } from "@/features/admin/rules";

export const metadata: Metadata = { title: "Risk rules" };

export default function Page() {
  return <RuleList />;
}
