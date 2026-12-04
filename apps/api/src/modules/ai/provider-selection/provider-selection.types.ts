import { z } from 'zod';

/**
 * Which provider writes admin AI content: Claude or OpenAI.
 *
 * Stored as one NON-public settings row (`ai.provider_selection`), never in
 * env vars, so the admin can switch without a redeploy. API keys are not part
 * of it: they stay in the Railway env vars and are never returned.
 */
export const AI_PROVIDERS = ['claude', 'openai'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

/** Tasks that can be routed separately. */
export const AI_TASKS = ['seo', 'alt_text', 'content_pack', 'product_complete', 'longform'] as const;
export type AiTask = (typeof AI_TASKS)[number];

export type TaskOverride = 'default' | AiProvider;

export const PROVIDER_SELECTION_KEY = 'ai.provider_selection';

export interface ProviderSelection {
  primary: AiProvider;
  overrides: Record<AiTask, TaskOverride>;
  /** On a permanent billing or auth error, retry once on the other provider. */
  fallbackEnabled: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

const overrideSchema = z.enum(['default', 'claude', 'openai']);

/** Body of PUT /admin/ai/provider-selection. Unknown keys are rejected. */
export const ProviderSelectionInputSchema = z
  .object({
    primary: z.enum(AI_PROVIDERS),
    overrides: z
      .object({
        seo: overrideSchema.optional(),
        alt_text: overrideSchema.optional(),
        content_pack: overrideSchema.optional(),
        product_complete: overrideSchema.optional(),
        longform: overrideSchema.optional(),
      })
      .strict()
      .optional(),
    fallbackEnabled: z.boolean().optional(),
  })
  .strict();

export type ProviderSelectionInput = z.infer<typeof ProviderSelectionInputSchema>;

export function defaultOverrides(): Record<AiTask, TaskOverride> {
  return { seo: 'default', alt_text: 'default', content_pack: 'default', product_complete: 'default', longform: 'default' };
}

/**
 * The selection used when nothing has been saved: Claude when it is
 * configured (today's behaviour), otherwise OpenAI. Fallback on.
 */
export function defaultSelection(claudeConfigured: boolean): ProviderSelection {
  return { primary: claudeConfigured ? 'claude' : 'openai', overrides: defaultOverrides(), fallbackEnabled: true, updatedAt: null, updatedBy: null };
}

/** Reads a stored value leniently: anything unrecognised falls back to the defaults. */
export function normaliseSelection(raw: unknown, claudeConfigured: boolean): ProviderSelection {
  const base = defaultSelection(claudeConfigured);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const primary = AI_PROVIDERS.includes(r.primary as AiProvider) ? (r.primary as AiProvider) : base.primary;
  const overrides = defaultOverrides();
  const rawOverrides = (r.overrides ?? {}) as Record<string, unknown>;
  for (const task of AI_TASKS) {
    const v = rawOverrides[task];
    if (v === 'default' || v === 'claude' || v === 'openai') overrides[task] = v;
  }
  return {
    primary,
    overrides,
    fallbackEnabled: typeof r.fallbackEnabled === 'boolean' ? r.fallbackEnabled : base.fallbackEnabled,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : null,
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : null,
  };
}

/** Applies a validated PUT body on top of the current selection. */
export function mergeSelection(current: ProviderSelection, input: ProviderSelectionInput): ProviderSelection {
  return {
    primary: input.primary,
    overrides: { ...current.overrides, ...(input.overrides ?? {}) },
    fallbackEnabled: input.fallbackEnabled ?? current.fallbackEnabled,
  };
}

/** The provider a task uses under this selection (before checking it is usable). */
export function providerForTask(selection: ProviderSelection, task: AiTask): AiProvider {
  const o = selection.overrides[task];
  return o === 'claude' || o === 'openai' ? o : selection.primary;
}

export function otherProvider(p: AiProvider): AiProvider {
  return p === 'claude' ? 'openai' : 'claude';
}

export const PROVIDER_LABEL: Record<AiProvider, string> = { claude: 'Claude', openai: 'OpenAI' };

/** Gateway module → task. Modules not listed (customer chat, search…) are never re-routed. */
export const GATEWAY_MODULE_TASK: Readonly<Record<string, AiTask>> = {
  seo: 'seo',
  product: 'product_complete',
  cms: 'longform',
};
