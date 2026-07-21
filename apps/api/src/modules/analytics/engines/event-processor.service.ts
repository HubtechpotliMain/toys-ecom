import { Injectable, Logger } from '@nestjs/common';
import { AnalyticsRepository } from '../analytics.repository';
import { FUNNEL_STEP_BY_EVENT } from '../analytics.constants';

@Injectable()
export class EventProcessorService {
  private readonly logger = new Logger(EventProcessorService.name);

  constructor(private readonly repo: AnalyticsRepository) {}

  async process(eventId: string) {
    const event = await this.repo.findEventById(eventId);
    if (!event || event.processedAt) return;

    try {
      const date = event.occurredAt.toISOString().slice(0, 10);
      const props = (event.metadata ?? {}) as Record<string, unknown>;
      const brandId = event.brandId;

      const funnel = FUNNEL_STEP_BY_EVENT[event.eventName];
      if (funnel) {
        await this.repo.incrementFunnelStep(date, funnel.funnel, funnel.step);
      }

      switch (event.eventName) {
        case 'product.viewed': {
          const productId = String(props.productId ?? '');
          if (productId) await this.repo.incrementProductDaily(productId, date, 'views');
          await this.repo.incrementKpiDaily({ date, metricKey: 'product_views', brandId, delta: 1 });
          break;
        }
        case 'cart.item_added': {
          const productId = String(props.productId ?? '');
          if (productId) await this.repo.incrementProductDaily(productId, date, 'addToCarts');
          await this.repo.incrementKpiDaily({ date, metricKey: 'add_to_carts', brandId, delta: 1 });
          break;
        }
        case 'wishlist.added': {
          const productId = String(props.productId ?? '');
          if (productId) await this.repo.incrementProductDaily(productId, date, 'wishlistAdds');
          break;
        }
        case 'order.placed': {
          const productIds = Array.isArray(props.productIds) ? props.productIds : [];
          for (const pid of productIds) {
            if (typeof pid === 'string') {
              await this.repo.incrementProductDaily(pid, date, 'purchases');
            }
          }
          await this.repo.incrementKpiDaily({ date, metricKey: 'orders', brandId, delta: 1 });
          break;
        }
        case 'return.requested': {
          const productId = String(props.productId ?? '');
          if (productId) await this.repo.incrementProductDaily(productId, date, 'returns');
          await this.repo.incrementKpiDaily({ date, metricKey: 'returns', brandId, delta: 1 });
          break;
        }
        case 'refund.issued': {
          const productId = String(props.productId ?? '');
          if (productId) await this.repo.incrementProductDaily(productId, date, 'refunds');
          await this.repo.incrementKpiDaily({ date, metricKey: 'refunds', brandId, delta: 1 });
          break;
        }
        case 'search.performed': {
          const query = String(props.query ?? props.q ?? '').trim();
          if (query) {
            const zero = Number(props.resultCount ?? 1) === 0 ? 1 : 0;
            await this.repo.upsertSearchDaily(date, query, { searches: 1, zero });
          }
          await this.repo.incrementKpiDaily({ date, metricKey: 'searches', brandId, delta: 1 });
          break;
        }
        case 'search.clicked': {
          const query = String(props.query ?? props.q ?? '').trim();
          if (query) await this.repo.upsertSearchDaily(date, query, { clicks: 1 });
          break;
        }
        case 'customer.registered': {
          await this.repo.incrementKpiDaily({ date, metricKey: 'customers', brandId, delta: 1 });
          break;
        }
        default:
          break;
      }

      await this.repo.markEventProcessed(eventId);
    } catch (err) {
      this.logger.error(`Failed processing analytics event ${eventId}`, err);
      throw err;
    }
  }
}
