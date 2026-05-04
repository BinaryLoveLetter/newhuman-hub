const sql = require('fs').readFileSync('supabase/migrations/014_chat_multimodal.sql', 'utf8');
const ref = process.env.SUPABASE_PROJECT_REF || process.env.SUPABASE_REF;
if (!ref) {
  console.error('请设置 SUPABASE_PROJECT_REF 环境变量');
  process.exit(1);
}
const token = process.env.SUPABASE_ACCESS_TOKEN;

if (!token) {
  console.error('请设置 SUPABASE_ACCESS_TOKEN');
  process.exit(1);
}

fetch('https://api.supabase.com/v1/projects/' + ref + '/database/query', {
  method: 'POST',
  headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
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
.catch(e => { console.error('请求失败：', e); process.exit(1); });
