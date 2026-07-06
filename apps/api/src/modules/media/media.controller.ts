import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { MediaService } from './media.service';
import { IsInt, IsString, Max, Min } from 'class-validator';

class PresignDto { @IsString() filename!: string; @IsString() contentType!: string; @IsInt() @Min(1) @Max(10485760) size!: number; }

@ApiTags('media')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}
  @RequirePermissions('media:write') @Post('presign') presign(@Body() dto: PresignDto) {
    return this.media.getPresignedUrl(dto.filename, dto.contentType, dto.size);
  }
}
