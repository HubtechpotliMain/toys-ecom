import { defineCloudflareConfig } from '@opennextjs/cloudflare';

/**
 * Cloudflare Workers runtime for the admin panel (OpenNext adapter).
 * Every admin page renders per request, so the default (no incremental cache)
 * is correct and no R2 bucket is bound.
 */
export default defineCloudflareConfig({});
