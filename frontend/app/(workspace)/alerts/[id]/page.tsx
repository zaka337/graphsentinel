import type { Metadata } from "next";
import { AlertView } from "@/features/cases/alert";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).id) };
}

export default async function Page({ params }: Props) {
  return <AlertView id={decodeURIComponent((await params).id)} />;
}
