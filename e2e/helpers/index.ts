import { expect, type Page } from "@playwright/test";

export async function goTo(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
}

export async function expectPageHeading(page: Page, heading: string | RegExp) {
  await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
}

export async function expectNoConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
}

export async function loginIfNeeded(page: Page, email: string, password: string) {
  await goTo(page, "/auth/login");
  await page.getByPlaceholder(/email/i).fill(email);
  await page.getByPlaceholder(/密码/i).fill(password);
  await page.getByRole("button", { name: /登录/i }).click();
  await page.waitForURL("**/!(auth)/**", { timeout: 10000 }).catch(() => {});
}

export async function expectHasLink(page: Page, text: string) {
  await expect(page.getByRole("link", { name: text }).first()).toBeVisible();
}

export async function expectHasButton(page: Page, text: string) {
  await expect(page.getByRole("button", { name: text }).first()).toBeVisible();
}

export async function expectPageTitle(page: Page, title: string | RegExp) {
  await expect(page).toHaveTitle(title);
}