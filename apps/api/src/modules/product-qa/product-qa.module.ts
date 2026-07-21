import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { AiModule } from '../ai/ai.module';
import { ProductQaController } from './product-qa.controller';
import { ProductQaRepository } from './product-qa.repository';
import { ProductQaService } from './product-qa.service';

@Module({
  imports: [CatalogModule, AiModule],
  controllers: [ProductQaController],
  providers: [ProductQaService, ProductQaRepository],
  exports: [ProductQaService],
})
export class ProductQaModule {}
