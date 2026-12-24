import { expect, test } from "@playwright/test";
import { heading, state } from "./people";

test.use({ storageState: state("admin") });

test("every menu entry leads to its page", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Main" });
  for (const name of await menu.getByRole("link").allInnerTexts()) {
    await menu.getByRole("link", { name, exact: true }).click();
    await heading(page, name);
    await expect(menu.getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
  }
});

test("every number on the dashboard opens exactly the records it counts", async ({ page }) => {
  await page.goto("/");
  const links = page.getByRole("region", { name: "Key figures" }).getByRole("link");
  await expect(links).toHaveCount(6);
  const targets = await links.evaluateAll((all) => all.map((link) => ({ text: link.textContent!, to: link.getAttribute("href")! })));
  for (const { text, to } of targets) {
    await page.goto(to);
    await expect(page.locator("main")).toContainText(new RegExp(`(^|\\D)${text.match(/^[\d,]+/)![0]} (in total|match the filters)`));
  }
});

test("the dashboard shows what the database counts", async ({ page }) => {
  await page.goto("/");
  const data = await (await page.request.get("/api/v1/dashboard?days=90")).json();
  const figures = page.getByRole("region", { name: "Key figures" });
  for (const key of ["customers", "accounts", "transactions", "highRiskAlerts", "suspiciousAccounts"]) {
    expect(data.totals[key]).toBeGreaterThan(0);
    await expect(figures).toContainText(data.totals[key].toLocaleString("en-US"));
  }
  await page.getByLabel("Period").selectOption("30");
  await expect(page).toHaveURL(/days=30/);
  await page.getByRole("button", { name: "Show as table" }).click();
  await expect(page.getByRole("table", { name: "Transactions per day" }).locator("tbody tr")).toHaveCount(30);
});

test("the command search works with the keyboard alone", async ({ page }) => {
  await page.goto("/");
  await heading(page, "Dashboard");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("C-00089");
  await expect(page.getByRole("option", { name: /C-00089/ })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/customers\/C-00089$/);
  await expect(page.getByRole("region", { name: "Why this score" })).toBeVisible();
});

test("filters live in the address, survive a reload and can be cleared", async ({ page }) => {
  await page.goto("/customers");
  const rows = page.getByRole("table", { name: "Customers" }).locator("tbody tr");
  await page.getByLabel("Risk level").selectOption("CRITICAL");
  await expect(page).toHaveURL(/riskLevel=CRITICAL/);
  await page.reload();
  await expect(page.getByText(/match the filters/)).toBeVisible();
  await expect(rows.filter({ hasText: "Critical" }).first()).toBeVisible();
  await expect(rows.filter({ hasText: "Medium" })).toHaveCount(0);
  await page.getByPlaceholder(/customer ID/).fill("C-00089");
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByText(/in total/)).toBeVisible();
  await expect(page.getByPlaceholder(/customer ID/)).toHaveValue("");
  await page.getByPlaceholder(/customer ID/).fill("no such person");
  await expect(page.getByText("No customer matches these filters.")).toBeVisible();
});

test("transactions filter by amount and date, sort and turn pages", async ({ page }) => {
  await page.goto("/transactions");
  await page.getByLabel("Min. amount").fill("10000");
  await page.getByLabel("Min. amount").press("Enter");
  await expect(page).toHaveURL(/minAmount=10000/);
  await page.getByLabel("Sort by").selectOption("amount");
  await expect(page).toHaveURL(/sort=amount/);
  await expect(page.getByText(/match the filters/)).toBeVisible();
  const amounts = async () =>
    (await page.locator("tbody td:nth-child(5)").allInnerTexts()).map((text) => Number(text.replace(/[^0-9.]/g, "")));
  await expect(async () => {
    const values = await amounts();
    expect(values.length).toBe(25);
    expect(values).toEqual(values.toSorted((a, b) => b - a));
    expect(values.at(-1)).toBeGreaterThanOrEqual(10_000);
  }).toPass();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText(/^26–/)).toBeVisible();
  await page.goto("/transactions?from=2026-07-30&to=2026-07-30");
  await expect(page.getByText(/match the filters/)).toBeVisible();
  for (const text of await page.locator("tbody td:nth-child(2)").allInnerTexts()) expect(text).toContain("30 Jul 2026");
});

test("an account adds up, and its transactions lead on", async ({ page }) => {
  await page.goto("/accounts/A-00089");
  const figures = page.getByRole("region", { name: "Balance" }).locator(".mono");
  await expect(figures).toHaveCount(4);
  const texts = await figures.allInnerTexts();
  const [opening, received, sent, balance] = texts.map((text) => Number(text.replace(/[^0-9.]/g, "")));
  expect(opening + received - sent).toBeCloseTo(balance, 2);
  await page.getByLabel("Direction").selectOption("out");
  const history = page.getByRole("region", { name: "Transaction history" });
  await expect(history.locator("tbody tr").filter({ hasText: "+$" })).toHaveCount(0);
  await history.locator("tbody a").first().click();
  await expect(page.getByRole("region", { name: "Money flow" })).toContainText("A-00089");
});

test("a failed request is explained and can be repeated", async ({ page }) => {
  await page.route("**/api/v1/customers?**", (route) => route.fulfill({ status: 500, body: "Internal Server Error" }));
  await page.goto("/customers");
  await expect(page.getByText(/The server is not answering/)).toBeVisible({ timeout: 20_000 });
  await page.unroute("**/api/v1/customers?**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("tbody tr").first()).toBeVisible();
});

test("unknown records and pages are explained", async ({ page }) => {
  await page.goto("/customers/C-99999");
  await expect(page.getByRole("alert").filter({ hasText: /not/i }).first()).toBeVisible();
  await page.goto("/no-such-page");
  await expect(page.getByText(/page/i).first()).toBeVisible();
});

test("the theme is remembered and the menu works on a phone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Account of/ }).click();
  await page.getByRole("menuitem", { name: "Dark theme" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Alerts" }).click();
  await heading(page, "Alerts");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel(/^Severity/)).toBeHidden();
  await page.getByRole("button", { name: "More filters" }).click();
  await expect(page.getByLabel(/^Severity/)).toBeVisible();
});

test("alerts are read beside the list, by mouse, keyboard and address", async ({ page }) => {
  await page.goto("/alerts");
  const rows = page.getByRole("table", { name: "Alerts" }).locator("tbody tr");
  const reader = page.getByRole("region", { name: "Selected alert" });
  const { items } = await (await page.request.get("/api/v1/alerts")).json();
  // The first alert opens by itself.
  await expect(rows.nth(0)).toHaveAttribute("aria-current", "true");
  await expect(reader.getByRole("link", { name: "Full page" })).toHaveAttribute("href", `/alerts/${items[0].alertId}`);
  await page.keyboard.press("j");
  await expect(page).toHaveURL(new RegExp(`open=${items[1].alertId}`));
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("k");
  await expect(rows.nth(0)).toHaveAttribute("aria-current", "true");
  await rows.nth(3).getByRole("link").first().click();
  await expect(reader).toContainText("4 of 25");
  await page.reload();
  await expect(reader).toContainText("4 of 25");
  // The keys are letters again while someone types.
  await page.getByPlaceholder(/Account, customer/).fill("jk");
  await expect(page.getByText("No alert matches these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(rows.nth(0)).toHaveAttribute("aria-current", "true");
  await reader.getByRole("link", { name: "Full page" }).click();
  await expect(page).toHaveURL(new RegExp(`/alerts/${items[0].alertId}$`));
  // On a small screen a row leads to the page of the alert.
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto("/alerts");
  await rows.nth(1).getByRole("link").first().click();
  await expect(page).toHaveURL(new RegExp(`/alerts/${items[1].alertId}$`));
});

test("alerts that arrive late do not cancel a click on another page", async ({ page }) => {
  let deliver = () => {};
  const held = new Promise<void>((resolve) => (deliver = resolve));
  await page.route(/api\/v1\/alerts\?page/, async (route) => {
    await held;
    await route.continue();
  });
  // The other page takes a moment to open, and the alerts arrive in the meantime.
  await page.route(/\/customers\?.*_rsc/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto("/alerts");
  await heading(page, "Alerts");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  deliver();
  await heading(page, "Customers");
});

test("a ring is drawn as money that returns", async ({ page }) => {
  const { items } = await (await page.request.get("/api/v1/alerts?rule=R10")).json();
  await page.goto(`/alerts/${items[0].alertId}`);
  await expect(page.getByRole("img", { name: /transfers between .* The money returns to A-\d{5}/ })).toBeVisible();
});

test("the menu can be hidden and brought back", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Main" });
  await page.getByRole("button", { name: "Hide menu" }).click();
  await expect(menu).toBeHidden();
  await page.reload();
  await heading(page, "Dashboard");
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Keep menu open" }).click();
  await expect(menu).toBeVisible();
});

test("the benchmarks page shows the stored measurement", async ({ page }) => {
  await page.goto("/benchmarks");
  const run = await (await page.request.get("/api/v1/benchmarks/latest")).json();
  await expect(page.getByRole("img", { name: /^Find a transaction by its id: With index/ })).toBeVisible();
  const table = page.getByRole("table", { name: "All measurements" });
  const smallest = run.sizes[0].customers;
  await page.getByLabel("Transactions", { exact: true }).selectOption(String(smallest));
  const rows = run.results.filter((row: { customers: number }) => row.customers === smallest);
  await expect(table.locator("tbody tr")).toHaveCount(rows.length);
  for (const { title, maxMs } of rows) {
    const shown = maxMs.toLocaleString("en-US", { minimumFractionDigits: maxMs < 100 ? 1 : 0, maximumFractionDigits: maxMs < 100 ? 1 : 0 });
    await expect(table.locator("tbody tr").filter({ hasText: title }).first()).toContainText(`${shown} ms`);
  }
});
