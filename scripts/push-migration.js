const fs = require('fs');
const https = require('https');

const file = process.argv[2] || '014_chat_multimodal.sql';
const sql = fs.readFileSync(`supabase/migrations/${file}`, 'utf8');
const body = JSON.stringify({ query: sql });

const options = {
  hostname: 'api.supabase.com',
  path: '/v1/projects/vqihkqlyugkwwsokzbpk/database/query',
  method: 'POST',
  headers: {
    'Authorization': 'Bearer sbp_260e4ba71da538b24fef79910eb671f191dcebe0',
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
