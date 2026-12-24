import type { Metadata } from "next";
import { TransactionView } from "@/features/records/transaction";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).id) };
}

export default async function Page({ params }: Props) {
  return <TransactionView id={decodeURIComponent((await params).id)} />;
}
