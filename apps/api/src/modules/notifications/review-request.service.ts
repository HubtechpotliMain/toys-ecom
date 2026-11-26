import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { createDatabase } from '@repo/database';
import { DRIZZLE, QUEUE_NAMES } from '../../common/constants';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { resolveStorefrontUrl } from '../../common/storefront-url';
import { AppConfigService } from '../../config/config.service';
import { QueueService } from '../../queue/queue.module';
import { NotificationDispatchService } from './notification-dispatch.service';
import { renderBrandedEmail } from './email-template';

export const REVIEW_REQUEST_JOB = 'review-requests:daily';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Orders delivered longer ago than this are never asked: a late email reads as spam. */
export const REVIEW_REQUEST_MAX_AGE_DAYS = 14;
/** Upper bound per run, so switching the feature on cannot send a burst. */
export const REVIEW_REQUEST_RUN_LIMIT = 100;
/** At most this many products are listed in one email. */
export const REVIEW_REQUEST_MAX_PRODUCTS = 5;

export interface DueOrder {
  orderId: string;
  orderNumber: string;
  userId: string;
}

export interface ReviewableProduct {
  productId: string;
  slug: string;
  name: string;
}

export interface ReviewRequestRunResult {
  enabled: boolean;
  due: number;
  sent: number;
  skippedNothingToReview: number;
  failed: number;
}

/** The send window, as ISO strings (a raw Date inside drizzle `sql` is not bound reliably). */
export function reviewRequestWindow(now: Date, delayDays: number) {
  return {
    dueBefore: new Date(now.getTime() - delayDays * DAY_MS).toISOString(),
    notBefore: new Date(now.getTime() - REVIEW_REQUEST_MAX_AGE_DAYS * DAY_MS).toISOString(),
  };
}

/**
 * The email itself. Plain text paragraphs (the template escapes them) and one
 * button to the first product's review section. Asks for an honest review of
 * any rating: no incentive is offered and nothing hints at a preferred score,
 * which keeps the collected reviews eligible for product rich results.
 */
export function buildReviewRequestEmail(opts: {
  webAppUrl: string;
  orderNumber: string;
  firstName?: string | null;
  products: ReviewableProduct[];
}) {
  const site = opts.webAppUrl.replace(/\/+$/, '');
  const first = opts.products[0]!;
  const greeting = opts.firstName?.trim() ? `Hi ${opts.firstName.trim()},` : 'Hi,';
  const list = opts.products.map((p) => `• ${p.name}`);
  const subject =
    opts.products.length === 1
      ? `How is the ${first.name}? Tell other parents`
      : `How are your toys from order #${opts.orderNumber}?`;
  const html = renderBrandedEmail({
    webAppUrl: site,
    preheader: 'A short, honest review helps other parents choose.',
    heading: 'How did it go?',
    paragraphs: [
      greeting,
      `Your order #${opts.orderNumber} was delivered a few days ago. If you have had time to try ${
        opts.products.length === 1 ? 'it' : 'them'
      }, a short review would help other parents choose:`,
      ...list,
      'Good or bad, we publish honest reviews from verified buyers. Photos of the toy in use are especially helpful.',
    ],
    cta: { label: 'Write a review', url: `${site}/products/${encodeURIComponent(first.slug)}#reviews` },
    footnote:
      'You received this because you bought from Khilona Junction. You can turn off order emails in your account settings.',
  });
  return { subject, html };
}

/**
 * Asks registered buyers for a review a few days after delivery.
 *
 * Runs once a day on the marketing queue and only when
 * REVIEW_REQUESTS_ENABLED=true. One request per order, ever: the order is
 * claimed by a conditional UPDATE on `orders.metadata.reviewRequestSentAt`
 * before anything is sent, so overlapping runs or retries cannot email twice.
 * Products the buyer has already reviewed are left out, and an order with
 * nothing left to review is claimed without an email. Guest orders are skipped
 * because writing a review needs a signed-in account. Email goes through the
 * normal dispatch path, so the customer's email preference is respected.
 */
@Injectable()
export class ReviewRequestService implements OnModuleInit {
  private readonly logger = new Logger(ReviewRequestService.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly queue: QueueService,
    private readonly dispatch: NotificationDispatchService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async onModuleInit() {
    await softModuleInit(this.logger, 'ReviewRequestService', () => {
      if (!this.queue.enabled) return;
      this.queue.registerWorker(QUEUE_NAMES.MARKETING, async (job) => {
        if (job.name === REVIEW_REQUEST_JOB) await this.run();
      });
      // Scheduled even while disabled: run() checks the flag each time, so
      // turning the feature on needs only the variable and a restart.
      void this.queue.addJob(QUEUE_NAMES.MARKETING, REVIEW_REQUEST_JOB, {}, {
        repeat: { every: DAY_MS },
        jobId: 'review-requests-daily',
        attempts: 1,
      });
    });
  }

  async run(now = new Date()): Promise<ReviewRequestRunResult> {
    const { enabled, delayDays } = this.config.reviewRequests;
    const result: ReviewRequestRunResult = { enabled, due: 0, sent: 0, skippedNothingToReview: 0, failed: 0 };
    if (!enabled) return result;

    const webAppUrl = resolveStorefrontUrl() ?? this.config.webAppUrl;
    const due = await this.findDueOrders(now, delayDays);
    result.due = due.length;

    for (const order of due) {
      try {
        if (!(await this.claim(order.orderId, now))) continue;
        const products = await this.reviewableProducts(order.orderId, order.userId);
        if (products.length === 0) {
          result.skippedNothingToReview++;
          continue;
        }
        const firstName = await this.firstName(order.userId);
        const email = buildReviewRequestEmail({ webAppUrl, orderNumber: order.orderNumber, firstName, products });
        await this.dispatch.dispatch({
          userId: order.userId,
          title: 'How did your toys do?',
          message: `Tell other parents about your order #${order.orderNumber}.`,
          type: 'review_request',
          linkUrl: `/products/${products[0]!.slug}#reviews`,
          email,
        });
        result.sent++;
      } catch (err) {
        // The claim stays: a failed send is not retried, which is the safe
        // side for an optional email.
        result.failed++;
        this.logger.warn(`Review request for order ${order.orderNumber} failed: ${String(err)}`);
      }
    }

    if (result.due > 0) this.logger.log(`Review requests: ${JSON.stringify(result)}`);
    return result;
  }

  async findDueOrders(now: Date, delayDays: number): Promise<DueOrder[]> {
    const { dueBefore, notBefore } = reviewRequestWindow(now, delayDays);
    const rows = (await this.db.execute(sql`
      SELECT o.id AS order_id, o.order_number, o.user_id
      FROM orders o
      CROSS JOIN LATERAL (
        SELECT COALESCE(
          (SELECT max(h.created_at) FROM order_status_history h
            WHERE h.order_id = o.id AND h.to_status IN ('delivered', 'completed')),
          o.completed_at,
          o.updated_at
        ) AS delivered_at
      ) d
      WHERE o.status IN ('delivered', 'completed')
        AND o.user_id IS NOT NULL
        AND NOT (COALESCE(o.metadata, '{}'::jsonb) ? 'reviewRequestSentAt')
        AND d.delivered_at <= ${dueBefore}::timestamptz
        AND d.delivered_at >= ${notBefore}::timestamptz
      ORDER BY d.delivered_at ASC
      LIMIT ${REVIEW_REQUEST_RUN_LIMIT}
    `)) as unknown as Array<{ order_id: string; order_number: string; user_id: string }>;
    return rows.map((r) => ({ orderId: r.order_id, orderNumber: r.order_number, userId: r.user_id }));
  }

  /** True when this call won the order; false when another run already has it. */
  async claim(orderId: string, now: Date): Promise<boolean> {
    const rows = (await this.db.execute(sql`
      UPDATE orders
      SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('reviewRequestSentAt', ${now.toISOString()}::text)
      WHERE id = ${orderId}::uuid
        AND NOT (COALESCE(metadata, '{}'::jsonb) ? 'reviewRequestSentAt')
      RETURNING id
    `)) as unknown as Array<{ id: string }>;
    return rows.length > 0;
  }

  async reviewableProducts(orderId: string, userId: string): Promise<ReviewableProduct[]> {
    const rows = (await this.db.execute(sql`
      SELECT p.id AS product_id, p.slug, p.name, min(oi.created_at) AS first_line
      FROM order_items oi
      JOIN product_variants pv ON pv.id = oi.variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE oi.order_id = ${orderId}::uuid
        AND p.status = 'published'
        AND p.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM reviews r
          WHERE r.user_id = ${userId}::uuid AND r.product_id = p.id AND r.deleted_at IS NULL
        )
      GROUP BY p.id, p.slug, p.name
      ORDER BY first_line ASC, p.slug ASC
      LIMIT ${REVIEW_REQUEST_MAX_PRODUCTS}
    `)) as unknown as Array<{ product_id: string; slug: string; name: string }>;
    return rows.map((r) => ({ productId: r.product_id, slug: r.slug, name: r.name.trim() }));
  }

  private async firstName(userId: string): Promise<string | null> {
    const rows = (await this.db.execute(sql`
      SELECT first_name FROM users WHERE id = ${userId}::uuid LIMIT 1
    `)) as unknown as Array<{ first_name: string | null }>;
    return rows[0]?.first_name ?? null;
  }
}
