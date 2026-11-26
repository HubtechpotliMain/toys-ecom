/**
 * Phase 0 alt-text audit. READ ONLY: every query runs inside
 * `BEGIN TRANSACTION READ ONLY`, so Postgres itself refuses any write.
 *
 * Run (PowerShell), pointing at the database you mean to audit:
 *   $env:ALT_AUDIT_DATABASE_URL = '<connection string>'
 *   node scripts/alt-audit/audit.cjs            # human summary
 *   node scripts/alt-audit/audit.cjs --json     # machine-readable
 *
 * It does not read .env on purpose: name the database explicitly.
 * The weak-alt rules mirror apps/api/src/modules/ai/claude/alt-gallery/alt-quality.ts.
 */
const path = require('node:path');
const { createRequire } = require('node:module');
const apiRequire = createRequire(path.join(__dirname, '..', '..', 'apps', 'api', 'package.json'));
const postgres = apiRequire('postgres');

const url = process.env.ALT_AUDIT_DATABASE_URL;
if (!url) {
  console.error('Set ALT_AUDIT_DATABASE_URL to the database to audit (read-only queries only).');
  process.exit(1);
}
const asJson = process.argv.includes('--json');

// --- weak-alt rules (keep in step with alt-quality.ts / alt-gallery.validate.ts) ---
const STUB = /gallery photo \d+ \([0-9a-f]{6,}\)/i;
const FILENAME_LIKE = [
  /\.(jpe?g|png|webp|gif|avif|heic|bmp|tiff?)\s*$/i,
  /^(img|dsc|dscn|dcim|pxl|mvimg|vid|screenshot|whatsapp image|image|photo|pic)[\s_-]*\d/i,
  /^[0-9a-f]{8,}$/i,
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  /^(?=.*\d)[a-z0-9]+([_-][a-z0-9]+)+$/i,
];
const normName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const normKey = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
function reasons(alt, name, galleryAlts) {
  const a = String(alt || '').trim();
  if (!a) return ['missing'];
  const r = [];
  if (STUB.test(a)) r.push('stub');
  if (name && normName(a) === normName(name)) r.push('same_as_name');
  if (FILENAME_LIKE.some((re) => re.test(a))) r.push('filename_like');
  if (a.length < 20) r.push('too_short');
  if (galleryAlts.filter((g) => g && normKey(g) === normKey(a)).length > 1) r.push('duplicate_in_product');
  return r;
}
// Opus 5.5 list prices (USD / 1M tokens) and the engine's planning figures.
const PRICE = { 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] };
function estUsd(model, images) {
  const [pin, pout] = PRICE[model];
  const req = Math.max(1, Math.ceil(images / 12));
  return ((images * 1400 + req * 1600) * pin + (images * 160 + req * 700) * pout) / 1e6;
}

(async () => {
  const sql = postgres(url, { max: 1, idle_timeout: 5 });
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return 'unknown';
    }
  })();
  const out = { database_host: host, generated_at: new Date().toISOString() };
  try {
    await sql.begin('ISOLATION LEVEL REPEATABLE READ READ ONLY', async (tx) => {
      const [p] = await tx`
        SELECT COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'published')::int AS published,
          COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM product_media pm JOIN media_assets ma ON ma.id = pm.asset_id
              WHERE pm.product_id = p.id AND pm.role <> 'video' AND ma.mime_type LIKE 'image/%' AND ma.deleted_at IS NULL))::int AS with_pim_media,
          COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM product_media pm WHERE pm.product_id = p.id)
              AND EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id = p.id))::int AS legacy_only,
          COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM product_media pm WHERE pm.product_id = p.id)
              AND NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id = p.id))::int AS no_images
        FROM products p WHERE p.deleted_at IS NULL`;
      out.products = p;

      const [img] = await tx`
        SELECT (SELECT COUNT(*) FROM product_media pm JOIN media_assets ma ON ma.id = pm.asset_id WHERE pm.role <> 'video' AND ma.mime_type LIKE 'image/%')::int AS product_media_images,
          (SELECT COUNT(*) FROM media_assets WHERE mime_type LIKE 'image/%' AND deleted_at IS NULL AND trashed_at IS NULL)::int AS media_assets_images,
          (SELECT COUNT(*) FROM product_images)::int AS legacy_product_images,
          (SELECT COUNT(*) FROM media_assets ma WHERE ma.mime_type LIKE 'image/%' AND ma.deleted_at IS NULL AND ma.trashed_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM product_media pm WHERE pm.asset_id = ma.id))::int AS non_product_assets`;
      out.images = img;
      out.non_product_assets_by_usage = await tx`
        SELECT COALESCE(u.entity_type, '(no recorded usage)') AS used_by, COUNT(DISTINCT ma.id)::int AS assets
        FROM media_assets ma LEFT JOIN media_asset_usages u ON u.asset_id = ma.id
        WHERE ma.mime_type LIKE 'image/%' AND ma.deleted_at IS NULL AND ma.trashed_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM product_media pm WHERE pm.asset_id = ma.id)
        GROUP BY 1 ORDER BY 2 DESC`;

      // What the storefront shows: PIM gallery when present, else legacy rows.
      const rows = await tx`
        SELECT p.id AS product_id, p.name, p.status, 'asset' AS kind, ma.id AS image_id, ma.alt_text AS alt, pm.sort_order
        FROM products p JOIN product_media pm ON pm.product_id = p.id JOIN media_assets ma ON ma.id = pm.asset_id
        WHERE p.deleted_at IS NULL AND pm.role <> 'video' AND ma.mime_type LIKE 'image/%' AND ma.deleted_at IS NULL AND ma.trashed_at IS NULL
        UNION ALL
        SELECT p.id, p.name, p.status, 'legacy', pi.id, pi.alt, pi.sort_order
        FROM products p JOIN product_images pi ON pi.product_id = p.id
        WHERE p.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM product_media pm WHERE pm.product_id = p.id)
        ORDER BY 1, 7`;
      const byProduct = new Map();
      for (const r of rows) {
        const g = byProduct.get(r.product_id) || { name: r.name, status: r.status, images: [] };
        if (!g.images.some((i) => i.image_id === r.image_id)) g.images.push(r);
        byProduct.set(r.product_id, g);
      }
      const quality = { images: 0, published_images: 0, good: 0, missing: 0, same_as_name: 0, filename_like: 0, too_short: 0, stub: 0, duplicate_in_product: 0 };
      let needWorkImages = 0;
      let needWorkProducts = 0;
      const perProductNeed = [];
      for (const g of byProduct.values()) {
        const alts = g.images.map((i) => i.alt);
        let need = 0;
        for (const i of g.images) {
          const r = reasons(i.alt, g.name, alts);
          quality.images += 1;
          if (g.status === 'published') quality.published_images += 1;
          if (!r.length) quality.good += 1;
          for (const k of r) quality[k] += 1;
          if (r.length && g.status === 'published') need += 1;
        }
        if (need) {
          needWorkImages += need;
          needWorkProducts += 1;
          perProductNeed.push(need);
        }
      }
      out.alt_quality = quality;

      const drafts = await tx`
        SELECT entity_type, status, COUNT(*)::int AS n FROM ai_generated_content
        WHERE content_type = 'alt_text' GROUP BY 1, 2 ORDER BY 1, 2`;
      const [orph] = await tx`
        SELECT COUNT(*)::int AS orphans,
          COUNT(*) FILTER (WHERE d.status = 'draft')::int AS orphan_drafts_undecided
        FROM ai_generated_content d
        WHERE d.entity_type = 'product_image' AND d.content_type = 'alt_text'
          AND NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.id = d.entity_id)`;
      out.alt_drafts = { by_entity_and_status: drafts, product_image_orphans: orph };

      const [stub] = await tx`
        SELECT (SELECT COUNT(*) FROM media_assets WHERE alt_text ~* 'gallery photo [0-9]+ \\([0-9a-f]{6,}\\)')::int AS media_assets,
               (SELECT COUNT(*) FROM product_images WHERE alt ~* 'gallery photo [0-9]+ \\([0-9a-f]{6,}\\)')::int AS product_images`;
      out.stub_alt_in_db = stub;

      out.formats = await tx`
        SELECT ma.mime_type, COUNT(*)::int AS n FROM media_assets ma
        WHERE EXISTS (SELECT 1 FROM product_media pm WHERE pm.asset_id = ma.id) GROUP BY 1 ORDER BY 2 DESC`;
      out.hosts = await tx`
        SELECT split_part(public_url, '/', 3) AS host, COUNT(*)::int AS n FROM media_assets
        WHERE mime_type LIKE 'image/%' AND deleted_at IS NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 10`;
      out.legacy_hosts = await tx`
        SELECT split_part(url, '/', 3) AS host, COUNT(*)::int AS n FROM product_images GROUP BY 1 ORDER BY 2 DESC LIMIT 10`;
      out.sizes = await tx`
        SELECT CASE WHEN size_bytes < 500000 THEN 'a <0.5 MB' WHEN size_bytes < 2000000 THEN 'b 0.5-2 MB'
                    WHEN size_bytes < 5000000 THEN 'c 2-5 MB' WHEN size_bytes < 15000000 THEN 'd 5-15 MB' ELSE 'e >15 MB' END AS bucket,
               COUNT(*)::int AS n, MAX(size_bytes)::bigint AS max_bytes
        FROM media_assets ma WHERE EXISTS (SELECT 1 FROM product_media pm WHERE pm.asset_id = ma.id) GROUP BY 1 ORDER BY 1`;
      out.dimensions = await tx`
        SELECT CASE WHEN GREATEST(width, height) IS NULL THEN 'unknown' WHEN GREATEST(width, height) < 200 THEN 'a <200 px (too small)'
                    WHEN GREATEST(width, height) < 1024 THEN 'b 200-1023' WHEN GREATEST(width, height) <= 2048 THEN 'c 1024-2048' ELSE 'd >2048' END AS bucket,
               COUNT(*)::int AS n
        FROM media_assets ma WHERE EXISTS (SELECT 1 FROM product_media pm WHERE pm.asset_id = ma.id) GROUP BY 1 ORDER BY 1`;
      const [rend] = await tx`
        SELECT COUNT(DISTINCT ma.id)::int AS product_assets,
          COUNT(DISTINCT ma.id) FILTER (WHERE EXISTS (SELECT 1 FROM media_variants v WHERE v.asset_id = ma.id AND v.variant_type = 'large'))::int AS with_large,
          COUNT(DISTINCT ma.id) FILTER (WHERE EXISTS (SELECT 1 FROM media_variants v WHERE v.asset_id = ma.id AND v.variant_type = 'webp'))::int AS with_webp,
          COUNT(DISTINCT ma.id) FILTER (WHERE EXISTS (SELECT 1 FROM media_variants v WHERE v.asset_id = ma.id AND v.variant_type = 'small'))::int AS with_small
        FROM media_assets ma JOIN product_media pm ON pm.asset_id = ma.id`;
      out.renditions = rend;

      const [spend] = await tx`
        SELECT COALESCE(SUM(estimated_cost), 0)::float AS usd, COUNT(*)::int AS calls FROM ai_request_logs WHERE provider = 'claude' AND module = 'image'`;
      out.claude_image_spend_so_far = spend;

      const est = (m) => perProductNeed.reduce((s, n) => s + estUsd(m, n), 0);
      out.cost_estimate = {
        published_products_needing_work: needWorkProducts,
        published_images_needing_work: needWorkImages,
        only_missing_or_weak_usd: { opus: +est('claude-opus-5-5').toFixed(2), sonnet: +est('claude-sonnet-5-5').toFixed(2) },
        note: 'Planning figures: ~1,400 input tokens per 1024 px photo, ~160 output tokens per photo plus ~700 per request for thinking + JSON. Check against the pilot.',
      };
    });
  } finally {
    await sql.end({ timeout: 5 });
  }

  if (asJson) {
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  console.log(`Alt-text audit of ${out.database_host} at ${out.generated_at} (read-only)`);
  for (const [k, v] of Object.entries(out)) {
    if (k === 'database_host' || k === 'generated_at') continue;
    console.log(`\n## ${k}`);
    console.log(Array.isArray(v) ? v.map((r) => '  ' + JSON.stringify(r)).join('\n') : JSON.stringify(v, null, 2));
  }
})().catch((err) => {
  console.error('Audit failed:', err.message);
  process.exit(1);
});
