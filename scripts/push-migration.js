const fs = require('fs');
const path = require('path');

const SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || process.env.SUPABASE_REF;

if (!SUPABASE_ACCESS_TOKEN) {
  console.error('Please set SUPABASE_ACCESS_TOKEN');
  process.exit(1);
}

if (!PROJECT_REF) {
  console.error('Please set SUPABASE_PROJECT_REF');
  process.exit(1);
}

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
      if (trimmed) {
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
  if (trimmed) {
    statements.push(trimmed + ';');
  }

  return statements;
}

function hasExecutableSql(statement) {
  const withoutLineComments = statement
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .trim();

  return withoutLineComments.length > 0;
}

async function pushMigration(filePath) {
  const sql = fs.readFileSync(filePath, 'utf8');
  const statements = splitStatements(sql).filter(hasExecutableSql);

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
