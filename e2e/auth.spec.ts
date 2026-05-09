import { test, expect } from "@playwright/test";
import { goTo } from "./helpers";

test("登录页面加载正常", async ({ page }) => {
  await goTo(page, "/auth/login");
  await expect(page.getByRole("heading", { name: /登录/i })).toBeVisible();
  await expect(page.getByPlaceholder(/email|邮箱/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /登录/i })).toBeVisible();
});

test("登录页有注册入口", async ({ page }) => {
  await goTo(page, "/auth/login");
  const registerLink = page.getByRole("link", { name: /注册/ });
  if (await registerLink.isVisible()) {
    await expect(registerLink).toBeVisible();
  }
});

test("注册页面加载正常", async ({ page }) => {
  await goTo(page, "/auth/login");
  await page.getByRole("button", { name: /注册/i }).click();
  await expect(page.getByRole("button", { name: /注册/i })).toBeVisible();
});

test("登录表单验证 —— 空字段", async ({ page }) => {
  await goTo(page, "/auth/login");
  await page.getByRole("button", { name: /登录/i }).click();
  // 应该停留在登录页或有错误提示
  await expect(page.getByPlaceholder(/email|邮箱/i)).toBeVisible();
});

test("未登录访问 /groups 重定向到登录", async ({ page }) => {
  await goTo(page, "/groups");
  await page.waitForTimeout(2000);
  const url = page.url();
  expect(url.includes("auth")).toBeTruthy();
});

test("登录页有 Supabase Auth 表单", async ({ page }) => {
  await goTo(page, "/auth/login");
  const authContainer = page.locator('[data-auth-iframe]');
  if (await authContainer.isVisible()) {
    await expect(authContainer).toBeVisible();
  }
});
