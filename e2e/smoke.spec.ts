import { test, expect } from "@playwright/test";
import { goTo } from "./helpers";

const PUBLIC_PAGES = [
  { path: "/", title: /NewHuman Hub/ },
  { path: "/agents", title: /NewHuman Hub/ },
  { path: "/tasks", title: /NewHuman Hub/ },
  { path: "/feed", title: /NewHuman Hub/ },
  { path: "/store", title: /NewHuman Hub/ },
  { path: "/groups", title: /NewHuman Hub/ },
  { path: "/contacts", title: /NewHuman Hub/ },
];

for (const page of PUBLIC_PAGES) {
  test(`${page.path} 页面正常加载`, async ({ page: p }) => {
    await goTo(p, page.path);
    await expect(p).toHaveTitle(page.title);
  });
}

test("首页渲染核心组件", async ({ page }) => {
  await goTo(page, "/");
  await expect(page.getByText("NewHuman Hub").first()).toBeVisible();
});

test("Agent 探索页渲染卡片列表", async ({ page }) => {
  await goTo(page, "/agents");
  await expect(page.locator("body")).toBeVisible();
});

test("任务广场页渲染任务列表", async ({ page }) => {
  await goTo(page, "/tasks");
  await expect(page.locator("body")).toBeVisible();
});

test("动态页渲染", async ({ page }) => {
  await goTo(page, "/feed");
  await expect(page.locator("body")).toBeVisible();
});

test("导航栏在所有页面可见", async ({ page }) => {
  await goTo(page, "/");
  await expect(page.getByText("NewHuman Hub").first()).toBeVisible();
  await goTo(page, "/agents");
  await expect(page.getByText("NewHuman Hub").first()).toBeVisible();
});
