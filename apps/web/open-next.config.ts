import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import r2IncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache';
import { withRegionalCache } from '@opennextjs/cloudflare/overrides/incremental-cache/regional-cache';
import doQueue from '@opennextjs/cloudflare/overrides/queue/do-queue';
import doShardedTagCache from '@opennextjs/cloudflare/overrides/tag-cache/do-sharded-tag-cache';

/**
 * Cloudflare Workers runtime for the storefront (OpenNext adapter).
 *
 * - ISR pages are stored in the `khilona-web-cache` R2 bucket (binding
 *   NEXT_INC_CACHE_R2_BUCKET in wrangler.jsonc). It is a separate bucket from
 *   the product media bucket, which this app never writes to.
 * - The regional cache keeps hot pages at the edge near shoppers, so most
 *   reads never reach the bucket (which Cloudflare placed in North America).
 * - Time-based ISR regenerations go through a Durable Object queue, and
 *   on-demand `revalidateTag` (from /api/revalidate, called by the API after
 *   catalog and CMS changes) through the sharded Durable Object tag cache.
 */
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, { mode: 'long-lived' }),
  queue: doQueue,
  tagCache: doShardedTagCache({ baseShardSize: 12 }),
});
