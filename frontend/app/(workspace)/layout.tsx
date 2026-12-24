import { type ReactNode, Suspense } from "react";
import { Shell } from "@/components/shell/shell";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <Shell>
        <Suspense>{children}</Suspense>
      </Shell>
    </Suspense>
  );
}
