import { Injectable } from '@nestjs/common';
import { ShoppingAssistantService } from '../../ai/customer/shopping-assistant.service';
import { CxEventPublisher } from '../events/cx-event.publisher';

@Injectable()
export class AssistantGatewayService {
  constructor(
    private readonly assistant: ShoppingAssistantService,
    private readonly events: CxEventPublisher,
  ) {}

  async chat(
    message: string,
    opts: {
      userId?: string;
      guestId?: string;
      context?: string;
      intent?: 'gift' | 'toy_finder' | 'age' | 'budget' | 'learning' | 'festival' | 'birthday' | 'compare' | 'general';
    } = {},
  ) {
    const intentHint = opts.intent && opts.intent !== 'general' ? `Intent: ${opts.intent}. ` : '';
    const context = `${intentHint}${opts.context ?? ''}`.trim();

    const result = await this.assistant.chat(message, context || undefined, opts.userId);

    this.events.emit({
      eventType: 'assistant.used',
      userId: opts.userId,
      guestId: opts.guestId,
      payload: { intent: opts.intent ?? 'general', correlationId: result.correlationId },
    });

    return result;
  }
}
