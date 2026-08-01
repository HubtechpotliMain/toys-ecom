import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { InventoryService } from './inventory.service';
import { IsInt, IsOptional, IsString, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';

class AdjustStockDto { @IsInt() change!: number; @IsString() changeType!: string; @IsOptional() @IsString() notes?: string; }

class UpdateInventorySettingsDto {
  @IsOptional() @IsInt() lowStockThreshold?: number;
}

class ListInventoryQuery {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsString() warehouseId?: string;
  @IsOptional() @Transform(({ value }) => value === 'true') @IsBoolean() lowStock?: boolean;
  @IsOptional() @Transform(({ value }) => value === 'true') @IsBoolean() outOfStock?: boolean;
  @IsOptional() @Transform(({ value }) => parseInt(value, 10)) @IsInt() page?: number;
  @IsOptional() @Transform(({ value }) => parseInt(value, 10)) @IsInt() limit?: number;
}

@ApiTags('inventory')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @RequirePermissions('inventory:read')
  @Get('dashboard/summary')
  dashboardSummary() {
    return this.inventory.getDashboardSummary();
  }

  @RequirePermissions('inventory:read')
  @Get()
  list(@Query() query: ListInventoryQuery) {
    return this.inventory.list(query);
  }

  @RequirePermissions('inventory:read')
  @Get(':variantId')
  get(@Param('variantId') variantId: string) {
    return this.inventory.getStock(variantId);
  }

  @RequirePermissions('inventory:read')
  @Get(':variantId/history')
  history(@Param('variantId') variantId: string) {
    return this.inventory.getHistory(variantId);
  }

  @RequirePermissions('inventory:write')
  @Patch(':variantId')
  adjust(@Param('variantId') variantId: string, @Body() dto: AdjustStockDto, @CurrentUser() user: JwtPayload) {
    return this.inventory.adjustStock(variantId, dto.change, dto.changeType, dto.notes, user.sub);
  }

  @RequirePermissions('inventory:write')
  @Patch(':variantId/settings')
  updateSettings(@Param('variantId') variantId: string, @Body() dto: UpdateInventorySettingsDto) {
    return this.inventory.updateSettings(variantId, dto);
  }
}
