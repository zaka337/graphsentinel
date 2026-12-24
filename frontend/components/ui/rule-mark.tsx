import type { ReactNode } from "react";

/** What a rule looks for, as a shape. Rules are told apart by it before their name is read. The name always stands beside it. */
const SHAPES: [RegExp, ReactNode][] = [
  // Money that comes back.
  [/circular/i, <path key="a" d="M22 7a8 6.5 0 1 0 1 6M23 3v4.5h-5" />],
  // One step after the other.
  [/chain/i, <path key="a" d="M3 4h7v6h7v6h7M21 13l3 3-3 3" />],
  // Two directions.
  [/back-and-forth|back_and/i, <path key="a" d="M4 7h20M20 3.5 24 7l-4 3.5M24 14H4M8 10.5 4 14l4 3.5" />],
  // Several people on one thing.
  [/device/i, <path key="a" d="M4 4l8 5M4 16l8-5M24 10h-5M12 6.5h7v7h-7z" />],
  [/proxy|address/i, <path key="a" d="M4 4l8 4M4 16l8-4M24 10h-4M20 10a4 4 0 1 1-8 0 4 4 0 0 1 8 0" />],
  // Many in a short time.
  [/rapid/i, <path key="a" d="M3 16h22M13 16V7M16.5 16V7M20 16V7M23.5 16V7" />],
  [/frequency/i, <path key="a" d="M3 16h22M5 16V9M9 16V5M13 16V8M17 16V4M21 16V7" />],
  // Nothing for a long time, then something.
  [/dormant/i, <path key="a" d="M3 16h15M22 16V4M18 16h7" />],
  // One amount above the usual.
  [/large/i, <path key="a" d="M3 16h22M6 16v-3M10 16v-2M20 16v-3M24 16v-2M15 16V3" />],
  [/flagged/i, <path key="a" d="M4 10h12M24 10a4 4 0 1 1-8 0 4 4 0 0 1 8 0M20 9.9v.2" />],
];

export function RuleMark({ name }: { name: string }) {
  const shape = SHAPES.find(([pattern]) => pattern.test(name))?.[1];
  return (
    <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" aria-hidden>
      {shape ?? <path d="M9 10h10" />}
    </svg>
  );
}
