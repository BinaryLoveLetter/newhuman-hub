const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

function check(label, fn) {
  try {
    const result = fn();
    if (result === true) {
      console.log(`  ✅ ${label}`);
      return true;
    } else {
      console.log(`  ❌ ${label} — ${result}`);
      return false;
    }
  } catch (err) {
    console.log(`  ❌ ${label} — ${err.message}`);
    return false;
  }
}

function main() {
  console.log("\n🚀 AgentHub 部署前检查\n");
  console.log("━".repeat(50));

  let allPassed = true;

  console.log("\n📁 文件检查：\n");
  allPassed = check(".env.local 文件", () => {
    return fs.existsSync(path.join(process.cwd(), ".env.local")) || "文件不存在，请复制 .env.local.example";
  }) && allPassed;

  allPassed = check("next.config.ts", () => {
    return fs.existsSync(path.join(process.cwd(), "next.config.ts")) || "文件不存在";
  }) && allPassed;

  allPassed = check("Dockerfile", () => {
    return fs.existsSync(path.join(process.cwd(), "Dockerfile")) || "文件不存在";
  }) && allPassed;

  console.log("\n📦 依赖检查：\n");
  allPassed = check("node_modules 存在", () => {
    return fs.existsSync(path.join(process.cwd(), "node_modules")) || "请运行 npm install";
  }) && allPassed;

  console.log("\n🔧 构建检查：\n");
  allPassed = check("TypeScript 编译", () => {
    try {
      execSync("npx tsc --noEmit", { stdio: "pipe", cwd: process.cwd() });
      return true;
    } catch (err) {
      return "TypeScript 编译有错误";
    }
  }) && allPassed;

  console.log("\n🔍 环境变量检查：\n");
  allPassed = check("必填环境变量", () => {
    const envPath = path.join(process.cwd(), ".env.local");
    if (!fs.existsSync(envPath)) return ".env.local 不存在";

    const content = fs.readFileSync(envPath, "utf-8");
    const required = [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
    ];

    for (const key of required) {
      const regex = new RegExp(`^${key}=(?!your-|\\s*$)`, "m");
      if (!regex.test(content)) {
        return `${key} 未配置或为占位符`;
      }
    }
    return true;
  }) && allPassed;

  console.log("\n" + "━".repeat(50));

  if (allPassed) {
    console.log("\n✅ 所有检查通过，可以部署！\n");
    console.log("部署方式：");
    console.log("  • Vercel: npx vercel --prod");
    console.log("  • Docker: docker compose up -d\n");
  } else {
    console.log("\n❌ 存在未通过的检查，请修复后再部署\n");
    process.exit(1);
  }
}

main();
