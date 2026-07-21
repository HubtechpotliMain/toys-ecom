import { Module } from '@nestjs/common';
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

@Module({
  imports: [AuditModule, AiModule],
  controllers: [MediaController, CustomerMediaController],
  providers: [
    MediaService,
    MediaRepository,
    MediaStorageService,
    MediaProcessingService,
    MediaDamService,
    MediaAiService,
  ],
  exports: [MediaService],
})
export class MediaModule {}
