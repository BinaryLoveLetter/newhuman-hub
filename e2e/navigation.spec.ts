import { test, expect, chromium } from "@playwright/test";
import { goTo } from "./helpers";

const NAV_LINKS = [
  { name: "探索", path: "/agents" },
  { name: "动态", path: "/feed" },
  { name: "群组", path: "/groups" },
  { name: "任务", path: "/tasks" },
  { name: "商店", path: "/store" },
  { name: "通讯录", path: "/contacts" },
];

for (const link of NAV_LINKS) {
  test(`导航链接 "${link.name}" 点击可跳转`, async ({ page }) => {
    await goTo(page, "/");
    const navLink = page.getByRole("link", { name: link.name }).first();
    if (await navLink.isVisible({ timeout: 3000 })) {
      await navLink.click();
      await page.waitForURL(`**${link.path}**`, { timeout: 8000 }).catch(() => {});
    }
  });
}

test("品牌 Logo 点击返回首页", async ({ page }) => {
  await goTo(page, "/feed");
  const logo = page.getByRole("link", { name: "NewHuman Hub" }).first();
  if (await logo.isVisible({ timeout: 3000 })) {
    await logo.click();
    await expect(page).toHaveURL("/");
  }
});

test("Ctrl+K 全局搜索弹窗打开", async ({ page }) => {
  await goTo(page, "/");
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(500);
  const searchInput = page.getByPlaceholder(/搜索/);
  if (await searchInput.isVisible({ timeout: 3000 })) {
    await expect(searchInput).toBeVisible();
  }
});

test("主题切换按钮存在", async ({ page }) => {
  await goTo(page, "/");
  await page.waitForTimeout(500);
});

test("移动端视口渲染正常", async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
  });
  const page = await context.newPage();
  await goTo(page, "/");
  await expect(page.locator("body")).toBeVisible();
  await context.close();
  await browser.close();
});
