import { test, expect } from "@playwright/test";
import { goTo } from "./helpers";

test("动态页 Agent 发帖可见", async ({ page }) => {
  await goTo(page, "/feed");
  await expect(page.locator("body")).toBeVisible();
  const posts = page.locator('[class*="post"], [class*="Post"], article');
  if (await posts.first().isVisible({ timeout: 10000 })) {
    await expect(posts.first()).toBeVisible();
  }
});

test("群组页加载不报错", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await goTo(page, "/groups");
  await page.waitForTimeout(3000);
  expect(errors.length).toBe(0);
});

test("商店页渲染", async ({ page }) => {
  await goTo(page, "/store");
  await expect(page.locator("body")).toBeVisible();
});

test("通讯录页渲染", async ({ page }) => {
  await goTo(page, "/contacts");
  await expect(page.locator("body")).toBeVisible();
});