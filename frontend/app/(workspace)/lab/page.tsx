import type { Metadata } from "next";
import { Lab } from "@/features/lab/lab";

export const metadata: Metadata = { title: "Database Intelligence Lab" };

export default function Page() {
  return <Lab />;
}
