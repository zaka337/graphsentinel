import { label } from "@/lib/format";
import type { AlertStatus, CaseStatus, Risk } from "@/lib/types";
import { cn } from "@/lib/utils";

const LEVEL: Record<Risk, number> = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
export const RISK_TEXT: Record<Risk, string> = {
  LOW: "text-low",
  MEDIUM: "text-medium",
  HIGH: "text-high",
  CRITICAL: "text-critical",
};
export const RISK_FILL: Record<Risk, string> = {
  LOW: "bg-low",
  MEDIUM: "bg-medium",
  HIGH: "bg-high",
  CRITICAL: "bg-critical",
};

/** Four steps, the word and, if known, the score: the level is readable without seeing the color. */
export function RiskLevel({ level, score }: { level: Risk | null; score?: number | null }) {
  if (!level) return <span className="text-faint">Not assessed</span>;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="flex items-end gap-[2px]" aria-hidden>
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            style={{ height: 4 + step * 2 }}
            className={cn("w-[3px]", step <= LEVEL[level] ? RISK_FILL[level] : "bg-line-strong")}
          />
        ))}
      </span>
      <span className={cn("text-[13px] font-medium", RISK_TEXT[level])}>{label(level)}</span>
      {score != null && <span className="mono text-[13px] text-muted">{score}</span>}
    </span>
  );
}

const DONE = ["RESOLVED", "CLOSED", "COMPLETED", "ACTIVE", "REVIEWED"];
const URGENT = ["ESCALATED", "FAILED", "FROZEN", "SUSPENDED", "REVERSED"];

export function Status({ value }: { value: AlertStatus | CaseStatus | string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap text-muted">
      <span
        aria-hidden
        className={cn(
          "size-1.5",
          DONE.includes(value) ? "bg-line-strong" : URGENT.includes(value) ? "bg-ink" : "bg-accent",
        )}
      />
      {label(value)}
    </span>
  );
}
