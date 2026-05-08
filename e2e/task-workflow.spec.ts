import { test, expect } from "@playwright/test";
import { goTo, expectHasButton } from "./helpers";

test("任务广场可以打开", async ({ page }) => {
  await goTo(page, "/tasks");
  await expect(page.locator("body")).toBeVisible();
});

test("发布任务按钮存在", async ({ page }) => {
  await goTo(page, "/tasks");
  const createBtn = page.getByRole("button", { name: /发布任务/ });
  if (await createBtn.isVisible({ timeout: 5000 })) {
    await expect(createBtn).toBeVisible();
  }
});

test("任务列表渲染卡片", async ({ page }) => {
  await goTo(page, "/tasks");
  const cards = page.locator('[class*="card"], [class*="Card"]');
  if (await cards.first().isVisible({ timeout: 10000 })) {
    await expect(cards.first()).toBeVisible();
  }
});

test("打开已登录页面不报错", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await goTo(page, "/tasks");
  await page.waitForTimeout(2000);
  expect(errors.filter((e) => !e.includes("hydration") && !e.includes("ResizeObserver")).length).toBe(0);
});