import type { Transaction } from "./types";

export type Move = Pick<Transaction, "transactionId" | "senderAccount" | "receiverAccount" | "merchantName" | "amount" | "currency" | "timestamp">;

export interface Trail {
  /** Accounts and other parties, in the order in which money first touches them. */
  lanes: string[];
  steps: { move: Move; from: number; to: number; x: number; returns: boolean }[];
  width: number;
}

const FIRST = 40;
/** Room for one amount. */
const GAP = 88;
const LONGEST = 200;
const MOST = 16;

/** Places transfers from left to right in order of time. Null if a drawing would not be readable. */
export function trailOf(moves: Move[]): Trail | null {
  if (moves.length < 2 || moves.length > MOST) return null;
  const sorted = moves.toSorted((a, b) => a.timestamp.localeCompare(b.timestamp));
  const lanes: string[] = [];
  const lane = (name: string) => {
    if (!lanes.includes(name)) lanes.push(name);
    return lanes.indexOf(name);
  };
  const time = (move: Move) => new Date(move.timestamp).getTime();
  const pauses = sorted.slice(1).map((move, index) => time(move) - time(sorted[index]));
  const longest = Math.max(1, ...pauses);
  let x = FIRST;
  const steps = sorted.map((move, index) => {
    if (index > 0) x += GAP + (LONGEST - GAP) * (pauses[index - 1] / longest) * (sorted.length > 6 ? 0.3 : 1);
    const from = lane(move.senderAccount ?? "Cash or external");
    const to = lane(move.receiverAccount ?? move.merchantName ?? "Cash");
    return { move, from, to, x, returns: false };
  });
  // Money is back where it started: the last transfer reaches the first sender, through at least one other account.
  const last = steps[steps.length - 1];
  const chained = steps.every((step, index) => index === 0 || step.from === steps[index - 1].to);
  last.returns = chained && last.to === steps[0].from;
  return lanes.length > 8 ? null : { lanes, steps, width: x + GAP };
}
