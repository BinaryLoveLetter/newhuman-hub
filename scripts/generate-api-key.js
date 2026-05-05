const crypto = require("crypto");

function generateApiKey(permission: "readonly" | "admin"): string {
  const prefix = permission === "admin" ? "ah_ad_" : "ah_ro_";
  const key = crypto.randomBytes(32).toString("hex");
  return prefix + key;
}

const permission = process.argv[2];
const count = parseInt(process.argv[3] || "1", 10);

if (!permission || !["readonly", "admin"].includes(permission)) {
  console.log("用法: npm run generate-api-key -- <readonly|admin> [数量]");
  console.log("");
  console.log("示例:");
  console.log("  npm run generate-api-key -- readonly       # 生成 1 个只读 Key");
  console.log("  npm run generate-api-key -- admin 2        # 生成 2 个管理 Key");
  process.exit(1);
}

console.log(`\n生成 ${count} 个 ${permission} API Key:\n`);

for (let i = 0; i < count; i++) {
  const key = generateApiKey(permission as "readonly" | "admin");
  console.log(`  ${key}`);
}

console.log(`\n将以下内容添加到 .env.local 的 HUB_API_KEYS 变量中：\n`);
console.log(`  HUB_API_KEYS=${permission}:<生成的Key>\n`);
console.log(`多个 Key 用逗号分隔：\n`);
console.log(`  HUB_API_KEYS=readonly:ah_ro_xxx,admin:ah_ad_yyy\n`);
