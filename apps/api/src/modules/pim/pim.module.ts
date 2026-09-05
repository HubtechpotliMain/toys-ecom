import { forwardRef, Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { SearchModule } from '../search/search.module';
import { PimController } from './pim.controller';
import { PimService } from './pim.service';
import { PimRepository } from './pim.repository';
import { DynamicFormService } from './dynamic-form.service';
import { ProductIntelligenceService } from './product-intelligence.service';
import { CatalogRulesService } from './catalog-rules.service';
import { ProductViewAssembler } from './product-view.assembler';
import { PimDualWriteService } from './pim-dual-write.service';
import { ProductLifecycleEvents } from './product-lifecycle.events';
import { MediaResolverService } from './media-resolver.service';

@Module({
  // CatalogModule already imports PimModule (forwardRef) for the assembler;
  // the reverse edge gives ProductLifecycleEvents the catalog cache to evict.
  imports: [forwardRef(() => SearchModule), forwardRef(() => CatalogModule)],
  controllers: [PimController],
  providers: [
    PimService,
    PimRepository,
    DynamicFormService,
    ProductIntelligenceService,
    CatalogRulesService,
    ProductViewAssembler,
    PimDualWriteService,
    ProductLifecycleEvents,
    MediaResolverService,
  ],
  exports: [
    PimService,
    PimRepository,
    ProductIntelligenceService,
    DynamicFormService,
    CatalogRulesService,
    ProductViewAssembler,
    MediaResolverService,
  ],
})
export class PimModule {}
