import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AiPlatformRepository } from '../ai-platform.repository';
import { AiGatewayService } from '../gateway/ai-gateway.service';
import {
  canTransitionPromptStatus,
  diffPromptVersions,
  extractTemplateVariables,
  missingVariables,
  type PromptVersionStatus,
} from './prompt-version.utils';

@Injectable()
export class PromptService {
  constructor(
    private readonly repo: AiPlatformRepository,
    private readonly gateway: AiGatewayService,
  ) {}

  list(module?: string) {
    return this.repo.listTemplates(module);
  }

  async getDetail(slug: string) {
    const [template] = await this.repo.findTemplateBySlug(slug);
    if (!template) throw new NotFoundException('Prompt not found');
    const versions = await this.repo.listVersions(template.id);
    const production = versions.find((v) => v.status === 'production') ?? null;
    const variables = production
      ? extractTemplateVariables(production.systemPrompt, production.userPromptTemplate)
      : [];
    return { template, versions, production, variables };
  }

  async createTemplate(input: {
    slug: string;
    name: string;
    module: string;
    description?: string;
    adminId?: string;
    systemPrompt?: string;
    userPromptTemplate?: string;
    variables?: string[];
    temperature?: number;
    maxTokens?: number;
    model?: string;
    provider?: string;
  }) {
    const slug = input.slug.trim().toLowerCase();
    if (!/^[a-z0-9]+([._-][a-z0-9]+)*$/.test(slug)) {
      throw new BadRequestException('Invalid slug (use module.feature style)');
    }
    const [existing] = await this.repo.findTemplateBySlug(slug);
    if (existing) throw new ConflictException('Prompt slug already exists');

    const [template] = await this.repo.createTemplate({
      slug,
      name: input.name.trim(),
      module: input.module.trim(),
      description: input.description ?? null,
      status: 'active',
      createdBy: input.adminId ?? null,
      updatedBy: input.adminId ?? null,
    });

    const systemPrompt = input.systemPrompt ?? 'Return valid JSON only.';
    const userPromptTemplate = input.userPromptTemplate ?? 'Generate content for: {{input}}';
    const variables =
      input.variables ?? extractTemplateVariables(systemPrompt, userPromptTemplate);

    const [version] = await this.repo.createVersion({
      templateId: template!.id,
      version: 1,
      status: 'draft',
      systemPrompt,
      userPromptTemplate,
      variables,
      temperature: String(input.temperature ?? 0.4),
      maxTokens: input.maxTokens ?? 1024,
      model: input.model ?? null,
      provider: input.provider ?? null,
      responseFormat: 'json',
      createdBy: input.adminId ?? null,
      notes: 'Initial draft',
    });

    return { template, version };
  }

  async updateTemplate(
    slug: string,
    input: { name?: string; description?: string; status?: string; module?: string; adminId?: string },
  ) {
    const [template] = await this.repo.findTemplateBySlug(slug);
    if (!template) throw new NotFoundException('Prompt not found');
    const [updated] = await this.repo.updateTemplate(template.id, {
      name: input.name ?? template.name,
      description: input.description ?? template.description,
      status: input.status ?? template.status,
      module: input.module ?? template.module,
      updatedBy: input.adminId ?? null,
    });
    return updated;
  }

  async createVersion(
    slug: string,
    input: {
      fromVersionId?: string;
      systemPrompt?: string;
      userPromptTemplate?: string;
      temperature?: number;
      maxTokens?: number;
      model?: string;
      provider?: string;
      responseFormat?: string;
      notes?: string;
      adminId?: string;
    },
  ) {
    const [template] = await this.repo.findTemplateBySlug(slug);
    if (!template) throw new NotFoundException('Prompt not found');

    let base = null as Awaited<ReturnType<typeof this.repo.findVersionById>>[0] | null;
    if (input.fromVersionId) {
      const [row] = await this.repo.findVersionById(input.fromVersionId);
      if (!row || row.templateId !== template.id) {
        throw new NotFoundException('Source version not found');
      }
      base = row;
    } else {
      const [prod] = await this.repo.findProductionVersion(template.id);
      base = prod ?? null;
      if (!base) {
        const versions = await this.repo.listVersions(template.id);
        base = versions[0] ?? null;
      }
    }

    const systemPrompt = input.systemPrompt ?? base?.systemPrompt ?? 'Return valid JSON only.';
    const userPromptTemplate =
      input.userPromptTemplate ?? base?.userPromptTemplate ?? 'Generate: {{input}}';
    const variables = extractTemplateVariables(systemPrompt, userPromptTemplate);
    const next = await this.repo.nextVersionNumber(template.id);

    const [version] = await this.repo.createVersion({
      templateId: template.id,
      version: next,
      status: 'draft',
      systemPrompt,
      userPromptTemplate,
      variables,
      temperature: String(input.temperature ?? Number(base?.temperature ?? 0.4)),
      maxTokens: input.maxTokens ?? base?.maxTokens ?? 1024,
      model: input.model ?? base?.model ?? null,
      provider: input.provider ?? base?.provider ?? null,
      responseFormat: input.responseFormat ?? base?.responseFormat ?? 'json',
      createdBy: input.adminId ?? null,
      notes: input.notes ?? `Draft from v${base?.version ?? 0}`,
    });

    return version;
  }

  async updateVersion(
    slug: string,
    versionId: string,
    input: {
      systemPrompt?: string;
      userPromptTemplate?: string;
      temperature?: number;
      maxTokens?: number;
      model?: string | null;
      provider?: string | null;
      responseFormat?: string;
      notes?: string;
    },
  ) {
    const [template] = await this.repo.findTemplateBySlug(slug);
    if (!template) throw new NotFoundException('Prompt not found');
    const [version] = await this.repo.findVersionById(versionId);
    if (!version || version.templateId !== template.id) {
      throw new NotFoundException('Version not found');
    }
    if (version.status !== 'draft') {
      throw new BadRequestException('Only draft versions can be edited — create a new draft instead');
    }

    const systemPrompt = input.systemPrompt ?? version.systemPrompt;
    const userPromptTemplate = input.userPromptTemplate ?? version.userPromptTemplate;
    const variables = extractTemplateVariables(systemPrompt, userPromptTemplate);

    const [updated] = await this.repo.updateVersion(versionId, {
      systemPrompt,
      userPromptTemplate,
      variables,
      temperature:
        input.temperature != null ? String(input.temperature) : version.temperature,
      maxTokens: input.maxTokens ?? version.maxTokens,
      model: input.model === undefined ? version.model : input.model,
      provider: input.provider === undefined ? version.provider : input.provider,
      responseFormat: input.responseFormat ?? version.responseFormat,
      notes: input.notes ?? version.notes,
    });
    return updated;
  }

  async promote(slug: string, versionId: string, to: PromptVersionStatus, adminId?: string) {
    if (!['testing', 'production'].includes(to)) {
      throw new BadRequestException('Promote target must be testing or production');
    }
    const [template] = await this.repo.findTemplateBySlug(slug);
    if (!template) throw new NotFoundException('Prompt not found');
    const [version] = await this.repo.findVersionById(versionId);
    if (!version || version.templateId !== template.id) {
      throw new NotFoundException('Version not found');
    }

    const from = version.status as PromptVersionStatus;
    if (!canTransitionPromptStatus(from, to)) {
      throw new BadRequestException(`Cannot promote from ${from} to ${to}`);
    }

    if (to === 'production') {
      await this.repo.archiveProductionVersions(template.id, versionId);
    }

    const [updated] = await this.repo.updateVersion(versionId, {
      status: to,
      notes: [version.notes, `Promoted to ${to} by ${adminId ?? 'admin'}`].filter(Boolean).join(' | '),
    });
    return updated;
  }

  async rollback(slug: string, versionId: string, adminId?: string) {
    const [template] = await this.repo.findTemplateBySlug(slug);
    if (!template) throw new NotFoundException('Prompt not found');
    const [version] = await this.repo.findVersionById(versionId);
    if (!version || version.templateId !== template.id) {
      throw new NotFoundException('Version not found');
    }
    if (version.status === 'production') {
      throw new BadRequestException('Version is already production');
    }
    if (!canTransitionPromptStatus(version.status as PromptVersionStatus, 'production')) {
      // Allow rollback from archived/testing/draft by forcing archive of current prod
      if (!['archived', 'testing', 'draft'].includes(version.status)) {
        throw new BadRequestException(`Cannot rollback version in status ${version.status}`);
      }
    }

    await this.repo.archiveProductionVersions(template.id, versionId);
    const [updated] = await this.repo.updateVersion(versionId, {
      status: 'production',
      notes: [version.notes, `Rollback to production by ${adminId ?? 'admin'}`]
        .filter(Boolean)
        .join(' | '),
    });
    return updated;
  }

  async compare(slug: string, fromVersionId: string, toVersionId: string) {
    const [template] = await this.repo.findTemplateBySlug(slug);
    if (!template) throw new NotFoundException('Prompt not found');
    const [a] = await this.repo.findVersionById(fromVersionId);
    const [b] = await this.repo.findVersionById(toVersionId);
    if (!a || !b || a.templateId !== template.id || b.templateId !== template.id) {
      throw new NotFoundException('Version not found');
    }
    return {
      from: a,
      to: b,
      changes: diffPromptVersions(a, b),
      variablesFrom: extractTemplateVariables(a.systemPrompt, a.userPromptTemplate),
      variablesTo: extractTemplateVariables(b.systemPrompt, b.userPromptTemplate),
    };
  }

  async testVersion(
    slug: string,
    versionId: string,
    variables: Record<string, string | number | boolean | null | undefined>,
    adminId?: string,
  ) {
    const [template] = await this.repo.findTemplateBySlug(slug);
    if (!template) throw new NotFoundException('Prompt not found');
    const [version] = await this.repo.findVersionById(versionId);
    if (!version || version.templateId !== template.id) {
      throw new NotFoundException('Version not found');
    }

    const required = extractTemplateVariables(version.systemPrompt, version.userPromptTemplate);
    const missing = missingVariables(required, variables);
    if (missing.length) {
      throw new BadRequestException(`Missing variables: ${missing.join(', ')}`);
    }

    const result = await this.gateway.complete({
      module: template.module,
      feature: 'prompt_test',
      promptSlug: template.slug,
      promptVersionId: version.id,
      variables,
      skipCache: true,
      userId: adminId,
      metadata: { test: true, versionId: version.id },
    });

    return {
      requiredVariables: required,
      renderedPreview: {
        system: version.systemPrompt,
        // gateway already interpolates; expose declared vars
        variables,
      },
      result,
    };
  }
}
