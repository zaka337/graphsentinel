"use client";

import { Tooltip as Base } from "radix-ui";
import type { ReactNode } from "react";

export function Tooltip({ text, side, children }: { text: string; side?: "right" | "bottom"; children: ReactNode }) {
  return (
    <Base.Root delayDuration={250}>
      <Base.Trigger asChild>{children}</Base.Trigger>
      <Base.Portal>
        <Base.Content
          side={side}
          sideOffset={6}
          className="z-[70] max-w-64 rounded-sm border border-line-strong bg-raised px-2 py-1 text-xs shadow-xl"
        >
          {text}
        </Base.Content>
      </Base.Portal>
    </Base.Root>
  );
}
