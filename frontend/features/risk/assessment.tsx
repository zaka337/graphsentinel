import { Panel } from "@/components/ui/layout";
import { RecordText } from "@/components/ui/record-text";
import { RiskLevel } from "@/components/ui/risk";
import { RuleMark } from "@/components/ui/rule-mark";
import { Empty } from "@/components/ui/states";
import { formatDateTime } from "@/lib/format";
import type { Assessment } from "@/lib/types";

/** The whole calculation behind a score, so that a reader can add it up. */
export function AssessmentPanel({ assessment, subject }: { assessment: Assessment | null; subject: string }) {
  if (!assessment) {
    return (
      <Panel title="Risk assessment">
        <Empty>No risk rule applies to this {subject}.</Empty>
      </Panel>
    );
  }
  let running = 0;
  const total = assessment.indicators.reduce((sum, item) => sum + (item.points ?? 0), 0);
  return (
    <Panel title="Why this score" action={<RiskLevel level={assessment.category} score={assessment.score} />}>
      <ol>
        {assessment.indicators.map((item, index) => {
          running += item.points ?? 0;
          return (
          <li key={item.rule ?? index} className="grid grid-cols-[1.75rem_1fr_auto] gap-x-3 px-4 py-2.5 even:bg-raised">
            <span className="pt-0.5 text-muted">
              <RuleMark name={item.name ?? ""} />
            </span>
            <div className="min-w-0">
              <h3 className="font-semibold">
                {item.name} {item.rule && <span className="mono ml-1 text-xs font-normal text-faint">{item.rule}</span>}
              </h3>
              {item.explanations?.map((text) => (
                <p key={text} className="mt-0.5 max-w-prose text-muted">
                  <RecordText>{text}</RecordText>
                </p>
              ))}
              {(item.occurrences ?? 0) > (item.explanations?.length ?? 0) && (
                <p className="mt-0.5 text-xs text-faint">
                  {item.explanations?.length} of {item.occurrences} occurrences shown. A rule counts once.
                </p>
              )}
            </div>
            <span className="mono text-right">
              <span className="font-medium">+{item.points ?? 0}</span>
              <span className="block text-xs text-faint">
                <span className="sr-only">Total so far </span>
                {Math.min(100, running)}
              </span>
            </span>
          </li>
          );
        })}
      </ol>
      <p className="border-t border-line-strong px-4 py-2 text-xs text-faint">
        {total > 100 ? `The points add up to ${total}; the score ends at 100. ` : ""}
        Assessed {formatDateTime(assessment.assessedAt)}. A score marks activity worth reviewing. It does not prove fraud.
      </p>
    </Panel>
  );
}
