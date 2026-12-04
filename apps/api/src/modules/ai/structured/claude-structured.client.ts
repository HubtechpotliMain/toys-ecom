import { Injectable } from '@nestjs/common';
import type Anthropic from '@anthropic-ai/sdk';
import { ClaudeClientService } from '../claude/claude-client.service';
import { claudeCostUsd, usageFromSdk } from '../claude/claude-pricing';
import type { StopKind, StructuredAiClient, StructuredRequest, StructuredResult } from './structured-ai.types';

/**
 * Claude side of the structured interface. It sends the engine's own Claude
 * params unchanged (`req.claude`), so moving an engine onto the interface
 * cannot change what Claude receives.
 */
@Injectable()
export class ClaudeStructuredClient implements StructuredAiClient {
  readonly provider = 'claude' as const;

  constructor(private readonly claude: ClaudeClientService) {}

  modelFor(req: Pick<StructuredRequest, 'claude'>): string {
    return req.claude?.model ?? this.claude.models.content;
  }

  async generate(req: StructuredRequest): Promise<StructuredResult> {
    if (!req.claude) throw new Error('Claude params are required for the Claude client');
    const model = req.claude.model;
    if (!/^claude/i.test(model)) throw new Error(`Refusing to send non-Claude model "${model}" to Anthropic`);
    const started = Date.now();
    const message = await this.claude.sdk().messages.create(req.claude);
    return claudeResult(message, model, Date.now() - started);
  }
}

export function claudeResult(message: Anthropic.Message, model: string, latencyMs: number, opts?: { batch?: boolean }): StructuredResult {
  const usage = usageFromSdk(message.usage);
  const text = message.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  return {
    provider: 'claude',
    model: message.model ?? model,
    text,
    stop: claudeStop(message.stop_reason),
    rawStopReason: message.stop_reason,
    usage: {
      inputTokens: usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens,
      cachedInputTokens: usage.cacheReadTokens,
      cacheWriteTokens: usage.cacheWriteTokens,
      outputTokens: usage.outputTokens,
    },
    costUsd: claudeCostUsd(model, usage, opts),
    latencyMs,
  };
}

function claudeStop(reason: string | null): StopKind {
  if (reason === 'end_turn' || reason === 'stop_sequence') return 'end';
  if (reason === 'max_tokens') return 'max_tokens';
  if (reason === 'refusal') return 'refusal';
  return 'other';
}
