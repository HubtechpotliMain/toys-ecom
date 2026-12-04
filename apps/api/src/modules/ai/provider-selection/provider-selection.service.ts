import { HttpException, HttpStatus, Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, settings } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';
import { ProviderHealthService } from '../structured/provider-health.service';
import {
  PROVIDER_LABEL,
  PROVIDER_SELECTION_KEY,
  mergeSelection,
  normaliseSelection,
  otherProvider,
  providerForTask,
  type AiProvider,
  type AiTask,
  type ProviderSelection,
  type ProviderSelectionInput,
} from './provider-selection.types';

/** Every API instance and the worker re-read the selection at least this often. */
const CACHE_MS = 15_000;

export const AI_PROVIDER_NOT_CONFIGURED = 'AI_PROVIDER_NOT_CONFIGURED';

export interface ResolvedProvider {
  provider: AiProvider;
  /** The selected provider was unusable and fallback chose this one. */
  fellBackFrom?: AiProvider;
  fallbackEnabled: boolean;
}

/**
 * Reads and saves the admin's provider choice and answers "which provider
 * does this task use right now?".
 *
 * The selection lives in the settings table with isPublic=false (never served
 * by /settings/public). Keys are never part of it: "configured" only says
 * whether the env var is set.
 */
@Injectable()
export class ProviderSelectionService implements OnModuleInit {
  private readonly logger = new Logger(ProviderSelectionService.name);
  private cached: { value: ProviderSelection; at: number } | null = null;

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly config: AppConfigService,
    private readonly health: ProviderHealthService,
  ) {}

  onModuleInit() {
    for (const problem of this.config.ai.openaiTasks.problems) {
      this.logger.error(`[startup] OpenAI task config: ${problem}`);
    }
  }

  /** Whether the provider's key and switches are set (not whether it has credit). */
  configured(provider: AiProvider): boolean {
    const ai = this.config.ai;
    if (!ai.enabled) return false;
    return provider === 'claude' ? ai.claudeEnabled : Boolean(ai.openaiApiKey);
  }

  /** Configured and not stopped by an open billing/auth breaker. */
  usable(provider: AiProvider): boolean {
    return this.configured(provider) && !this.health.open(provider);
  }

  async get(): Promise<ProviderSelection> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.value;
    let raw: unknown = null;
    try {
      const [row] = await this.drizzle.db.select().from(settings).where(eq(settings.key, PROVIDER_SELECTION_KEY)).limit(1);
      raw = row?.value ? JSON.parse(row.value) : null;
    } catch (err) {
      // A read failure must not stop AI work: fall back to the defaults, briefly.
      this.logger.warn(`Provider selection read failed, using defaults: ${err instanceof Error ? err.message : String(err)}`);
    }
    const value = normaliseSelection(raw, this.configured('claude'));
    this.cached = { value, at: Date.now() };
    return value;
  }

  async save(input: ProviderSelectionInput, adminUserId?: string): Promise<{ before: ProviderSelection; after: ProviderSelection }> {
    const before = await this.get();
    const merged = mergeSelection(before, input);
    const after: ProviderSelection = { ...merged, updatedAt: new Date().toISOString(), updatedBy: adminUserId ?? null };
    await this.drizzle.db
      .insert(settings)
      .values({
        key: PROVIDER_SELECTION_KEY,
        value: JSON.stringify(after),
        type: 'json',
        description: 'Admin AI provider selection (Claude or OpenAI). Not public.',
        isPublic: false,
      } as typeof settings.$inferInsert)
      .onConflictDoUpdate({
        target: settings.key,
        set: { value: JSON.stringify(after), type: 'json', isPublic: false, updatedAt: new Date() },
      });
    this.cached = { value: after, at: Date.now() };
    return { before, after };
  }

  /** For tests and after a save on another instance. */
  invalidate() {
    this.cached = null;
  }

  /** The selected provider for a task, before usability checks. */
  async selectedFor(task: AiTask): Promise<AiProvider> {
    return providerForTask(await this.get(), task);
  }

  /**
   * The provider this task should call now. When the selected provider is not
   * usable, the other one is used if fallback is on and it is usable;
   * otherwise this throws AI_PROVIDER_NOT_CONFIGURED with a message the admin
   * can act on.
   */
  async resolve(task: AiTask): Promise<ResolvedProvider> {
    const selection = await this.get();
    const selected = providerForTask(selection, task);
    if (this.usable(selected)) return { provider: selected, fallbackEnabled: selection.fallbackEnabled };
    const other = otherProvider(selected);
    if (selection.fallbackEnabled && this.usable(other)) {
      return { provider: other, fellBackFrom: selected, fallbackEnabled: true };
    }
    throw providerNotConfigured(selected, this.unusableReason(selected));
  }

  /** Why a provider cannot be used right now, in admin words. */
  unusableReason(provider: AiProvider): string {
    const label = PROVIDER_LABEL[provider];
    if (!this.config.ai.enabled) return 'AI features are disabled (AI_ENABLED=false).';
    if (!this.configured(provider)) {
      return provider === 'claude'
        ? 'Claude is not configured: set ANTHROPIC_API_KEY and AI_CLAUDE_ENABLED=true on the API and worker services.'
        : 'OpenAI is not configured: set OPENAI_API_KEY on the API and worker services.';
    }
    const open = this.health.open(provider);
    if (open?.kind === 'billing') {
      return `${label} credit exhausted — switch to ${PROVIDER_LABEL[otherProvider(provider)]} in AI Settings, or add credit and use Test connection.`;
    }
    if (open?.kind === 'auth') return `${label} rejected the API key — check it on Railway, then use Test connection.`;
    return `${label} is unavailable.`;
  }
}

export function providerNotConfigured(provider: AiProvider, message: string): HttpException {
  return new HttpException({ statusCode: 503, code: AI_PROVIDER_NOT_CONFIGURED, provider, message }, HttpStatus.SERVICE_UNAVAILABLE);
}
