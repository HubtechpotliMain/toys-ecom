import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../../common/decorators';
import { WarehouseService } from './warehouse.service';
import { IsBoolean, IsInt, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

class CreateWarehouseDto {
  @IsString() @MaxLength(100) name!: string;
  @IsString() @MaxLength(20) code!: string;
  @IsOptional() @IsObject() address?: Record<string, unknown>;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() pincode?: string;
  @IsOptional() @IsString() manager?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsObject() workingHours?: Record<string, unknown>;
  @IsOptional() @IsString() warehouseType?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsInt() priority?: number;
  @IsOptional() @IsBoolean() isDefault?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class CreateLocationDto {
  @IsOptional() @IsString() zone?: string;
  @IsOptional() @IsString() rack?: string;
  @IsOptional() @IsString() shelf?: string;
  @IsOptional() @IsString() bin?: string;
  @IsString() @MaxLength(50) locationCode!: string;
}

@ApiTags('warehouses')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/warehouses')
export class WarehouseController {
  constructor(private readonly warehouses: WarehouseService) {}

  @RequirePermissions('warehouse:read')
  @Get()
  list(@Query('includeInactive') includeInactive?: string) {
    return this.warehouses.list(includeInactive === 'true');
  }

  @RequirePermissions('warehouse:read')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.warehouses.get(id);
  }

  @RequirePermissions('warehouse:read')
  @Get(':id/summary')
  summary(@Param('id') id: string) {
    return this.warehouses.getSummary(id);
  }

  @RequirePermissions('warehouse:read')
  @Get(':id/locations')
  listLocations(@Param('id') id: string) {
    return this.warehouses.listLocations(id);
  }

  @RequirePermissions('warehouse:write')
  @Post()
  create(@Body() dto: CreateWarehouseDto) {
    return this.warehouses.create(dto);
  }

  @RequirePermissions('warehouse:write')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: CreateWarehouseDto) {
    return this.warehouses.update(id, dto);
  }

  @RequirePermissions('warehouse:write')
  @Post(':id/locations')
  createLocation(@Param('id') id: string, @Body() dto: CreateLocationDto) {
    return this.warehouses.createLocation(id, dto);
  }
}
