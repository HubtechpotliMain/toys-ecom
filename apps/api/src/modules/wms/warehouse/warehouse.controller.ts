import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../../common/decorators';
import { WarehouseService } from './warehouse.service';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const WAREHOUSE_TYPES = ['fulfillment', 'returns', 'dark_store', 'dropship', 'store'] as const;
const WAREHOUSE_STATUSES = ['active', 'inactive', 'maintenance'] as const;

class CreateWarehouseDto {
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsString() @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{1,19}$/, { message: 'code must be 2-20 characters: letters, digits, "-" or "_"' })
  code!: string;
  @IsOptional() @IsObject() address?: Record<string, unknown>;
  @IsOptional() @IsString() @MaxLength(100) country?: string;
  @IsOptional() @IsString() @MaxLength(100) state?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(20) pincode?: string;
  @IsOptional() @IsString() @MaxLength(100) manager?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsObject() workingHours?: Record<string, unknown>;
  @IsOptional() @IsIn(WAREHOUSE_TYPES) warehouseType?: (typeof WAREHOUSE_TYPES)[number];
  @IsOptional() @IsIn(WAREHOUSE_STATUSES) status?: (typeof WAREHOUSE_STATUSES)[number];
  @IsOptional() @IsInt() @Min(0) @Max(1000) priority?: number;
  @IsOptional() @IsBoolean() isDefault?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

/** PATCH body: every field optional (the previous controller reused the create DTO, making name/code mandatory on edit). */
class UpdateWarehouseDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) name?: string;
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{1,19}$/, { message: 'code must be 2-20 characters: letters, digits, "-" or "_"' })
  code?: string;
  @IsOptional() @IsObject() address?: Record<string, unknown>;
  @IsOptional() @IsString() @MaxLength(100) country?: string;
  @IsOptional() @IsString() @MaxLength(100) state?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(20) pincode?: string;
  @IsOptional() @IsString() @MaxLength(100) manager?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsObject() workingHours?: Record<string, unknown>;
  @IsOptional() @IsIn(WAREHOUSE_TYPES) warehouseType?: (typeof WAREHOUSE_TYPES)[number];
  @IsOptional() @IsIn(WAREHOUSE_STATUSES) status?: (typeof WAREHOUSE_STATUSES)[number];
  @IsOptional() @IsInt() @Min(0) @Max(1000) priority?: number;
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
  @Get('default')
  getDefault() {
    return this.warehouses.getDefault();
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
  update(@Param('id') id: string, @Body() dto: UpdateWarehouseDto) {
    return this.warehouses.update(id, dto);
  }

  /** Promote this warehouse to the single default (transactional; inactive warehouses are refused). */
  @RequirePermissions('warehouse:write')
  @Post(':id/set-default')
  setDefault(@Param('id') id: string) {
    return this.warehouses.setDefault(id);
  }

  @RequirePermissions('warehouse:write')
  @Post(':id/activate')
  activate(@Param('id') id: string) {
    return this.warehouses.setActive(id, true);
  }

  @RequirePermissions('warehouse:write')
  @Post(':id/deactivate')
  deactivate(@Param('id') id: string) {
    return this.warehouses.setActive(id, false);
  }

  @RequirePermissions('warehouse:write')
  @Post(':id/locations')
  createLocation(@Param('id') id: string, @Body() dto: CreateLocationDto) {
    return this.warehouses.createLocation(id, dto);
  }
}
