import { Injectable } from '@nestjs/common';
import { AiGatewayService } from '../gateway/ai-gateway.service';

export type MarketingChannel = 'social' | 'email' | 'sms' | 'push' | 'homepage';

@Injectable()
export class MarketingAiService {
  constructor(private readonly gateway: AiGatewayService) {}

  async generateCampaignCopy(
    input: {
      campaignName: string;
      audience?: string;
      tone?: string;
      channel: MarketingChannel;
      productNames?: string;
      fields?: Array<'headline' | 'body' | 'cta'>;
    },
    adminUserId: string,
  ) {
    const fields = input.fields ?? ['headline', 'body', 'cta'];
    const result = await this.gateway.complete({
      module: 'marketing',
      feature: 'campaign_copy',
      promptSlug: 'marketing.campaign_copy',
      variables: {
        campaignName: input.campaignName,
        audience: input.audience ?? 'parents of young children in India',
        tone: input.tone ?? 'warm, trustworthy, premium',
        channel: input.channel,
        productNames: input.productNames ?? '',
        fields: fields.join(', '),
      },
      userId: adminUserId,
      metadata: { channel: input.channel },
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    return {
      headline: fields.includes('headline') ? (parsed.headline ?? '').trim() : undefined,
      body: fields.includes('body') ? (parsed.body ?? '').trim() : undefined,
      cta: fields.includes('cta') ? (parsed.cta ?? '').trim() : undefined,
      correlationId: result.correlationId,
    };
  }

  async generateEmailCopy(
    input: {
      subjectHint: string;
      audience?: string;
      productNames?: string;
      fields?: Array<'subject' | 'preheader' | 'body'>;
    },
    adminUserId: string,
  ) {
    const fields = input.fields ?? ['subject', 'preheader', 'body'];
    const result = await this.gateway.complete({
      module: 'marketing',
      feature: 'email_copy',
      promptSlug: 'marketing.email_copy',
      variables: {
        subjectHint: input.subjectHint,
        audience: input.audience ?? 'parents and gift buyers',
        productNames: input.productNames ?? '',
        fields: fields.join(', '),
      },
      userId: adminUserId,
      metadata: { type: 'email' },
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    return {
      subject: fields.includes('subject') ? (parsed.subject ?? '').trim() : undefined,
      preheader: fields.includes('preheader') ? (parsed.preheader ?? '').trim() : undefined,
      body: fields.includes('body') ? (parsed.body ?? '').trim() : undefined,
      correlationId: result.correlationId,
    };
  }
}
