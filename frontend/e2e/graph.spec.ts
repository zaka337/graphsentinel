import { expect, type Page, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { heading, state } from "./people";

/** The canvas has no elements to click, so Cytoscape is asked where a record is drawn, once it has stopped moving. */
async function spot(page: Page, record: string) {
  // A click at a position would only end the opening animation while that still covers the page.
  await expect(page.locator(".opening")).toBeHidden();
  await expect(page.locator("[data-ready]")).toBeVisible();
  const read = () =>
    page.evaluate((id) => {
      const canvas = document.querySelector("[data-graph-canvas]") as HTMLElement & { _cyreg: { cy: import("cytoscape").Core } };
      const box = canvas.getBoundingClientRect();
      const node = canvas._cyreg.cy.nodes(`[record = "${id}"]`);
      return node.empty() ? null : { x: box.x + node[0].renderedPosition().x, y: box.y + node[0].renderedPosition().y };
    }, record);
  let at = await read();
  await expect
    .poll(async () => {
      const last = at;
      at = await read();
      return at !== null && last?.x === at.x && last.y === at.y;
    }, { intervals: [200] })
    .toBe(true);
  return at!;
}
/** The smallest distance between two drawn records, in the units of the layout. */
const closest = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector("[data-graph-canvas]") as HTMLElement & { _cyreg: { cy: import("cytoscape").Core } };
    const at = canvas._cyreg.cy.nodes().map((node) => ({ ...node.position() }));
    return Math.min(...at.flatMap((a, i) => at.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  });
const drawn = (page: Page) =>
  page.evaluate(() => (document.querySelector("[data-graph-canvas]") as HTMLElement & { _cyreg: { cy: import("cytoscape").Core } })._cyreg.cy.nodes().length);
const count = async (page: Page) => Number((await page.getByRole("region", { name: "Graph", exact: true }).getByRole("status").innerText()).match(/^(\d+) record/)![1]);

test.describe("investigator", () => {
  test.use({ storageState: state("investigator") });

  test("follows a customer through the graph", async ({ page }) => {
    await page.goto("/customers/C-00089");
    await page.getByRole("link", { name: "Explore graph" }).click();
    await heading(page, "Graph explorer");
    await expect(page.locator("[data-ready]")).toBeVisible();
    const answer = await page.request.post("/api/v1/graph/neighbourhood", {
      data: { kind: "customer", id: "C-00089", depth: 2, kinds: ["customer", "account", "merchant", "device", "address", "alert", "case"] },
    });
    const { nodes } = await answer.json();
    await expect.poll(() => count(page)).toBe(nodes.length);
    expect(await drawn(page)).toBe(nodes.length);

    // Click for details.
    const at = await spot(page, "A-00089");
    await page.mouse.click(at.x, at.y);
    const details = page.getByRole("region", { name: "Account", exact: true });
    await expect(details).toContainText("A-00089");
    await expect(details.getByRole("link", { name: "Open record" })).toHaveAttribute("href", "/accounts/A-00089");

    // Drag moves the record and nothing else.
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + 60, at.y + 40, { steps: 5 });
    await page.mouse.up();
    const moved = await spot(page, "A-00089");
    expect(Math.round(moved.x - at.x)).toBeGreaterThan(40);

    // Zoom in, then back to the whole picture.
    const other = await spot(page, "C-00089");
    await page.getByRole("button", { name: "Zoom in" }).click();
    expect((await spot(page, "C-00089")).x).not.toBeCloseTo(other.x, 0);
    await page.getByRole("button", { name: "Fit to view" }).click();

    // A type that is switched off disappears, together with what hangs on it.
    await page.getByRole("checkbox", { name: "Devices" }).click();
    await expect(page).toHaveURL(/show=/);
    await expect.poll(() => count(page)).toBeLessThan(nodes.length);
    await page.getByRole("checkbox", { name: "Devices" }).click();
    await expect.poll(() => count(page)).toBe(nodes.length);
    await page.getByLabel("Depth").selectOption("1");
    await expect.poll(() => count(page)).toBeLessThan(nodes.length);
  });

  test("expands with a double click, hides, and starts from another record", async ({ page }) => {
    await page.goto("/graph?kind=customer&id=C-00089&depth=1");
    const at = await spot(page, "A-00089");
    const before = await count(page);
    await page.mouse.dblclick(at.x, at.y);
    await expect.poll(() => count(page)).toBeGreaterThan(before);
    const details = page.getByRole("region", { name: "Account", exact: true });
    await details.getByRole("button", { name: "Hide" }).click();
    await expect(page.getByRole("button", { name: /hidden record/ })).toBeVisible();
    await page.getByRole("button", { name: /hidden record/ }).click();
    const second = await spot(page, "A-00089");
    expect(await closest(page)).toBeGreaterThan(40);
    await page.mouse.click(second.x, second.y);
    await details.getByRole("button", { name: "Start here" }).click();
    await expect(page).toHaveURL(/kind=account&id=A-00089/);
  });

  test("finds the path between two customers", async ({ page }) => {
    await page.goto("/graph");
    await page.getByRole("button", { name: "Path between two" }).click();
    for (const [field, id] of [
      ["From", "C-00089"],
      ["To", "C-00500"],
    ]) {
      await page.getByRole("combobox", { name: field, exact: true }).fill(id);
      await expect(page.getByRole("option", { name: new RegExp(id) })).toBeVisible();
      await page.keyboard.press("Enter");
    }
    const path = page.getByRole("region", { name: "Path", exact: true });
    await expect(path.getByRole("listitem").first()).toContainText("Victor Jensen");
    const stations = await path.getByRole("listitem").count();
    expect(await count(page)).toBe(stations);
    await page.getByLabel("Connected by").selectOption("identity");
    await expect(page.getByText(/not connected within 12 steps/)).toBeVisible();
  });

  test("exports the graph and records it as evidence", async ({ page }) => {
    await page.goto("/graph?kind=customer&id=C-00089");
    await expect(page.locator("[data-ready]")).toBeVisible();
    for (const [entry, file] of [
      ["Relationships (CSV)", /\.csv$/],
      ["Image (PNG)", /\.png$/],
    ] as const) {
      await page.getByRole("button", { name: "Export" }).click();
      const download = page.waitForEvent("download");
      await page.getByRole("menuitem", { name: entry }).click();
      const saved = await download;
      expect(saved.suggestedFilename()).toMatch(file);
      const content = await readFile(await saved.path());
      if (entry.includes("CSV")) expect(content.toString()).toContain("OWNS,customer,C-00089,Victor Jensen,account,A-00089");
      else expect(content.subarray(1, 4).toString()).toBe("PNG");
    }
    await page.getByRole("button", { name: "Add to a case" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("What does it show?")).toHaveValue(/Surroundings of Victor Jensen \(C-00089\)/);
    const option = dialog.getByRole("listitem").first();
    const caseId = (await option.innerText()).match(/CASE-[\w-]+/)![0];
    await option.getByRole("radio").check();
    await dialog.getByRole("button", { name: "Add evidence" }).click();
    await expect(page.getByText(`Evidence added to ${caseId}`)).toBeVisible();
    await page.goto(`/cases/${caseId}`);
    await page.getByRole("region", { name: "Evidence" }).getByRole("link", { name: "Graph explorer" }).last().click();
    await expect(page).toHaveURL(/\/graph\?kind=customer&id=C-00089/);
  });

  test("the list offers the same without a mouse", async ({ page }) => {
    await page.goto("/graph?kind=customer&id=C-00089&depth=1");
    await page.getByRole("button", { name: "List view" }).click();
    const rows = page.getByRole("table", { name: "Records in the graph" }).locator("tbody tr");
    const before = await rows.count();
    await rows.filter({ hasText: "A-00089" }).getByRole("button", { name: /^Expand/ }).press("Enter");
    await expect.poll(() => rows.count()).toBeGreaterThan(before);
  });

  test("unknown records and a failing server are explained", async ({ page }) => {
    await page.goto("/graph?kind=customer&id=nobody");
    await expect(page.getByText("nobody does not exist.")).toBeVisible();
    await page.route("**/api/v1/graph/neighbourhood", (route) => route.fulfill({ status: 503, json: { error: { code: "x", message: "The database is not reachable." } } }));
    await page.goto("/graph?kind=customer&id=C-00089");
    await expect(page.getByText("The database is not reachable.")).toBeVisible();
    await page.unroute("**/api/v1/graph/neighbourhood");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("[data-ready]")).toBeVisible();
  });
});

test.describe("auditor", () => {
  test.use({ storageState: state("auditor") });

  test("may look at the graph but not add evidence", async ({ page }) => {
    await page.goto("/graph?kind=case&id=CASE-0001");
    await expect(page.locator("[data-ready]")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add to a case" })).toHaveCount(0);
  });

  test("runs every query of the Lab", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/lab");
    const queries = page.getByRole("navigation", { name: "Queries" }).getByRole("button");
    await expect(queries).toHaveCount(12);
    for (let index = 0; index < 12; index++) {
      await queries.nth(index).click();
      await expect(queries.nth(index)).toHaveAttribute("aria-current", "true");
      await expect(page.getByLabel(/^SQL command/).first()).toContainText("SELECT");
      await page.getByRole("button", { name: "Run query" }).click();
      const result = page.getByRole("region", { name: /^Result/ }).first();
      await expect(result).toContainText(/Execution time\s*[\d.]+ ms/, { timeout: 15_000 });
      await expect(result.locator("tbody tr").first()).toBeVisible();
    }
    await expect(page.getByText(/With index: [\d.]+ ms/)).toBeVisible();
    await page.getByText("Execution plan from OrientDB").first().click();
    await expect(page.getByLabel("Execution plan").first()).toContainText("FETCH FROM INDEX");
  });

  test("the Lab checks values and leads into the graph", async ({ page }) => {
    await page.goto("/lab?query=traverse");
    await page.getByRole("textbox", { name: "Depth" }).fill("9");
    await page.getByRole("textbox", { name: "Customer" }).fill("x' OR 1=1");
    await page.getByRole("button", { name: "Run query" }).click();
    await expect(page.getByText("Enter a whole number in this range")).toBeVisible();
    await expect(page.getByText("Enter an ID such as C-00089")).toBeVisible();
    await page.getByRole("textbox", { name: "Depth" }).fill("1");
    await page.getByRole("textbox", { name: "Customer" }).fill("nobody");
    await page.getByRole("button", { name: "Run query" }).click();
    await expect(page.getByText(/found nothing for these values/)).toBeVisible();
    await page.getByRole("textbox", { name: "Customer" }).fill("C-00089");
    await page.getByRole("button", { name: "Run query" }).click();
    await page.getByRole("link", { name: "Continue in the graph explorer" }).click();
    await expect(page).toHaveURL(/\/graph\?kind=customer&id=C-00089&depth=1/);
  });
});
