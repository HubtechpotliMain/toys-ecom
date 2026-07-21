import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryRepository } from './inventory.repository';
import { InventoryService } from './inventory.service';
import { InventoryLockService } from './inventory-lock.service';
import { WmsModule } from '../wms/wms.module';

@Module({
  imports: [WmsModule],
  controllers: [InventoryController],
  providers: [InventoryService, InventoryRepository, InventoryLockService],
  exports: [InventoryService, InventoryLockService],
})
export class InventoryModule {}
