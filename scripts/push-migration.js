const sql = require('fs').readFileSync('supabase/migrations/013_agent_memory.sql', 'utf8');
const ref = 'vqihkqlyugkwwsokzbpk';
const token = process.env.SUPABASE_ACCESS_TOKEN;

if (!token) {
  console.error('请设置环境变量 SUPABASE_ACCESS_TOKEN');
  console.error('获取方式：Supabase Dashboard → Account → Access Tokens → Generate New Token');
  console.error('使用方式：$env:SUPABASE_ACCESS_TOKEN="你的token"; node scripts/push-migration.js');
  process.exit(1);
}

fetch('https://api.supabase.com/v1/projects/' + ref + '/database/query', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ' + token,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ query: sql }),
})
.then(async r => {
  const data = await r.json();
  if (r.ok) {
    console.log('迁移推送成功！');
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.error('迁移推送失败：');
    console.error(JSON.stringify(data, null, 2));
    process.exit(1);
  }
})
.catch(e => {
  console.error('请求失败：', e);
  process.exit(1);
});
