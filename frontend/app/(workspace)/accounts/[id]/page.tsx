import type { Metadata } from "next";
import { AccountView } from "@/features/records/account";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).id) };
}

export default async function Page({ params }: Props) {
  return <AccountView id={decodeURIComponent((await params).id)} />;
}
