/**
 * Old wizard alt drafts that point at product_images rows which no longer
 * exist (the wizard used to replace every image row right after drafting).
 * Approving one updates nothing, so they should be closed as `superseded`.
 *
 *   $env:ALT_AUDIT_DATABASE_URL = '<connection string>'
 *   node scripts/alt-audit/orphan-drafts.cjs            # list + count, READ ONLY
 *   node scripts/alt-audit/orphan-drafts.cjs --apply    # mark them superseded (owner approval first)
 *
 * --apply changes only rows that are still undecided ('draft') AND still
 * orphaned at the moment it runs, in one transaction, and prints the ids.
 */
const path = require('node:path');
const { createRequire } = require('node:module');
const postgres = createRequire(path.join(__dirname, '..', '..', 'apps', 'api', 'package.json'))('postgres');

const url = process.env.ALT_AUDIT_DATABASE_URL;
if (!url) {
  console.error('Set ALT_AUDIT_DATABASE_URL first.');
  process.exit(1);
}
const apply = process.argv.includes('--apply');

(async () => {
  const sql = postgres(url, { max: 1, idle_timeout: 5 });
  try {
    if (!apply) {
      await sql.begin('READ ONLY', async (tx) => {
        const rows = await tx`
          SELECT d.id, d.entity_id, d.status, d.created_at, LEFT(d.content, 80) AS content
          FROM ai_generated_content d
          WHERE d.entity_type = 'product_image' AND d.content_type = 'alt_text'
            AND NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.id = d.entity_id)
          ORDER BY d.created_at`;
        const undecided = rows.filter((r) => r.status === 'draft');
        console.log(`Orphan alt drafts: ${rows.length} total, ${undecided.length} still undecided (would be marked superseded).`);
        for (const r of rows.slice(0, 50)) console.log(`  ${r.id}  ${r.status.padEnd(10)} ${r.created_at.toISOString?.() ?? r.created_at}  ${r.content}`);
        if (rows.length > 50) console.log(`  ... and ${rows.length - 50} more`);
        console.log('\nNothing was changed. Re-run with --apply after approval.');
      });
      return;
    }
    const changed = await sql`
      UPDATE ai_generated_content d SET status = 'superseded', updated_at = now()
      WHERE d.entity_type = 'product_image' AND d.content_type = 'alt_text' AND d.status = 'draft'
        AND NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.id = d.entity_id)
      RETURNING d.id`;
    console.log(`Marked ${changed.length} orphan alt drafts as superseded:`);
    for (const r of changed) console.log(`  ${r.id}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
})().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
