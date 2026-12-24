import { afterEach, describe, expect, it, vi } from "vitest";
import { navigationFor } from "@/components/shell/navigation";
import { periods } from "@/features/records/account";
import { ApiError, api, messageOf, withParams } from "@/lib/api";
import { formatDateTime, formatGap, formatMoney, label, parameterLabel, plural } from "@/lib/format";
import { safePath } from "@/lib/safe-path";

afterEach(() => vi.unstubAllGlobals());

describe("format", () => {
  it("shows times in UTC, whatever the time zone of the reader", () => {
    expect(formatDateTime("2026-09-09T21:49:04Z")).toBe("09 Sept 2026, 21:49:04");
    expect(formatDateTime("2026-09-10T02:49:04+05:00")).toBe("09 Sept 2026, 21:49:04");
    expect(formatDateTime(null)).toBe("–");
  });
  it("makes stored names readable", () => {
    expect(label("UNDER_REVIEW")).toBe("Under review");
    expect(label("ATM")).toBe("ATM");
    expect(parameterLabel("minPercentPassedOn")).toBe("Min percent passed on");
    expect(parameterLabel("CRITICAL")).toBe("Critical");
    expect(parameterLabel("R10")).toBe("R10");
  });
  it("formats money, counts and gaps", () => {
    expect(formatMoney(3868410.01)).toBe("$3,868,410.01");
    expect(plural(1, "alert")).toBe("1 alert");
    expect(plural(1200, "alert")).toBe("1,200 alerts");
    expect(formatGap("2026-09-09T21:49:04Z", "2026-09-10T00:55:04Z")).toBe("3 h 6 min");
    expect(formatGap("2026-09-01T00:00:00Z", "2026-09-11T00:00:00Z")).toBe("10 days");
  });
});

describe("safePath", () => {
  it.each([
    ["/cases/CASE-0001?tab=1", "/cases/CASE-0001?tab=1"],
    ["//evil.example/x", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
    ["javascript:alert(1)", "/"],
    ["/login?next=/login", "/"],
    [null, "/"],
  ])("%s becomes %s", (input, output) => expect(safePath(input)).toBe(output));
});

describe("api", () => {
  it("leaves empty filters out of the address", () => {
    expect(withParams("/x", { a: "", b: null, c: undefined, d: false, e: 0, f: "ä b" })).toBe("/x?e=0&f=%C3%A4+b");
  });
  it("turns an error of the backend into its message", async () => {
    const body = { error: { code: "invalid", message: "Not valid.", fields: [{ field: "x", message: "Value error, too short" }] } };
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body), { status: 422 }));
    const error = await api("/x").catch((reason) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(messageOf(error)).toBe("Not valid. too short");
  });
  it("explains a backend that is down, without technical text", async () => {
    vi.stubGlobal("fetch", async () => new Response("Internal Server Error", { status: 500 }));
    expect(messageOf(await api("/x").catch((reason) => reason))).toMatch(/backend is running/);
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("failed")));
    expect(messageOf(await api("/x").catch((reason) => reason))).toMatch(/cannot be reached/);
  });
});

describe("account activity", () => {
  const day = (date: string, sent: number) => ({ day: date, sent, received: 1, transactions: 1 });
  it("fills silent days", () => {
    const { step, rows } = periods([day("2026-06-01", 5), day("2026-06-04", 7)]);
    expect(step).toBe("day");
    expect(rows.map((row) => row.sent)).toEqual([5, 0, 0, 7]);
  });
  it("draws long periods as weeks and loses no money", () => {
    const { step, rows } = periods([day("2026-06-01", 5), day("2026-06-07", 1), day("2026-06-08", 2), day("2026-11-30", 9)]);
    expect(step).toBe("week");
    expect(rows.slice(0, 2).map((row) => row.sent)).toEqual([6, 2]);
    expect(rows.reduce((sum, row) => sum + row.sent, 0)).toBe(17);
  });
});

it("shows each role its own pages", () => {
  const names = (role: Parameters<typeof navigationFor>[0]) => navigationFor(role).flatMap((group) => group.items.map((item) => item.name));
  expect(names("INVESTIGATOR")).not.toContain("Audit log");
  expect(names("INVESTIGATOR")).not.toContain("Users");
  expect(names("AUDITOR")).toContain("Audit log");
  expect(names("AUDITOR")).not.toContain("Users");
  expect(names("ADMINISTRATOR")).toEqual(expect.arrayContaining(["Audit log", "Users"]));
});
