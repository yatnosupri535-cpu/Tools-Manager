import 'dotenv/config';
import postgres from 'postgres';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const sql = postgres(url);
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

// ponytail: naive runner, no applied-migrations tracking. All files use
// `create table if not exists`, so re-running is idempotent. Add a
// migrations ledger table when the schema grows non-idempotent migrations.
for (const f of files) {
  const content = await readFile(join(dir, f), 'utf8');
  console.log('applying', f);
  await sql.unsafe(content);
}

await sql.end();
console.log('migrations done');
