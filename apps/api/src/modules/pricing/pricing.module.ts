import { Module, forwardRef } from '@nestjs/common';
import { MarketingModule } from '../marketing/marketing.module';
import { PricingController } from './pricing.controller';
import { PricingRepository } from './pricing.repository';
import { PricingService } from './pricing.service';

@Module({
  imports: [forwardRef(() => MarketingModule)],
  controllers: [PricingController],
  providers: [PricingService, PricingRepository],
  exports: [PricingService, PricingRepository],
})
export class PricingModule {}
