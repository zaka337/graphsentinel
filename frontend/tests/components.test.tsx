import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchFilter } from "@/components/ui/filters";
import { Pagination } from "@/components/ui/pagination";
import { RecordText } from "@/components/ui/record-text";
import { AssessmentPanel } from "@/features/risk/assessment";

afterEach(cleanup);

describe("RecordText", () => {
  it("links records and keeps every character", () => {
    const text = "A-00089 > D-01412, T-005832 of C-00166 on 2026-07-30.";
    const { container } = render(<RecordText>{text}</RecordText>);
    expect(container.textContent).toBe(text);
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/accounts/A-00089",
      "/transactions/T-005832",
      "/customers/C-00166",
    ]);
  });
  it("shows markup as text", () => {
    const { container } = render(<RecordText>{"<img src=x onerror=alert(1)> C-00001"}</RecordText>);
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("AssessmentPanel", () => {
  it("shows every rule with its points and explains the limit of 100", () => {
    const indicators = [60, 65].map((points, index) => ({ rule: `R0${index}`, name: `Rule ${index}`, points, occurrences: 5, explanations: ["Because."] }));
    render(<AssessmentPanel subject="customer" assessment={{ score: 100, category: "CRITICAL", assessedAt: "2026-12-24T00:00:00Z", indicators } as never} />);
    expect(screen.getByText("+60")).toBeTruthy();
    expect(screen.getByText(/add up to 125; the score ends at 100/)).toBeTruthy();
    expect(screen.getAllByText(/1 of 5 occurrences shown/)).toHaveLength(2);
  });
  it("says so when no rule applies", () => {
    render(<AssessmentPanel subject="account" assessment={null} />);
    expect(screen.getByText("No risk rule applies to this account.")).toBeTruthy();
  });
});

it("search waits until typing stops", async () => {
  const change = vi.fn();
  render(<SearchFilter value="" onChange={change} placeholder="Name" />);
  await userEvent.type(screen.getByPlaceholderText("Name"), "jensen");
  expect(change).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(change).toHaveBeenCalledTimes(1), 2000);
  expect(change).toHaveBeenCalledWith("jensen");
});

it("pagination stops at both ends", async () => {
  const change = vi.fn();
  render(<Pagination page={2} pageSize={25} total={50} onPage={change} />);
  expect(screen.getByText("26–50 of 50")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Next page" })).toHaveProperty("disabled", true);
  await userEvent.click(screen.getByRole("button", { name: "Previous page" }));
  expect(change).toHaveBeenCalledWith(1);
});
