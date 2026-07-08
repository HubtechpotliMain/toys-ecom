import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { MediaService } from './media.service';
import { IsInt, IsString, Max, Min } from 'class-validator';

class ReviewPresignDto {
  @IsString() filename!: string;
  @IsString() contentType!: string;
  @IsInt() @Min(1) @Max(5242880) size!: number;
}

@ApiTags('media')
@ApiBearerAuth()
@Controller('media')
export class CustomerMediaController {
  constructor(private readonly media: MediaService) {}

  @Post('review-presign')
  presign(@CurrentUser() _user: JwtPayload, @Body() dto: ReviewPresignDto) {
    if (!dto.contentType.startsWith('image/')) {
      throw new BadRequestException('Only image uploads are allowed');
    }
    return this.media.getPresignedUrl(`reviews/${dto.filename}`, dto.contentType, dto.size, 'reviews');
  }
}
