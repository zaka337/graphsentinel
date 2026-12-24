import { Waypoints } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { NodeKind } from "@/lib/types";
import { exploreLink } from "./model";

export function ExploreButton({ kind, id }: { kind: NodeKind; id: string }) {
  return (
    <Button asChild>
      <Link href={exploreLink(kind, id)}>
        <Waypoints /> Explore graph
      </Link>
    </Button>
  );
}
