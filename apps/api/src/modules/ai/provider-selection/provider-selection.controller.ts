import { BadRequestException, Body, Controller, Get, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../../common/decorators';
import { CurrentUser, type JwtPayload } from '../../../common/decorators/current-user.decorator';
import { AuditService } from '../../audit/audit.service';
import { AppConfigService } from '../../../config/config.service';
import { ClaudeClientService } from '../claude/claude-client.service';
import { classifyAiError } from '../claude/alt-gallery/openai-errors';
import { OpenAiStructuredClient } from '../structured/openai-structured.client';
import { ProviderHealthService } from '../structured/provider-health.service';
import { ProviderSelectionService } from './provider-selection.service';
import { AI_PROVIDERS, AI_TASKS, ProviderSelectionInputSchema, providerForTask, type AiProvider } from './provider-selection.types';
import { effortFor } from '../../../config/openai-tasks';

/**
 * AI Settings: which provider (Claude or OpenAI) writes admin AI content.
 * Keys are never read, stored or returned here: "keySet" only says whether
 * the Railway env var exists.
 */
@ApiTags('ai-settings')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/ai/provider-selection')
export class ProviderSelectionController {
  constructor(
    private readonly selection: ProviderSelectionService,
    private readonly health: ProviderHealthService,
    private readonly config: AppConfigService,
    private readonly claude: ClaudeClientService,
    private readonly openai: OpenAiStructuredClient,
    private readonly audit: AuditService,
  ) {}

  @RequirePermissions('ai:provider')
  @Get()
  async get(@CurrentUser() admin: JwtPayload) {
    const selection = await this.selection.get();
    const effective: Record<string, { selected: AiProvider; provider: AiProvider | null; fellBackFrom?: AiProvider; problem?: string }> = {};
    for (const task of AI_TASKS) {
      const selected = providerForTask(selection, task);
      try {
        const r = await this.selection.resolve(task);
        effective[task] = { selected, provider: r.provider, ...(r.fellBackFrom ? { fellBackFrom: r.fellBackFrom } : {}) };
      } catch (err) {
        effective[task] = { selected, provider: null, problem: err instanceof Error ? err.message : String(err) };
      }
    }
    this.audit.recordSafe({ adminUserId: admin.sub, email: admin.email, role: admin.role }, { action: 'ai_provider_selection_viewed', entityType: 'settings', module: 'ai' });
    return { selection, providers: Object.fromEntries(AI_PROVIDERS.map((p) => [p, this.status(p)])), effective };
  }

  /**
   * Which provider each task will use right now, for the hints on the upload,
   * wizard, Media Library and bulk pages. Read-only, no models or errors, and
   * not audited (it is shown on ordinary pages).
   */
  @RequirePermissions('ai:read')
  @Get('effective')
  async effective() {
    const selection = await this.selection.get();
    const tasks: Record<string, { provider: AiProvider | null; fellBackFrom?: AiProvider; problem?: string }> = {};
    for (const task of AI_TASKS) {
      try {
        const r = await this.selection.resolve(task);
        tasks[task] = { provider: r.provider, ...(r.fellBackFrom ? { fellBackFrom: r.fellBackFrom } : {}) };
      } catch (err) {
        tasks[task] = { provider: null, problem: err instanceof Error ? err.message : String(err) };
      }
    }
    return { primary: selection.primary, fallbackEnabled: selection.fallbackEnabled, tasks };
  }

  @RequirePermissions('ai:provider')
  @Put()
  async put(@Body() body: unknown, @CurrentUser() admin: JwtPayload) {
    const parsed = ProviderSelectionInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
    }
    const { before, after } = await this.selection.save(parsed.data, admin.sub);
    this.audit.recordSafe(
      { adminUserId: admin.sub, email: admin.email, role: admin.role },
      { action: 'ai_provider_selection_updated', entityType: 'settings', entityId: undefined, module: 'ai', oldValues: strip(before), newValues: strip(after) },
    );
    return this.get(admin);
  }

  /** One tiny call to a provider; ok, error kind and latency. Never returns the key. */
  @RequirePermissions('ai:provider')
  @Post('test')
  async test(@Body() body: { provider?: unknown }, @CurrentUser() admin: JwtPayload) {
    const provider = body?.provider;
    if (provider !== 'claude' && provider !== 'openai') throw new BadRequestException('provider must be "claude" or "openai"');
    const started = Date.now();
    let model = '';
    let result: { ok: boolean; provider: AiProvider; model: string; latencyMs: number; errorKind?: string; message?: string };
    try {
      if (!this.selection.configured(provider)) throw new BadRequestException(this.selection.unusableReason(provider));
      if (provider === 'claude') {
        model = this.claude.models.content;
        await this.claude.sdk().messages.create({ model, max_tokens: 16, messages: [{ role: 'user', content: 'Reply with OK.' }] });
      } else {
        model = this.config.ai.openaiTasks.tasks.default.model;
        await this.openai.sdk().chat.completions.create({
          model,
          messages: [{ role: 'user', content: 'Reply with OK.' }],
          max_completion_tokens: 16,
          reasoning_effort: effortFor(model, 'low') as never,
        });
      }
      this.health.recordSuccess(provider);
      result = { ok: true, provider, model, latencyMs: Date.now() - started };
    } catch (err) {
      const info = err instanceof BadRequestException ? { kind: 'not_configured', message: err.message } : classifyAiError(provider, err);
      if (!(err instanceof BadRequestException)) this.health.recordFailure(provider, info as ReturnType<typeof classifyAiError>);
      result = { ok: false, provider, model, latencyMs: Date.now() - started, errorKind: info.kind, message: info.message };
    }
    this.audit.recordSafe(
      { adminUserId: admin.sub, email: admin.email, role: admin.role },
      { action: 'ai_provider_tested', entityType: 'settings', module: 'ai', newValues: { provider, ok: result.ok, errorKind: result.errorKind ?? null, latencyMs: result.latencyMs } },
    );
    return result;
  }

  private status(p: AiProvider) {
    const ai = this.config.ai;
    const open = this.health.open(p);
    return {
      keySet: p === 'claude' ? Boolean(ai.anthropicApiKey) : Boolean(ai.openaiApiKey),
      configured: this.selection.configured(p),
      usable: this.selection.usable(p),
      ...(p === 'claude' ? { claudeEnabledFlag: ai.claudeEnabled } : {}),
      models:
        p === 'claude'
          ? { content: ai.claudeContentModel, vision: ai.claudeVisionModel, altText: ai.altModel }
          : Object.fromEntries(Object.entries(ai.openaiTasks.tasks).map(([k, v]) => [k, `${v.model} (${v.effort})`])),
      ...(p === 'openai' ? { visionDetail: ai.openaiVisionDetail, configProblems: ai.openaiTasks.problems } : {}),
      lastError: this.health.lastError(p),
      breaker: open ? { kind: open.kind, openUntil: new Date(open.openUntil).toISOString(), message: open.message } : null,
      reason: this.selection.usable(p) ? null : this.selection.unusableReason(p),
    };
  }
}

function strip(s: { primary: string; overrides: object; fallbackEnabled: boolean }) {
  return { primary: s.primary, overrides: s.overrides, fallbackEnabled: s.fallbackEnabled };
}
