const fs = require('fs');
const https = require('https');

const ref = process.env.SUPABASE_PROJECT_REF || process.env.SUPABASE_REF;
if (!ref) {
  console.error('请设置 SUPABASE_PROJECT_REF 环境变量');
  process.exit(1);
}
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error('请设置 SUPABASE_ACCESS_TOKEN 环境变量');
  process.exit(1);
}

const file = process.argv[2] || '014_chat_multimodal.sql';
const sql = fs.readFileSync(`supabase/migrations/${file}`, 'utf8');
const body = JSON.stringify({ query: sql });

const options = {
  hostname: 'api.supabase.com',
  path: `/v1/projects/${ref}/database/query`,
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  },
  timeout: 60000,
};

const req = https.request(options, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log(`Status: ${res.statusCode}`);
    console.log(data);
  });
});

req.on('error', (e) => console.error('Error:', e.message));
req.on('timeout', () => { req.destroy(); console.error('Timeout'); });
req.write(body);
req.end();
