import { Module, forwardRef } from '@nestjs/common';
import { MediaController } from './media.controller';
import { CustomerMediaController } from './customer-media.controller';
import { MediaService } from './media.service';
import { MediaRepository } from './media.repository';
import { MediaStorageService } from './media-storage.service';
import { MediaProcessingService } from './media-processing.service';
import { MediaDamService } from './media-dam.service';
import { MediaAiService } from './media-ai.service';
import { AuditModule } from '../audit/audit.module';
import { AiModule } from '../ai/ai.module';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [AuditModule, forwardRef(() => AiModule), SecurityModule],
  controllers: [MediaController, CustomerMediaController],
  providers: [
    MediaService,
    MediaRepository,
    MediaStorageService,
    MediaProcessingService,
    MediaDamService,
    MediaAiService,
  ],
  exports: [MediaService, MediaStorageService],
})
export class MediaModule {}
