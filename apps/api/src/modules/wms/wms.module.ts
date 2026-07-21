import { Module } from '@nestjs/common';
import { StockMovementService } from './stock-movement/stock-movement.service';
import { WarehouseController } from './warehouse/warehouse.controller';
import { WarehouseRepository } from './warehouse/warehouse.repository';
import { WarehouseService } from './warehouse/warehouse.service';

@Module({
  controllers: [WarehouseController],
  providers: [StockMovementService, WarehouseRepository, WarehouseService],
  exports: [StockMovementService, WarehouseService],
})
export class WmsModule {}
