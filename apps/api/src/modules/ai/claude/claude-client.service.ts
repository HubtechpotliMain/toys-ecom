import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { AppConfigService } from '../../../config/config.service';

/**
 * Thin owner of the Anthropic SDK client.
 *
 * Claude is deliberately NOT registered in the gateway's provider failover
 * chain. Every Claude call goes through ClaudeContentService, which checks the
 * spend cap first; a gateway fallback would bypass that check and could spend
 * the promotional credit on customer chat.
 *
 * The API key is read from config and never logged or returned.
 */
@Injectable()
export class ClaudeClientService {
  private client: Anthropic | null = null;

  constructor(private readonly config: AppConfigService) {}

  get enabled(): boolean {
    return this.config.ai.enabled && this.config.ai.claudeEnabled;
  }

  get models() {
    const ai = this.config.ai;
    return { content: ai.claudeContentModel, vision: ai.claudeVisionModel, judge: ai.claudeJudgeModel };
  }

  sdk(): Anthropic {
    if (!this.enabled) {
      throw new ServiceUnavailableException(
        'Claude is not enabled. Set ANTHROPIC_API_KEY and AI_CLAUDE_ENABLED=true on the API service.',
      );
    }
    if (!this.client) {
      this.client = new Anthropic({
        apiKey: this.config.ai.anthropicApiKey,
        // Long structured outputs with thinking can take a while; batches are async anyway.
        timeout: 180_000,
        maxRetries: 2,
      });
    }
    return this.client;
  }
}
