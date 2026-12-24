import { expect, test } from "@playwright/test";
import { heading, state } from "./people";

test.describe("investigator", () => {
  test.use({ storageState: state("investigator") });

  test("takes an alert from the list to a closed case", async ({ page }) => {
    await page.goto("/alerts?unassigned=true");
    await page.locator("tbody a").first().click();
    await page.getByRole("button", { name: "Investigate" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("abc");
    await dialog.getByRole("button", { name: "Open investigation" }).click();
    await expect(dialog.getByText("Write at least 5 characters")).toBeVisible();
    await dialog.getByLabel("Title").fill("Browser test case");
    const own = await dialog.locator("option", { hasText: "(you)" }).getAttribute("value");
    await dialog.getByLabel("Investigator").selectOption(own);
    await dialog.getByRole("button", { name: "Open investigation" }).click();

    await page.waitForURL(/\/cases\/CASE-/);
    await heading(page, "Browser test case");
    const timeline = page.getByRole("region", { name: "Timeline" });
    await page.getByRole("button", { name: "Start review" }).click();
    await expect(timeline.getByText("Under review", { exact: true })).toBeVisible();

    await timeline.getByLabel("Add a note").fill("Called the branch; <b>no answer</b> yet.");
    await timeline.getByRole("button", { name: "Add note" }).click();
    await expect(timeline.getByText("Called the branch; <b>no answer</b> yet.")).toBeVisible();
    await expect(timeline.getByLabel("Add a note")).toHaveValue("");

    const evidence = page.getByRole("region", { name: "Evidence" });
    await evidence.getByRole("button", { name: "Add evidence" }).click();
    await dialog.getByRole("button", { name: "Add evidence" }).click();
    await expect(dialog.getByText("Say where it comes from")).toBeVisible();
    await dialog.getByLabel("What does it show?").fill("Signed statement of the owner");
    await dialog.getByLabel("Source").fill("Branch office");
    await dialog.getByRole("button", { name: "Add evidence" }).click();
    await expect(evidence.getByText("Signed statement of the owner")).toBeVisible();

    const alerts = page.getByRole("region", { name: "Alerts in this case" });
    await alerts.getByRole("button", { name: "Link alerts" }).click();
    await dialog.getByRole("checkbox").first().check();
    await dialog.getByRole("button", { name: "Link alerts" }).click();
    await expect(alerts.locator("tbody tr")).toHaveCount(2);

    await page.getByLabel("Priority").selectOption("LOW");
    await expect(page.getByText("Case updated")).toBeVisible();
    await page.getByRole("button", { name: "Resolve" }).click();
    await dialog.getByRole("button", { name: "Resolve case" }).click();
    await expect(dialog.getByText("Write at least 5 characters")).toBeVisible();
    await dialog.getByLabel("Outcome and reason").fill("Explained by the owner.");
    await dialog.getByRole("button", { name: "Resolve case" }).click();
    await expect(page.getByText("Explained by the owner.").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Add evidence" })).toHaveCount(0);
    await expect(alerts.getByText("Resolved")).toHaveCount(2);

    await page.getByRole("button", { name: "Close case" }).click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Close case" }).click();
    await dialog.getByRole("button", { name: "Close case" }).click();
    await expect(page.getByRole("list", { name: "Progress" }).locator("[aria-current=step]")).toHaveText("Closed");
    await expect(page.getByRole("button", { name: "Take up again" })).toHaveCount(0);
  });

  test("reviews, resolves and reopens an alert without a case", async ({ page }) => {
    // The other end of the list, so that this test and the one above do not take the same alert.
    await page.goto("/alerts?unassigned=true&status=NEW&sort=oldest");
    await page.locator("tbody a").first().click();
    await page.getByRole("button", { name: "Mark reviewed" }).click();
    const handling = page.getByRole("region", { name: "Handling" });
    await expect(handling.getByText("Reviewed")).toBeVisible();
    await page.getByRole("button", { name: "Resolve", exact: true }).click();
    await page.getByLabel("Why is it settled?").fill("A genuine purchase.");
    await page.getByRole("button", { name: "Resolve alert" }).click();
    await expect(handling.getByText("A genuine purchase.")).toBeVisible();
    await page.getByRole("button", { name: "Reopen" }).click();
    await expect(handling.getByText("New")).toBeVisible();
    await page.getByRole("button", { name: "Link to case" }).click();
    await page.getByRole("dialog").getByRole("radio").first().check();
    await page.getByRole("dialog").getByRole("button", { name: "Link alert" }).click();
    await expect(handling.getByRole("link", { name: /CASE-/ })).toBeVisible();
  });

  test("sees no administration, neither in the menu nor by address", async ({ page }) => {
    await page.goto("/users");
    await expect(page.getByText("Your role does not include this page.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
    await page.goto("/audit");
    await expect(page.getByText("Your role does not include this page.")).toBeVisible();
    await page.goto("/rules");
    await expect(page.locator("tbody tr")).toHaveCount(10);
    await expect(page.getByRole("button", { name: /Adjust|Run risk engine/ })).toHaveCount(0);
    expect((await page.request.get("/api/v1/users")).status()).toBe(403);
    expect((await page.request.post("/api/v1/risk/runs")).status()).toBe(403);
  });
});

test.describe("auditor", () => {
  test.use({ storageState: state("auditor") });

  test("reads cases and the audit log but changes nothing", async ({ page }) => {
    await page.goto("/cases/CASE-0001");
    await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
    await expect(page.locator("main").getByRole("button")).toHaveCount(0);
    await expect(page.locator("main").getByRole("combobox")).toHaveCount(0);
    const answer = await page.request.post("/api/v1/investigations/CASE-0001/notes", { data: { text: "Not allowed" } });
    expect(answer.status()).toBe(403);

    await page.goto("/audit");
    await page.getByLabel("Event").selectOption("RISK_RUN");
    await expect(page.getByRole("table", { name: "Audit log" })).toContainText("Findings per rule");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: /Download report/ }).click();
    expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  });
});

test.describe("administrator", () => {
  test.use({ storageState: state("admin") });

  test("adds, changes and deactivates a user", async ({ page }) => {
    await page.goto("/users");
    await page.getByRole("button", { name: "Add user" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Full name").fill("Nora Newcomer");
    await dialog.getByLabel("E-mail").fill("admin@example.com");
    await dialog.getByLabel("First password").fill("short");
    await dialog.getByRole("button", { name: "Add user" }).click();
    await expect(dialog.getByText("Use at least 12 characters")).toBeVisible();
    await dialog.getByLabel("First password").fill("long-enough-password");
    await dialog.getByRole("button", { name: "Add user" }).click();
    await expect(dialog.getByRole("alert")).toContainText(/already/i);
    await dialog.getByLabel("E-mail").fill("nora@example.com");
    await dialog.getByRole("button", { name: "Add user" }).click();
    await expect(dialog).toHaveCount(0);

    const row = page.locator("tbody tr").filter({ hasText: "nora@example.com" });
    await row.getByRole("button", { name: /Actions/ }).click();
    await page.getByRole("menuitem", { name: "Change name or role" }).click();
    await dialog.getByLabel("Role").selectOption("AUDITOR");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(row).toContainText("Auditor");
    await row.getByRole("button", { name: /Actions/ }).click();
    await page.getByRole("menuitem", { name: "Deactivate" }).click();
    await dialog.getByRole("button", { name: "Deactivate" }).click();
    await expect(row).toContainText("Deactivated");
    await expect(page.locator("tbody tr").filter({ hasText: "admin@example.com" })).toContainText("You");
  });

  test("adjusts a rule and runs the risk engine", async ({ page }) => {
    await page.goto("/rules");
    const row = page.locator("tbody tr").filter({ hasText: "R04" });
    await row.getByRole("button", { name: "Adjust Large transaction" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Points").fill("-5");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("Enter a whole number from 0 to 100")).toBeVisible();
    await dialog.getByLabel("Points").fill("20");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(row.locator("td").nth(2)).toHaveText("20");
    await page.getByRole("button", { name: "Run risk engine" }).click();
    await dialog.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByText(/^Last run:/)).toBeVisible({ timeout: 25_000 });
  });
});
