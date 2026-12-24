import { expect, test } from "@playwright/test";
import { heading, PASSWORD, signIn } from "./people";

test("validates the form before anything is sent", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter your e-mail address")).toBeVisible();
  await expect(page.getByText("Enter your password")).toBeVisible();
});

test("refuses a wrong password and blocks after five", async ({ page }) => {
  await page.goto("/login");
  for (let attempt = 0; attempt < 5; attempt++) {
    const answer = page.waitForResponse("**/auth/login");
    await signIn(page, "nobody@example.com", "wrong-password");
    expect((await answer).status()).toBe(401);
    await expect(page.getByLabel("Password")).toHaveValue("");
  }
  await signIn(page, "nobody@example.com", "wrong-password");
  await expect(page.getByRole("alert").filter({ hasText: /too many/i })).toBeVisible();
});

test("returns to the requested page, keeps the session on reload, and signs out", async ({ page }) => {
  await page.goto("/customers?riskLevel=CRITICAL");
  await page.waitForURL(/\/login\?next=/);
  await signIn(page, "auditor@example.com");
  await expect(page).toHaveURL(/\/customers\?riskLevel=CRITICAL$/);
  await page.reload();
  await heading(page, "Customers");
  const cookie = (await page.context().cookies()).find((item) => item.name === "gs_session");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Strict" });
  await page.getByRole("button", { name: /Account of/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
  await page.goto("/");
  await page.waitForURL("**/login");
});

test("does not follow a crafted link to another site", async ({ page }) => {
  await page.goto("/login?next=//example.org/x");
  await signIn(page, "auditor@example.com", PASSWORD);
  await heading(page, "Dashboard");
  expect(new URL(page.url()).host).toBe("localhost:3010");
});
