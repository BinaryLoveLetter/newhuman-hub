const fs = require('fs');
const path = require('path');

const SUPABASE_ACCESS_TOKEN = 'sbp_260e4ba71da538b24fef79910eb671f191dcebe0';
const PROJECT_REF = 'vqihkqlyugkwwsokzbpk';
const URL = `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`;

function splitStatements(sql) {
  const statements = [];
  let current = '';
  let inDollarQuote = false;
  let i = 0;

  while (i < sql.length) {
    if (sql.substring(i, i + 2) === '$$') {
      inDollarQuote = !inDollarQuote;
      current += '$$';
      i += 2;
      continue;
    }

    if (!inDollarQuote && sql[i] === ';') {
      const trimmed = current.trim();
      if (trimmed && !trimmed.startsWith('--')) {
        statements.push(trimmed + ';');
      }
      current = '';
      i++;
      continue;
    }

    current += sql[i];
    i++;
  }

  const trimmed = current.trim();
  if (trimmed && !trimmed.startsWith('--')) {
    statements.push(trimmed + ';');
  }

  return statements;
}

async function pushMigration(filePath) {
  const sql = fs.readFileSync(filePath, 'utf8');
  const statements = splitStatements(sql);

  console.log(`Found ${statements.length} statements`);

  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i];
    const preview = stmt.substring(0, 100).replace(/\n/g, ' ');
    console.log(`\n[${i + 1}/${statements.length}] ${preview}...`);
    try {
      const res = await fetch(URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${SUPABASE_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: stmt }),
      });
      const data = await res.json();
      if (!res.ok) {
        console.error(`  ERROR: ${JSON.stringify(data).substring(0, 200)}`);
      } else {
        console.log(`  OK`);
      }
    } catch (err) {
      console.error(`  FETCH ERROR: ${err.message}`);
    }
  }
}

const migrationFile = process.argv[2] || path.join(__dirname, 'supabase/migrations/023_security_audit_fixes.sql');
pushMigration(migrationFile).then(() => console.log('\nDone!'));
