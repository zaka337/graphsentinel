import type { Metadata } from "next";
import { CaseList } from "@/features/cases/case-list";

export const metadata: Metadata = { title: "Investigations" };

export default function Page() {
  return <CaseList />;
}
