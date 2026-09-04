import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { createDatabase, recentlyViewed } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

/** How often buffered views are written to Postgres. */
const FLUSH_INTERVAL_MS = 60_000;
/** Force an early flush once the buffer gets large, so a traffic spike is not held in memory. */
const MAX_BUFFERED_VIEWS = 2_000;
/** Recently-viewed rows older than this are pruned; one row per visitor per product otherwise lives forever. */
const RETENTION_DAYS = 90;
/** How often the retention sweep runs, in flush ticks. */
const PRUNE_EVERY_N_FLUSHES = 60;

interface VisitorView {
  productId: string;
  userId: string | null;
  guestId: string | null;
  viewedAt: Date;
}

/**
 * Buffers product-view side effects instead of writing them on the read path.
 *
 * Every PDP request used to issue two writes:
 *
 *   UPDATE products SET view_count = view_count + 1 WHERE id = $1
 *   SELECT ... FROM recently_viewed ...; then UPDATE or INSERT
 *
 * The first takes a row-level write lock on the widest table in the schema, on
 * the hottest *read* path — concurrent viewers of the same product serialised
 * on that row, and every view produced a dead tuple, driving table bloat,
 * autovacuum pressure and index bloat across all eleven products indexes. The
 * second is a read-modify-write, so it was both two round-trips and a race.
 *
 * Counts are aggregated in memory and flushed as a single batched statement per
 * interval, which turns N writes per view into one write per distinct product
 * per minute. Exact per-view ordering is not something a view counter needs.
 */
@Injectable()
export class ProductViewTrackingService implements OnModuleDestroy {
  private readonly logger = new Logger(ProductViewTrackingService.name);
  /** productId -> pending increment */
  private counts = new Map<string, number>();
  /** dedupe key -> most recent view, so a shopper refreshing a page writes one row */
  private visitors = new Map<string, VisitorView>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private flushCount = 0;
  private flushing: Promise<void> | null = null;

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {
    this.timer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
    this.timer.unref?.();
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    // Don't lose the current window on a deploy.
    await this.flush().catch(() => undefined);
  }

  /** Synchronous and I/O-free — safe to call directly on a request path. */
  recordView(productId: string, userId?: string, guestId?: string): void {
    if (!productId) return;
    this.counts.set(productId, (this.counts.get(productId) ?? 0) + 1);

    if (userId || guestId) {
      // Keyed so repeated views by the same visitor collapse to one upsert.
      const key = userId ? `u:${userId}:${productId}` : `g:${guestId}:${productId}`;
      this.visitors.set(key, {
        productId,
        userId: userId ?? null,
        guestId: userId ? null : (guestId ?? null),
        viewedAt: new Date(),
      });
    }

    if (this.counts.size + this.visitors.size >= MAX_BUFFERED_VIEWS) {
      void this.flush();
    }
  }

  /** Pending work, exposed for tests and diagnostics. */
  get pending() {
    return { counts: this.counts.size, visitors: this.visitors.size };
  }

  async flush(): Promise<void> {
    // A size-triggered flush can overlap the timer; let the in-progress one win
    // rather than issuing two batches for the same buffer.
    if (this.flushing) return this.flushing;
    if (!this.counts.size && !this.visitors.size) return;

    const counts = this.counts;
    const visitors = this.visitors;
    this.counts = new Map();
    this.visitors = new Map();

    this.flushing = this.write(counts, visitors).finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async write(counts: Map<string, number>, visitors: Map<string, VisitorView>) {
    const db = this.drizzle.db;

    if (counts.size) {
      try {
        // One statement for the whole window: UPDATE ... FROM (VALUES ...).
        const values = sql.join(
          [...counts.entries()].map(
            ([productId, delta]) => sql`(${productId}::uuid, ${delta}::int)`,
          ),
          sql`, `,
        );
        await db.execute(sql`
          UPDATE products AS p
             SET view_count = p.view_count + v.delta
            FROM (VALUES ${values}) AS v(product_id, delta)
           WHERE p.id = v.product_id
        `);
      } catch (err) {
        this.logger.warn(
          `View-count flush failed for ${counts.size} product(s): ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (visitors.size) {
      try {
        const rows = [...visitors.values()];
        // Two upserts because the partial unique indexes are separate: one
        // covers signed-in visitors, the other guests. A single unique over
        // both columns would treat every NULL as distinct and dedupe nothing.
        const userRows = rows.filter((r) => r.userId);
        const guestRows = rows.filter((r) => !r.userId && r.guestId);

        if (userRows.length) {
          await db
            .insert(recentlyViewed)
            .values(userRows)
            .onConflictDoUpdate({
              target: [recentlyViewed.userId, recentlyViewed.productId],
              targetWhere: sql`user_id IS NOT NULL`,
              set: { viewedAt: sql`excluded.viewed_at` },
            });
        }
        if (guestRows.length) {
          await db
            .insert(recentlyViewed)
            .values(guestRows)
            .onConflictDoUpdate({
              target: [recentlyViewed.guestId, recentlyViewed.productId],
              targetWhere: sql`guest_id IS NOT NULL`,
              set: { viewedAt: sql`excluded.viewed_at` },
            });
        }
      } catch (err) {
        this.logger.warn(
          `Recently-viewed flush failed for ${visitors.size} row(s): ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    this.flushCount += 1;
    if (this.flushCount % PRUNE_EVERY_N_FLUSHES === 0) {
      await this.prune();
    }
  }

  /** Keeps recently_viewed bounded — it has no natural expiry otherwise. */
  private async prune() {
    try {
      const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000);
      await this.drizzle.db.execute(
        sql`DELETE FROM recently_viewed WHERE viewed_at < ${cutoff.toISOString()}`,
      );
    } catch (err) {
      this.logger.warn(
        `Recently-viewed prune failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
