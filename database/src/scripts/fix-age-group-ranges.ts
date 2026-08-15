/**
 * One-off data-fix for the "every Shop by Age card shows 0-3 years" bug.
 *
 * Root cause: apps/admin's age-group create form defaulted Min Age/Max Age to 0/3
 * for every new row, so any age group saved without the operator explicitly
 * overriding those fields inherited the same wrong range. That admin bug is fixed
 * separately (apps/admin/app/(dashboard)/content/age-groups/page.tsx); this script
 * repairs the already-persisted `discovery_dimensions` rows (type='age') by slug.
 *
 * Idempotent: only touches rows matching a known slug, only overwrites the
 * minAge/maxAge/unit keys inside metadata (all other keys, e.g. emoji/ageMin/ageMax
 * in months used for product curation, are preserved).
 *
 * Run with real DB credentials (this worktree has none):
 *   pnpm --filter @repo/database exec tsx src/scripts/fix-age-group-ranges.ts
 * or, from database/:
 *   pnpm run fix:age-groups
 */
import { and, eq } from 'drizzle-orm';
import { createDatabase } from '../index';
import { getDatabaseUrl } from '../load-env';
import { discoveryDimensions } from '../schema';

const CORRECT_RANGES: Record<string, { minAge: number; maxAge: number | null; unit: 'months' | 'years' }> = {
  '0-12-months': { minAge: 0, maxAge: 12, unit: 'months' },
  '1-3-years': { minAge: 1, maxAge: 3, unit: 'years' },
  '3-5-years': { minAge: 3, maxAge: 5, unit: 'years' },
  '5-8-years': { minAge: 5, maxAge: 8, unit: 'years' },
  '8-12-years': { minAge: 8, maxAge: 12, unit: 'years' },
  '13-18-years': { minAge: 13, maxAge: 18, unit: 'years' },
  adults: { minAge: 18, maxAge: null, unit: 'years' },
};

async function run() {
  const connectionString = getDatabaseUrl();
  const { db, client } = createDatabase(connectionString);

  console.log('Fixing age-group ranges in discovery_dimensions (type=age)...');

  for (const [slug, range] of Object.entries(CORRECT_RANGES)) {
    const [row] = await db
      .select()
      .from(discoveryDimensions)
      .where(and(eq(discoveryDimensions.type, 'age'), eq(discoveryDimensions.slug, slug)))
      .limit(1);

    if (!row) {
      console.log(`  [skip] no row for slug "${slug}"`);
      continue;
    }

    const currentMeta = (row.metadata ?? {}) as Record<string, unknown>;
    const nextMeta = { ...currentMeta, minAge: range.minAge, maxAge: range.maxAge, unit: range.unit };

    await db
      .update(discoveryDimensions)
      .set({ metadata: nextMeta })
      .where(eq(discoveryDimensions.id, row.id));

    console.log(
      `  [fixed] ${slug}: minAge=${range.minAge} maxAge=${range.maxAge ?? 'null'} unit=${range.unit}`,
    );
  }

  console.log('Done.');
  await client.end();
}

run().catch((err) => {
  console.error('fix-age-group-ranges failed:', err);
  process.exit(1);
});
