import { describe, expect, it } from "vitest";
import { type Move, trailOf } from "@/lib/trail";

const move = (from: string | null, to: string | null, minute: number, merchant: string | null = null): Move => ({
  transactionId: `${from}-${to}-${minute}`,
  senderAccount: from,
  receiverAccount: to,
  merchantName: merchant,
  amount: 100,
  currency: "USD",
  timestamp: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
});

describe("trailOf", () => {
  it("orders by time, gives every party a line and marks the return", () => {
    const trail = trailOf([move("C", "A", 40), move("A", "B", 0), move("B", "C", 10)])!;
    expect(trail.lanes).toEqual(["A", "B", "C"]);
    expect(trail.steps.map((step) => [step.from, step.to, step.returns])).toEqual([
      [0, 1, false],
      [1, 2, false],
      [2, 0, true],
    ]);
  });

  it("leaves more room for a longer pause, and always enough for an amount", () => {
    const [a, b, c] = trailOf([move("A", "B", 0), move("B", "C", 1), move("C", "D", 600)])!.steps;
    expect(c.x - b.x).toBeGreaterThan(b.x - a.x);
    expect(b.x - a.x).toBeGreaterThanOrEqual(88);
  });

  it("does not call it a return when the transfers are not one chain", () => {
    expect(trailOf([move("A", "B", 0), move("C", "A", 5)])!.steps.some((step) => step.returns)).toBe(false);
  });

  it("names merchants and cash", () => {
    expect(trailOf([move(null, "A", 0), move("A", null, 1, "Shop"), move("A", null, 2)])!.lanes).toEqual(["Cash or external", "A", "Shop", "Cash"]);
  });

  it("draws nothing for one transfer or for too many", () => {
    expect(trailOf([move("A", "B", 0)])).toBeNull();
    expect(trailOf(Array.from({ length: 17 }, (_, index) => move("A", "B", index)))).toBeNull();
    expect(trailOf(Array.from({ length: 9 }, (_, index) => move("A", `B${index}`, index)))).toBeNull();
  });
});
