import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { state } from "./people";

/** One of each record page, taken from the lists themselves. */
async function everyPage(page: Page, role: string): Promise<string[]> {
  const first = async (list: string, key: string, path: string) => {
    const { items } = await (await page.request.get(`/api/v1/${list}?pageSize=1`)).json();
    return `${path}/${items[0][key]}`;
  };
  return [
    "/",
    "/alerts",
    await first("alerts", "alertId", "/alerts"),
    "/cases",
    await first("investigations", "caseId", "/cases"),
    "/graph",
    "/graph?kind=customer&id=C-00089&depth=1",
    "/customers",
    "/customers/C-00089",
    "/accounts",
    "/accounts/A-00089",
    "/transactions",
    await first("transactions", "transactionId", "/transactions"),
    "/lab",
    "/benchmarks",
    "/rules",
    "/profile",
    ...(role === "investigator" ? [] : ["/audit"]),
    ...(role === "admin" ? ["/users"] : []),
  ];
}

const settled = async (page: Page) => {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
};

for (const [role, theme, width] of [
  ["admin", "dark", 1440],
  ["admin", "light", 390],
  ["investigator", "light", 1440],
  ["auditor", "dark", 390],
] as const) {
  test(`every page is accessible and fits: ${role}, ${theme}, ${width} px`, async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext({ storageState: state(role), viewport: { width, height: 900 }, baseURL: "http://localhost:3010" });
    await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await context.addInitScript(() => sessionStorage.setItem("opening", "played"));
    const page = await context.newPage();
    const problems: string[] = [];
    let at = "";
    page.on("console", (message) => message.type() === "error" && problems.push(`${at}: console: ${message.text()}`));
    page.on("pageerror", (error) => problems.push(`${at}: ${error.message}`));
    for (at of await everyPage(page, role)) {
      await page.goto(at);
      await settled(page);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (wide > 0) problems.push(`${at}: ${wide} px too wide`);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      for (const item of violations) problems.push(`${at}: ${item.id} (${item.nodes.length}): ${item.nodes[0].target} ${item.nodes[0].failureSummary?.split("\n")[1]}`);
    }
    await context.close();
    expect(problems).toEqual([]);
  });
}
