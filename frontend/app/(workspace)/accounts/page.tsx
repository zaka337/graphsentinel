import type { Metadata } from "next";
import { AccountList } from "@/features/records/account-list";

export const metadata: Metadata = { title: "Accounts" };

export default function Page() {
  return <AccountList />;
}
