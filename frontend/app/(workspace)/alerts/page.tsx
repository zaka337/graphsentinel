import type { Metadata } from "next";
import { AlertList } from "@/features/cases/alert-list";

export const metadata: Metadata = { title: "Alerts" };

export default function Page() {
  return <AlertList />;
}
