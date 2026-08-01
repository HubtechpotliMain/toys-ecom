require('dotenv').config({ path: '.env' });
const postgres = require('postgres');
const url = process.env.DATABASE_URL;
if (!url) {
  console.log('no DATABASE_URL');
  process.exit(1);
}
const sql = postgres(url, { max: 1 });
(async () => {
  const cols = await sql`
    SELECT column_name FROM information_schema.columns
    WHERE table_name = 'product_variants' AND column_name = 'mpn'`;
  console.log('mpn column:', cols);

  const tables = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema='public' AND table_name IN (
      'search_rules','search_sync_queue','cx_events','performance_cache_invalidations'
    )
    ORDER BY 1`;
  console.log('tables present:', tables.map((t) => t.table_name));

  const v = await sql`
    SELECT id, sku, mpn, barcode FROM product_variants
    WHERE id = 'e8d5e227-a5c6-444d-9817-e92593f066d2'`;
  console.log('variant:', v);

  const mig = await sql`
    SELECT id, hash, created_at FROM drizzle.__drizzle_migrations
    ORDER BY created_at DESC LIMIT 10`;
  console.log('recent migrations count:', mig.length);
  console.log(mig);

  // Apply missing critical tables if absent
  const missing = ['search_rules', 'search_sync_queue'].filter(
    (t) => !tables.some((r) => r.table_name === t),
  );
  console.log('missing critical:', missing);

  await sql.end();
})().catch(async (e) => {
  console.error(e);
  try {
    await sql.end();
  } catch {}
  process.exit(1);
});
