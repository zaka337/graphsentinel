/** Two accounts as lines, and money that leaves the first and comes back to it. */
export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-base font-bold tracking-tight">
      <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" aria-hidden>
        <path d="M2 6h20M2 18h20" strokeWidth="1.5" opacity=".55" />
        <path d="M8 6v12M16 18V6" strokeWidth="2.5" />
        <path d="m5 14.5 3 3.5 3-3.5M13 9.5 16 6l3 3.5" strokeWidth="2" />
      </svg>
      GraphSentinel
    </span>
  );
}
