/**
 * Zero-downtime rebuild of the Meilisearch products index from Postgres.
 *
 *   pnpm --filter @toy-ecom/api exec tsx scripts/search/rebuild-products.ts --confirm [--prefix staging_]
 *
 * Same code path as the API's admin "reindex" and first-boot bootstrap:
 * builds every visible product into `<prefix>products__rebuild`, applies the
 * current settings, verifies the document count, then swaps it in atomically.
 * The live index keeps answering throughout; on any failure it is untouched.
 *
 * Reads DATABASE_URL / MEILISEARCH_HOST / MEILISEARCH_API_KEY from the
 * environment or the repo-root .env. The database session is read-only.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const prefixIdx = args.indexOf('--prefix');

function loadRootEnv() {
  try {
    for (const line of readFileSync(resolve(__dirname, '../../../../.env'), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^"|"$/g, '');
    }
  } catch {
    /* environment only */
  }
}

async function main() {
  if (!args.includes('--confirm')) {
    throw new Error('Refusing to run without --confirm (this replaces the live products index).');
  }
  loadRootEnv();
  process.env.MEILISEARCH_INDEX_PREFIX = prefixIdx >= 0 ? (args[prefixIdx + 1] ?? '') : '';
  process.env.SEARCH_ENABLED = 'true';

  const { createDatabase } = await import('@repo/database');
  const { SearchGatewayService } = await import('../../src/modules/search/engines/search-gateway.service');
  const { ProductDocumentBuilder } = await import('../../src/modules/search/indexing/product-document.builder');
  const { SynonymEngineService } = await import('../../src/modules/search/engines/synonym-engine.service');
  const { IndexManagerService } = await import('../../src/modules/search/engines/index-manager.service');
  const { SearchRepository } = await import('../../src/modules/search/search.repository');
  const { SEARCH_INDEXES } = await import('../../src/modules/search/search.constants');

  const url = process.env.DATABASE_URL;
  const host = process.env.MEILISEARCH_HOST;
  if (!url || !host) throw new Error('DATABASE_URL and MEILISEARCH_HOST are required');

  const sep = url.includes('?') ? '&' : '?';
  const drizzle = createDatabase(`${url}${sep}default_transaction_read_only=on`, { max: 4, applicationName: 'search-rebuild' });
  const [ro] = await drizzle.client`show default_transaction_read_only`;
  if ((ro as { default_transaction_read_only?: string })?.default_transaction_read_only !== 'on') {
    throw new Error('Database session is not read-only — aborting');
  }

  const gateway = new SearchGatewayService({
    searchEnabled: true,
    meilisearchHost: host.replace(/\/$/, ''),
    meilisearchApiKey: process.env.MEILISEARCH_API_KEY ?? '',
  } as never);
  const repo = new SearchRepository(drizzle as never);
  const builder = new ProductDocumentBuilder(drizzle as never);
  const synonyms = new SynonymEngineService(repo, gateway);
  // Single run from an operator's shell: no shared Redis lock is needed.
  const lock = { incr: async () => 1, del: async () => undefined };
  const manager = new IndexManagerService(gateway, {} as never, {} as never, repo, builder, synonyms, lock as never);

  const before = await gateway.getIndexStats(SEARCH_INDEXES.products);
  process.stdout.write(`${SEARCH_INDEXES.products}: ${before.numberOfDocuments} documents before\n`);
  const result = await manager.rebuildProducts();
  const after = await gateway.getIndexStats(SEARCH_INDEXES.products);
  process.stdout.write(
    `${SEARCH_INDEXES.products}: ${after.numberOfDocuments} documents after ` +
      `(built ${result.indexed}/${result.expected} in ${result.durationMs}ms, swapped=${result.swapped})\n`,
  );
  await drizzle.client.end();
}

main().catch((err) => {
  const first = err instanceof Error ? err.message.split(/\r?\n/)[0] : String(err);
  console.error(first, String((err as { cause?: unknown })?.cause ?? ''));
  process.exit(1);
});
