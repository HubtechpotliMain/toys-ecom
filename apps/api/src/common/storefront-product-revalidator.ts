import { revalidateStorefrontTags } from './storefront-revalidate';

export interface StorefrontProductRevalidatorOptions {
  /** Quiet period before a batch is sent. The wizard saves a product in ~6 calls. */
  delayMs?: number;
  /** Above this many products in one batch, the blanket `product` tag is sent instead. */
  maxPerProductTags?: number;
  resolveSlugs: (productIds: string[]) => Promise<string[]>;
  revalidate?: (tags: string[]) => Promise<unknown>;
  warn?: (message: string) => void;
}

/**
 * Tells the storefront to refetch a product after it changes.
 *
 * The storefront caches each product fetch for 300 s under the tags `product`
 * and `product:{slug}`, and the page itself for 60 s. Nothing told it when a
 * product changed, so a price, stock, SEO or content edit could take several
 * minutes to reach shoppers and crawlers. This batches the product ids touched
 * within a short window and sends one revalidation per product.
 *
 * It never throws and never blocks the write that scheduled it.
 */
export class StorefrontProductRevalidator {
  private readonly pending = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly delayMs: number;
  private readonly maxPerProductTags: number;

  constructor(private readonly options: StorefrontProductRevalidatorOptions) {
    this.delayMs = options.delayMs ?? 5000;
    this.maxPerProductTags = options.maxPerProductTags ?? 25;
  }

  schedule(productId: string): void {
    if (!productId) return;
    this.pending.add(productId);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
    // Never keep the process alive for a cache refresh.
    this.timer.unref?.();
  }

  /** Sends whatever is pending now. Exposed for tests and shutdown. */
  async flush(): Promise<string[]> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const ids = [...this.pending];
    this.pending.clear();
    if (!ids.length) return [];

    const warn = this.options.warn ?? ((m: string) => console.warn(m));
    const revalidate = this.options.revalidate ?? ((tags: string[]) => revalidateStorefrontTags(tags, warn));
    try {
      let tags: string[];
      if (ids.length > this.maxPerProductTags) {
        // A bulk edit: one blanket tag instead of hundreds of requests.
        tags = ['product'];
      } else {
        const slugs = await this.options.resolveSlugs(ids);
        tags = [...new Set(slugs.filter(Boolean).map((slug) => `product:${slug}`))];
      }
      if (tags.length) await revalidate(tags);
      return tags;
    } catch (err) {
      warn(`Storefront product revalidation failed: ${err instanceof Error ? err.message : String(err)}`);
      return [];
    }
  }
}
