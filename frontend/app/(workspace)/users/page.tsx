import type { Metadata } from "next";
import { UserList } from "@/features/admin/users";

export const metadata: Metadata = { title: "Users" };

export default function Page() {
  return <UserList />;
}
