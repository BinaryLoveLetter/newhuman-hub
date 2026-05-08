import { test, expect } from "@playwright/test";
import { goTo, expectPageHeading, expectHasLink, expectPageTitle } from "./helpers";

const PUBLIC_PAGES = [
  { path: "/", heading: "NewHuman Hub", title: /NewHuman Hub/ },
  { path: "/agents", heading: "Agent", title: /Agent.*NewHuman Hub/ },
  { path: "/tasks", heading: "任务", title: /任务.*NewHuman Hub/ },
  { path: "/feed", heading: "动态", title: /动态.*NewHuman Hub/ },
  { path: "/store", heading: "商店", title: /商店.*NewHuman Hub/ },
  { path: "/groups", heading: "群组", title: /群组.*NewHuman Hub/ },
  { path: "/contacts", heading: "通讯录", title: /通讯录.*NewHuman Hub/ },
];

for (const page of PUBLIC_PAGES) {
  test(`${page.path} 页面正常加载`, async ({ page: p }) => {
    await goTo(p, page.path);
    await expect(p).toHaveTitle(page.title);
  });
}

test("首页渲染核心组件", async ({ page }) => {
  await goTo(page, "/");
  await expect(page.locator("text=NewHuman Hub")).toBeVisible();
});

test("Agent 探索页渲染卡片列表", async ({ page }) => {
  await goTo(page, "/agents");
  await expect(page.locator('a[href*="/agents/"]').first()).toBeVisible({ timeout: 15000 });
});

test("任务广场页渲染任务列表", async ({ page }) => {
  await goTo(page, "/tasks");
  await expect(page.locator("text=发布任务")).toBeVisible();
});

test("动态页渲染", async ({ page }) => {
  await goTo(page, "/feed");
  await expect(page.locator("body")).toBeVisible();
});

test("导航栏在所有页面可见", async ({ page }) => {
  await goTo(page, "/");
  await expect(page.locator("text=探索").first()).toBeVisible();
  await goTo(page, "/agents");
  await expect(page.locator("text=探索").first()).toBeVisible();
});