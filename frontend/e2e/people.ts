import { expect, type Page } from "@playwright/test";

/** Opens only the temporary database that backend/tests/browser_server.py builds. */
export const PASSWORD = "correct-horse-battery";
export const state = (role: "admin" | "investigator" | "auditor") => `test-results/state/${role}.json`;

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export const heading = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
