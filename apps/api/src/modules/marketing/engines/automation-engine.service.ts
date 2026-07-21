import { Injectable, Logger } from '@nestjs/common';
import { NotificationDispatchService } from '../../notifications/notification-dispatch.service';
import { MarketingRepository } from '../marketing.repository';
import { SegmentEngineService } from './segment-engine.service';
import { ConversionTrackerService } from './conversion-tracker.service';
import type { AutomationStepConfig, MarketingEventType } from '../events/marketing-event.types';

interface StoredEvent {
  id: string;
  eventType: string;
  userId: string | null;
  payload: Record<string, unknown>;
}

@Injectable()
export class AutomationEngineService {
  private readonly logger = new Logger(AutomationEngineService.name);

  constructor(
    private readonly repo: MarketingRepository,
    private readonly segments: SegmentEngineService,
    private readonly dispatch: NotificationDispatchService,
    private readonly conversions: ConversionTrackerService,
  ) {}

  async processEvent(event: StoredEvent) {
    const workflows = await this.repo.findActiveWorkflowsByTrigger(event.eventType);

    for (const workflow of workflows) {
      await this.executeWorkflow(workflow.id, event);
    }

    await this.runBuiltInHandlers(event.eventType as MarketingEventType, event);
  }

  async handleCartAbandonmentCheck(data: { cartId: string; userId?: string }) {
    const cart = await this.repo.findCartForAbandonment(data.cartId);
    if (!cart || !cart.itemCount || cart.itemCount <= 0) return;
    if (!data.userId) return;

    const recentOrder = await this.repo.hasRecentOrder(data.userId, 24);
    if (recentOrder) return;

    await this.repo.insertEvent({
      eventType: 'cart.abandoned',
      userId: data.userId,
      payload: {
        cartId: data.cartId,
        itemCount: cart.itemCount,
        subtotal: cart.subtotal,
      },
    }).then(async ([row]) => {
      if (row) {
        await this.processEvent({
          id: row.id,
          eventType: row.eventType,
          userId: row.userId,
          payload: (row.payload ?? {}) as Record<string, unknown>,
        });
        await this.repo.markEventProcessed(row.id);
      }
    });
  }

  private async executeWorkflow(workflowId: string, event: StoredEvent) {
    const steps = await this.repo.findWorkflowSteps(workflowId);
    const [run] = await this.repo.createAutomationRun({
      workflowId,
      userId: event.userId,
      triggerEvent: event.eventType,
      triggerPayload: event.payload,
      status: 'running',
    });

    try {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!;
        if (step.delayMinutes > 0 && i > 0) {
          await new Promise((r) => setTimeout(r, Math.min(step.delayMinutes, 5) * 60 * 1000));
        }
        await this.executeStep(step.stepType, step.stepConfig as AutomationStepConfig, event);
        await this.repo.updateAutomationRun(run!.id, { currentStepIndex: i + 1 });
      }
      await this.repo.updateAutomationRun(run!.id, { status: 'completed', completedAt: new Date() });
    } catch (err) {
      await this.repo.updateAutomationRun(run!.id, {
        status: 'failed',
        lastError: String(err),
        completedAt: new Date(),
      });
      this.logger.error(`Workflow ${workflowId} failed`, err);
    }
  }

  private async executeStep(stepType: string, config: AutomationStepConfig, event: StoredEvent) {
    switch (stepType) {
      case 'send_notification':
        await this.sendNotification(config, event);
        break;
      case 'add_to_segment':
        if (config.segmentSlug && event.userId) {
          await this.segments.addUserToSegmentBySlug(event.userId, config.segmentSlug);
        }
        break;
      case 'track_conversion':
        await this.conversions.track({
          userId: event.userId ?? undefined,
          eventType: event.eventType,
          metadata: event.payload,
        });
        break;
      default:
        this.logger.debug(`Unknown step type: ${stepType}`);
    }
  }

  private async sendNotification(config: AutomationStepConfig, event: StoredEvent) {
    if (!event.userId) return;

    const user = await this.repo.findUserById(event.userId);
    const firstName = user?.firstName ?? 'there';
    const title = this.interpolate(config.title ?? 'Update from Khilona Junction', { firstName, ...event.payload });
    const message = this.interpolate(config.message ?? '', { firstName, ...event.payload });

    await this.dispatch.dispatch({
      userId: event.userId,
      title,
      message,
      type: `marketing_${event.eventType.replace(/\./g, '_')}`,
      linkUrl: config.linkUrl,
      email: config.emailSubject ? {
        subject: this.interpolate(config.emailSubject, { firstName, ...event.payload }),
        html: this.interpolate(config.emailBody ?? message, { firstName, ...event.payload }),
      } : undefined,
      sms: user?.phone && config.smsMessage ? {
        phone: user.phone,
        message: this.interpolate(config.smsMessage, { firstName, ...event.payload }),
      } : undefined,
    });
  }

  private interpolate(template: string, vars: Record<string, unknown>) {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? ''));
  }

  /** Built-in handlers when no DB workflow exists */
  private async runBuiltInHandlers(eventType: MarketingEventType, event: StoredEvent) {
    if (!event.userId) return;

    switch (eventType) {
      case 'customer.registered':
        await this.segments.addUserToSegmentBySlug(event.userId, 'new-customers');
        break;
      case 'order.placed':
        await this.segments.addUserToSegmentBySlug(event.userId, 'returning-customers');
        await this.conversions.track({
          userId: event.userId,
          eventType: 'order.placed',
          revenue: String(event.payload.totalAmount ?? '0'),
          metadata: event.payload,
        });
        break;
      case 'order.delivered':
        await this.conversions.track({
          userId: event.userId,
          eventType: 'order.delivered',
          metadata: event.payload,
        });
        break;
      default:
        break;
    }
  }
}
