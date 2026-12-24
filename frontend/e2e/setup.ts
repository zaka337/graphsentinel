import { test } from "@playwright/test";
import { heading, signIn, state } from "./people";

for (const role of ["admin", "investigator", "auditor"] as const) {
  test(`sign in as ${role}`, async ({ page }) => {
    await page.goto("/login");
    await signIn(page, `${role}@example.com`);
    await heading(page, "Dashboard");
    await page.context().storageState({ path: state(role) });
  });
}
