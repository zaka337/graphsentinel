import type { Metadata } from "next";
import { TransactionList } from "@/features/records/transaction-list";

export const metadata: Metadata = { title: "Transactions" };

export default function Page() {
  return <TransactionList />;
}
