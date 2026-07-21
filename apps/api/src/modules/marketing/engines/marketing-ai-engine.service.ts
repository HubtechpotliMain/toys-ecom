import { Injectable } from '@nestjs/common';
import { AiGatewayService } from '../../ai/gateway/ai-gateway.service';
import { MarketingAiService, type MarketingChannel } from '../../ai/services/marketing-ai.service';

@Injectable()
export class MarketingAiEngineService {
  constructor(
    private readonly marketingAi: MarketingAiService,
    private readonly gateway: AiGatewayService,
  ) {}

  generateCampaignCopy(
    input: Parameters<MarketingAiService['generateCampaignCopy']>[0],
    adminUserId: string,
  ) {
    return this.marketingAi.generateCampaignCopy(input, adminUserId);
  }

  generateEmailCopy(
    input: Parameters<MarketingAiService['generateEmailCopy']>[0],
    adminUserId: string,
  ) {
    return this.marketingAi.generateEmailCopy(input, adminUserId);
  }

  /** AI-suggested customer segments based on store context */
  async suggestSegments(input: {
    goal: string;
    existingSegments?: string;
  }, adminUserId: string) {
    const result = await this.gateway.complete({
      module: 'marketing',
      feature: 'segment_suggestions',
      promptSlug: 'marketing.campaign_copy',
      variables: {
        campaignName: `Segment suggestions: ${input.goal}`,
        audience: input.existingSegments ?? 'none defined yet',
        tone: 'analytical, actionable',
        channel: 'email' as MarketingChannel,
        productNames: '',
        fields: 'headline, body',
      },
      userId: adminUserId,
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    return {
      suggestions: (parsed.body ?? parsed.headline ?? result.content ?? '').split('\n').filter(Boolean),
      correlationId: result.correlationId,
    };
  }

  /** AI offer/coupon recommendations for a campaign goal */
  async suggestOffers(input: {
    goal: string;
    averageOrderValue?: string;
    topCategories?: string;
  }, adminUserId: string) {
    const result = await this.gateway.complete({
      module: 'marketing',
      feature: 'offer_suggestions',
      promptSlug: 'marketing.campaign_copy',
      variables: {
        campaignName: input.goal,
        audience: `AOV ${input.averageOrderValue ?? 'unknown'}, categories: ${input.topCategories ?? 'general'}`,
        tone: 'data-driven, concise',
        channel: 'email',
        productNames: input.topCategories ?? '',
        fields: 'headline, body, cta',
      },
      userId: adminUserId,
    });

    const parsed = (result.parsed ?? {}) as Record<string, string>;
    return {
      headline: parsed.headline,
      recommendations: parsed.body,
      cta: parsed.cta,
      correlationId: result.correlationId,
    };
  }

  /** Full AI campaign package: copy + channel recommendations */
  async generateCampaignPackage(input: {
    name: string;
    goal: string;
    audience?: string;
    channels?: MarketingChannel[];
  }, adminUserId: string) {
    const channels = input.channels ?? ['email', 'sms'];
    const copies = await Promise.all(
      channels.map((channel) =>
        this.marketingAi.generateCampaignCopy({
          campaignName: input.name,
          audience: input.audience ?? input.goal,
          channel,
          tone: 'warm, trustworthy, premium',
        }, adminUserId),
      ),
    );

    const emailCopy = channels.includes('email')
      ? await this.marketingAi.generateEmailCopy({
          subjectHint: input.name,
          audience: input.audience,
        }, adminUserId)
      : null;

    return {
      campaignName: input.name,
      goal: input.goal,
      channelCopies: channels.map((channel, i) => ({ channel, ...copies[i] })),
      email: emailCopy,
    };
  }
}
