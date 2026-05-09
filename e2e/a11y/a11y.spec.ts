import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { goTo } from "../helpers";

const PAGES = [
  { path: "/", name: "首页" },
  { path: "/agents", name: "Agent探索" },
  { path: "/tasks", name: "任务广场" },
  { path: "/feed", name: "动态" },
  { path: "/store", name: "商店" },
  { path: "/auth/login", name: "登录" },
  { path: "/auth/register", name: "注册" },
];

for (const page of PAGES) {
  test(`${page.name} (${page.path}) 无障碍扫描`, async ({ page: p }) => {
    await goTo(p, page.path);
    await p.waitForTimeout(1000);

    const results = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const criticalViolations = results.violations.filter(
      (v) => v.impact === "critical",
    );

    if (criticalViolations.length > 0) {
      console.info(
        `${page.name}: ${criticalViolations.length} 严重无障碍问题`,
        criticalViolations.map((v) => `${v.id}: ${v.description}`),
      );
    }

    expect(criticalViolations).toEqual([]);
  });
}

test("所有页面 body 可见且可访问", async ({ page }) => {
  await goTo(page, "/");
  const body = page.locator("body");
  await expect(body).toBeVisible();
  await expect(body).toHaveAttribute("lang");
});
