require('dotenv').config({ path: '.env' });
const postgres = require('postgres');
const fs = require('fs');
const path = require('path');

const sql = postgres(process.env.DATABASE_URL, { max: 1 });

async function applyFile(rel) {
  const full = path.join(__dirname, '..', 'database', 'drizzle', rel);
  const body = fs.readFileSync(full, 'utf8');
  console.log('Applying', rel);
  await sql.unsafe(body);
  console.log('OK', rel);
}

(async () => {
  await sql`UPDATE product_variants SET mpn = 'GTB-RC-2026-LFC' WHERE id = 'e8d5e227-a5c6-444d-9817-e92593f066d2'`;
  await sql`UPDATE product_variants SET mpn = 'BM-CITY-500-IN-LFC' WHERE sku = 'BM-CITY-500-LFC'`;
  await sql`UPDATE product_variants SET mpn = 'CC-HONEY-40-LFC' WHERE sku = 'CC-HB-40-LFC'`;
  await sql`UPDATE product_variants SET mpn = 'CT-FAMILY-QUEST-LFC' WHERE sku = 'CT-FQ-001-LFC'`;
  console.log('MPNs set via SQL');

  const present = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema='public' AND table_name IN ('search_rules','search_sync_queue')`;
  const have = new Set(present.map((r) => r.table_name));
  if (!have.has('search_rules')) await applyFile('0032_search_platform.sql');
  if (!have.has('search_sync_queue')) await applyFile('0033_search_sync_queue.sql');

  const check = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema='public' AND table_name IN ('search_rules','search_sync_queue')`;
  console.log('tables now:', check.map((r) => r.table_name));

  const mpns = await sql`SELECT sku, mpn FROM product_variants WHERE sku LIKE '%-LFC'`;
  console.log(mpns);
  await sql.end();
})().catch(async (e) => {
  console.error(e);
  try { await sql.end(); } catch {}
  process.exit(1);
});
