import { Injectable } from '@nestjs/common';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import { SupportService } from '../../support/support.service';

@Injectable()
export class SupportAssistantService {
  constructor(
    private readonly gateway: AiGatewayService,
    private readonly support: SupportService,
  ) {}

  async assist(message: string, orderContext: string | undefined, userId?: string) {
    const result = await this.gateway.complete({
      module: 'support',
      feature: 'faq_assistant',
      promptSlug: 'support.faq_assistant',
      variables: {
        message,
        orderContext: orderContext ?? 'No order context provided',
      },
      userId,
      metadata: { actor: 'customer' },
      skipCache: true,
    });

    const parsed = (result.parsed ?? {}) as Record<string, unknown>;
    const reply =
      typeof parsed.reply === 'string'
        ? parsed.reply
        : typeof parsed.answer === 'string'
          ? parsed.answer
          : result.content;

    return {
      reply: String(reply).trim(),
      escalate: Boolean(parsed.escalate),
      suggestedSubject:
        typeof parsed.suggest_subject === 'string' ? parsed.suggest_subject : undefined,
      correlationId: result.correlationId,
    };
  }

  async escalate(input: {
    email: string;
    message: string;
    subject?: string;
    userId?: string;
    aiSummary?: string;
  }) {
    const subject = input.subject ?? 'Support request (AI escalated)';
    const body = input.aiSummary
      ? `${input.aiSummary}\n\n---\nCustomer message:\n${input.message}`
      : input.message;
    const ticket = await this.support.createTicket({
      email: input.email,
      subject,
      message: body,
      userId: input.userId,
    });
    return { ticket, escalated: true };
  }
}
