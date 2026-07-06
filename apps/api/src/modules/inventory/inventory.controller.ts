import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { InventoryService } from './inventory.service';
import { IsInt, IsOptional, IsString } from 'class-validator';

class AdjustStockDto { @IsInt() change!: number; @IsString() changeType!: string; @IsOptional() @IsString() notes?: string; }

@ApiTags('inventory')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @RequirePermissions('inventory:read') @Get() list() { return this.inventory.listAll(); }
  @RequirePermissions('inventory:read') @Get(':variantId') get(@Param('variantId') variantId: string) { return this.inventory.getStock(variantId); }
  @RequirePermissions('inventory:read') @Get(':variantId/history') history(@Param('variantId') variantId: string) { return this.inventory.getHistory(variantId); }
  @RequirePermissions('inventory:write') @Patch(':variantId') adjust(@Param('variantId') variantId: string, @Body() dto: AdjustStockDto, @CurrentUser() user: JwtPayload) {
    return this.inventory.adjustStock(variantId, dto.change, dto.changeType, dto.notes, user.sub);
  }
}
