import type { Metadata } from "next";
import { CustomerView } from "@/features/records/customer";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).id) };
}

export default async function Page({ params }: Props) {
  return <CustomerView id={decodeURIComponent((await params).id)} />;
}
