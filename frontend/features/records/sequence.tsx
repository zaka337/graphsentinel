import { MoneyTrail } from "@/components/ui/money-trail";
import { formatDateTime, formatGap, formatMoney, label } from "@/lib/format";
import type { Transaction } from "@/lib/types";
import { cn } from "@/lib/utils";
import { IdLink } from "./columns";

/** Transactions in order of time, first as a picture, then as a list with the pause between them. */
export function Sequence({ transactions, current }: { transactions: Transaction[]; current?: string }) {
  const steps = transactions.toSorted((a, b) => a.timestamp.localeCompare(b.timestamp));
  return (
    <>
      <MoneyTrail moves={steps} className="px-4 pt-5" />
      <ol className="px-4 py-3">
      {steps.map((step, index) => (
        <li key={step.transactionId} className="relative pb-4 pl-6 last:pb-0">
          {index < steps.length - 1 && <span aria-hidden className="absolute top-2 bottom-[-0.5rem] left-[3px] w-px bg-line-strong" />}
          <span
            aria-hidden
            className={cn("absolute top-[7px] left-0 size-[7px]", step.transactionId === current ? "bg-accent" : "bg-line-strong")}
          />
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="flex flex-wrap items-baseline gap-x-2">
              {step.senderAccount ? <IdLink kind="account" id={step.senderAccount} /> : "Cash or external"}
              <span className="text-faint">to</span>
              {step.receiverAccount ? <IdLink kind="account" id={step.receiverAccount} /> : (step.merchantName ?? "cash")}
            </span>
            <span className="mono font-medium">{formatMoney(step.amount, step.currency)}</span>
          </div>
          <p className="flex flex-wrap gap-x-3 text-xs text-faint">
            <span className="tabular-nums">{formatDateTime(step.timestamp)}</span>
            {index > 0 && <span>{formatGap(steps[index - 1].timestamp, step.timestamp)} later</span>}
            <span>{label(step.transactionType)}</span>
            {step.transactionId === current ? <span className="text-ink">This transaction</span> : <IdLink kind="transaction" id={step.transactionId} />}
          </p>
        </li>
      ))}
      </ol>
    </>
  );
}
