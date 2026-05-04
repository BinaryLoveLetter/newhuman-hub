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
  body: JSON.stringify({ query: "SELECT tablename FROM pg_tables WHERE schemaname='public' AND (tablename LIKE 'agent_mem%' OR tablename LIKE 'agent_know%') ORDER BY tablename;" }),
})
.then(r => r.json())
.then(d => console.log(JSON.stringify(d, null, 2)))
.catch(e => console.error(e));
