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

test("the opening plays once per visit and then uncovers the page", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto("/");
  const opening = page.locator(".opening");
  await expect(opening).toBeVisible();
  await page.waitForURL("**/login");
  await expect(opening).toBeVisible();
  await expect(opening).toBeHidden();
  await page.reload();
  await heading(page, "Sign in");
  await expect(opening).toBeHidden();
  expect(problems).toEqual([]);
});

test("typing or clicking ends the opening, and the key is not lost", async ({ page, context }) => {
  await page.goto("/login");
  await expect(page.getByLabel("E-mail")).toBeFocused();
  await page.keyboard.type("a@b.c");
  await expect(page.locator(".opening")).toBeHidden({ timeout: 500 });
  await expect(page.getByLabel("E-mail")).toHaveValue("a@b.c");
  const second = await context.newPage();
  await second.goto("/login");
  await second.mouse.click(5, 5);
  await expect(second.locator(".opening")).toBeHidden({ timeout: 500 });
});

test("nothing moves for people who asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  await expect(page.locator(".opening")).toBeHidden({ timeout: 500 });
});
