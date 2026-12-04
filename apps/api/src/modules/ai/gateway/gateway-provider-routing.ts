import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../../config/config.service';
import { isOpenAiModel } from '../providers/model-compat';
import { ProviderSelectionService } from '../provider-selection/provider-selection.service';
import { GATEWAY_MODULE_TASK, type AiProvider, type AiTask } from '../provider-selection/provider-selection.types';
import type { AiGatewayRequest, PreparedAiRequest } from './gateway.types';

/** OpenAI task config used for a gateway task. */
const OPENAI_TASK = { seo: 'seo', product_complete: 'default', longform: 'longform', alt_text: 'alt_text', content_pack: 'content' } as const;

export interface GatewayRoute {
  task: AiTask;
  provider: AiProvider;
  fallbackEnabled: boolean;
  /** Set when the selected provider was unusable and the other one was chosen. */
  fellBackFrom?: AiProvider;
}

/**
 * Applies the AI Settings selection to gateway requests from admin modules
 * (seo, product, cms). Every other module (customer chat, search, support…)
 * is left exactly as it was: plan() returns null for them, and for any
 * request that names its provider explicitly.
 */
@Injectable()
export class GatewayProviderRouting {
  constructor(
    private readonly selection: ProviderSelectionService,
    private readonly config: AppConfigService,
  ) {}

  /** The route for this request, or null when the selection does not apply. Throws AI_PROVIDER_NOT_CONFIGURED. */
  async plan(request: Pick<AiGatewayRequest, 'module' | 'provider'>): Promise<GatewayRoute | null> {
    const task = GATEWAY_MODULE_TASK[request.module];
    if (!task || request.provider) return null;
    const r = await this.selection.resolve(task);
    return { task, provider: r.provider, fallbackEnabled: r.fallbackEnabled, ...(r.fellBackFrom ? { fellBackFrom: r.fellBackFrom } : {}) };
  }

  /** Points the OpenAI/Gemini chain at OpenAI first, with the task's model and reasoning effort. */
  applyOpenAi(prepared: PreparedAiRequest, task: AiTask) {
    const cfg = this.config.ai.openaiTasks.tasks[OPENAI_TASK[task]];
    prepared.preferredProvider = 'openai';
    if (!prepared.model || !isOpenAiModel(prepared.model)) prepared.model = cfg.model;
    prepared.reasoningEffort = cfg.effort;
  }
}
