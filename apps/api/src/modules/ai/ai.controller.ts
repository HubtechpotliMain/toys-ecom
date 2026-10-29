import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { AiService } from './ai.service';

@ApiTags('ai')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @RequirePermissions('ai:seo:write')
  @Post('seo/generate')
  generate(@Body() body: Record<string, unknown>, @CurrentUser() admin: JwtPayload) {
    const entityType = String(body.entityType ?? '');
    const entityId = String(body.entityId ?? '');
    const fields = Array.isArray(body.fields) ? (body.fields as string[]) : [];

    if (entityType === 'product') {
      return this.ai.generateSeo(
        { entityType: 'product', entityId, fields: fields as never },
        admin.sub,
      );
    }
    if (entityType === 'product_image') {
      return this.ai.generateSeo(
        {
          entityType: 'product_image',
          entityId,
          fields: fields as Array<'alt_text'>,
          context: (body.context as { productName?: string; productSlug?: string }) ?? undefined,
        },
        admin.sub,
      );
    }
    throw new BadRequestException('Unsupported entityType');
  }

  @RequirePermissions('ai:seo:write')
  @Get('content/pending')
  pending(@Query('limit') limit?: string) {
    return this.ai.listPending(limit ? Number(limit) : 50);
  }

  @RequirePermissions('ai:content:approve')
  @Patch('content/:id/approve')
  approve(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.ai.approve(id, admin.sub);
  }

  @RequirePermissions('ai:content:approve')
  @Patch('content/:id/reject')
  reject(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.ai.reject(id, admin.sub);
  }
}

