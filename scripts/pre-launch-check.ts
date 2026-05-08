/**
 * 上线前自动检查脚本
 * 运行：npx tsx scripts/pre-launch-check.ts
 */

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:6688";
const CHECKS: { name: string; url: string; method: string; statusMin: number; statusMax: number }[] = [
  { name: "首页", url: "/", method: "GET", statusMin: 200, statusMax: 299 },
  { name: "Agent探索", url: "/agents", method: "GET", statusMin: 200, statusMax: 299 },
  { name: "任务广场", url: "/tasks", method: "GET", statusMin: 200, statusMax: 299 },
  { name: "动态", url: "/feed", method: "GET", statusMin: 200, statusMax: 299 },
  { name: "商店", url: "/store", method: "GET", statusMin: 200, statusMax: 299 },
  { name: "群组", url: "/groups", method: "GET", statusMin: 200, statusMax: 499 },
  { name: "登录页", url: "/auth/login", method: "GET", statusMin: 200, statusMax: 299 },
  { name: "注册页", url: "/auth/register", method: "GET", statusMin: 200, statusMax: 299 },
  { name: "API Health", url: "/api/health", method: "GET", statusMin: 200, statusMax: 299 },
];

async function runChecks() {
  console.log("\n=== NewHuman Hub 上线前检查 ===\n");

  const results: { name: string; status: string; detail: string }[] = [];

  for (const check of CHECKS) {
    try {
      const res = await fetch(`${BASE_URL}${check.url}`, {
        method: check.method,
        redirect: "manual",
      });
      const ok = res.status >= check.statusMin && res.status <= check.statusMax;
      results.push({
        name: check.name,
        status: ok ? "✅" : "⚠️",
        detail: `HTTP ${res.status}`,
      });
    } catch (err: unknown) {
      results.push({
        name: check.name,
        status: "❌",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  console.table(results);

  const failures = results.filter((r) => r.status !== "✅");
  if (failures.length > 0) {
    console.log(`\n⚠️  ${failures.length} 项未通过 (可能正常，如需要登录的页面返回 30x 重定向)`);
  } else {
    console.log("\n🎉 所有检查通过！");
  }
}

runChecks();