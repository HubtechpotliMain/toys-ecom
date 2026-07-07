import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { MediaService } from './media.service';
import { IsInt, IsString, Max, Min } from 'class-validator';

class PresignDto { @IsString() filename!: string; @IsString() contentType!: string; @IsInt() @Min(1) @Max(10485760) size!: number; }
class CommitDto {
  @IsString() key!: string;
  @IsString() publicUrl!: string;
  @IsString() filename!: string;
  @IsString() contentType!: string;
  @IsInt() @Min(1) @Max(10485760) size!: number;
}
class RenameDto { @IsString() filename!: string; }

@ApiTags('media')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @RequirePermissions('media:read')
  @Get()
  list(@Query('q') q?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.media.list(q, page ? Number(page) : 1, limit ? Number(limit) : 50);
  }

  @RequirePermissions('media:write') @Post('presign') presign(@Body() dto: PresignDto) {
    return this.media.getPresignedUrl(dto.filename, dto.contentType, dto.size);
  }

  @RequirePermissions('media:write')
  @Post('commit')
  commit(@Body() dto: CommitDto, @CurrentUser() admin: JwtPayload) {
    return this.media.commitUpload({
      key: dto.key,
      publicUrl: dto.publicUrl,
      filename: dto.filename,
      originalFilename: dto.filename,
      contentType: dto.contentType,
      size: dto.size,
      createdBy: admin.sub,
    });
  }

  @RequirePermissions('media:write')
  @Patch(':id')
  rename(@Param('id') id: string, @Body() dto: RenameDto, @CurrentUser() admin: JwtPayload) {
    return this.media.rename(id, dto.filename, admin.sub);
  }

  @RequirePermissions('media:write')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.media.deleteAsset(id, admin.sub);
  }
}
