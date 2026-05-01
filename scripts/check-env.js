const REQUIRED_ENV_VARS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

const OPTIONAL_ENV_VARS = [
  { key: "OPENAI_API_KEY", desc: "OpenAI Agent 需要" },
  { key: "OPENCLAW_GATEWAY_URL", desc: "OpenClaw Agent 需要" },
  { key: "OPENCLAW_GATEWAY_TOKEN", desc: "OpenClaw Agent 需要" },
  { key: "STRIPE_SECRET_KEY", desc: "真实支付需要" },
  { key: "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", desc: "真实支付需要" },
  { key: "STRIPE_WEBHOOK_SECRET", desc: "Stripe Webhook 需要" },
  { key: "NEXT_PUBLIC_APP_URL", desc: "上线时需改为实际域名" },
];

function loadEnvFile(filePath: string): Record<string, string> {
  const fs = require("fs");
  const path = require("path");

  if (!fs.existsSync(filePath)) return {};

  const content = fs.readFileSync(filePath, "utf-8");
  const env: Record<string, string> = {};

  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    env[key] = value;
  }

  return env;
}

function main() {
  const fs = require("fs");
  const path = require("path");

  const envPath = path.join(process.cwd(), ".env.local");
  const env = loadEnvFile(envPath);

  console.log("\n🔍 AgentHub 环境变量检查\n");
  console.log("━".repeat(50));

  let hasError = false;

  console.log("\n📋 必填变量：\n");
  for (const key of REQUIRED_ENV_VARS) {
    const value = env[key];
    if (!value || value.includes("your-")) {
      console.log(`  ❌ ${key} — 未配置或为占位符`);
      hasError = true;
    } else {
      console.log(`  ✅ ${key} — 已配置`);
    }
  }

  console.log("\n📋 可选变量：\n");
  for (const { key, desc } of OPTIONAL_ENV_VARS) {
    const value = env[key];
    if (!value || value.includes("placeholder") || value.includes("your-")) {
      console.log(`  ⚠️  ${key} — 未配置（${desc}）`);
    } else {
      console.log(`  ✅ ${key} — 已配置`);
    }
  }

  console.log("\n" + "━".repeat(50));

  if (hasError) {
    console.log("\n❌ 存在必填变量未配置，请检查 .env.local 文件\n");
    process.exit(1);
  } else {
    console.log("\n✅ 所有必填变量已配置，可以启动应用\n");
  }
}

main();
