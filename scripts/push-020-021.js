const projectRef = "vqihkqlyugkwwsokzbpk";
const accessToken = "sbp_260e4ba71da538b24fef79910eb671f191dcebe0";

const fs = require("fs");
const path = require("path");

const rootDir = path.join(__dirname, "..");

async function pushMigration(filePath, name) {
  const sql = fs.readFileSync(filePath, "utf8");
  const body = JSON.stringify({ query: sql });

  try {
    const response = await fetch(
      `https://api.supabase.com/v1/projects/${projectRef}/database/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body,
      }
    );

    const result = await response.text();
    if (response.ok) {
      console.log(`✅ ${name} 推送成功`);
      console.log(result.slice(0, 200));
    } else {
      console.log(`❌ ${name} 推送失败 (${response.status})`);
      console.log(result.slice(0, 500));
    }
  } catch (e) {
    console.log(`❌ ${name} 推送异常: ${e.message}`);
  }
}

async function main() {
  await pushMigration(
    path.join(rootDir, "supabase/migrations/020_unread_count.sql"),
    "020_unread_count.sql"
  );
  await pushMigration(
    path.join(rootDir, "supabase/migrations/021_content_moderation.sql"),
    "021_content_moderation.sql"
  );
}

main();
