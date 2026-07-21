import { Module } from '@nestjs/common';
import { MarketingModule } from '../marketing/marketing.module';
import { PricingController } from './pricing.controller';
import { PricingRepository } from './pricing.repository';
import { PricingService } from './pricing.service';
@Module({ imports: [MarketingModule], controllers: [PricingController], providers: [PricingService, PricingRepository], exports: [PricingService, PricingRepository] })
export class PricingModule {}
