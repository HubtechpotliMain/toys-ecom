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

// Raster photo formats only — customer review photos never need SVG.
// Presigned uploads go straight from the browser to R2, so
// MediaStorageService.validateMagicBytes (which checks actual file bytes,
// not just the claimed Content-Type) never runs on this path. Allowing
// image/svg+xml here would let an authenticated customer upload an SVG
// containing an embedded <script>, a well-known stored-XSS vector if that
// "review image" is later rendered.
const CUSTOMER_UPLOAD_ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

@ApiTags('media')
@ApiBearerAuth()
@Controller('media')
export class CustomerMediaController {
  constructor(private readonly media: MediaService) {}

  @Post('review-presign')
  presign(@CurrentUser() _user: JwtPayload, @Body() dto: ReviewPresignDto) {
    if (!CUSTOMER_UPLOAD_ALLOWED_TYPES.has(dto.contentType)) {
      throw new BadRequestException('Only JPEG, PNG, WebP, GIF, or AVIF images are allowed');
    }
    return this.media.getPresignedUrl(`reviews/${dto.filename}`, dto.contentType, dto.size, 'reviews');
  }
}
