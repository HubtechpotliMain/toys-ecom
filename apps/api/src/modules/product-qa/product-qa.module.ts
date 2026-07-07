import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { ProductQaController } from './product-qa.controller';
import { ProductQaRepository } from './product-qa.repository';
import { ProductQaService } from './product-qa.service';

@Module({
  imports: [CatalogModule],
  controllers: [ProductQaController],
  providers: [ProductQaService, ProductQaRepository],
  exports: [ProductQaService],
})
export class ProductQaModule {}
