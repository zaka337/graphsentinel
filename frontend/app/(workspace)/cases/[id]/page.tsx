import type { Metadata } from "next";
import { CaseView } from "@/features/cases/case";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).id) };
}

export default async function Page({ params }: Props) {
  return <CaseView id={decodeURIComponent((await params).id)} />;
}
