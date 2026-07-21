import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ReturnsService } from './returns.service';
import { RefundEngineService } from './refund-engine.service';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class ReturnItemDto {
  @IsUUID() orderItemId!: string;
  @IsOptional() quantity?: number;
  @IsOptional() @IsString() reason?: string;
}

class CreateReturnDto {
  @IsUUID() orderId!: string;
  @IsEnum(['damaged', 'wrong_product', 'missing_item', 'quality_issue', 'changed_mind', 'defective', 'other'])
  reason!: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsEnum(['return', 'exchange']) returnType?: 'return' | 'exchange';
  @IsArray() @ValidateNested({ each: true }) @Type(() => ReturnItemDto) items!: ReturnItemDto[];
  @IsOptional() @IsArray() @IsString({ each: true }) imageUrls?: string[];
}

class RejectDto {
  @IsString() reason!: string;
}

class PickupDto {
  @IsOptional() @IsString() pickupAt?: string;
}

class QcItemDto {
  @IsUUID() returnItemId!: string;
  @IsEnum(['restock', 'damaged', 'discard', 'repair']) disposition!: 'restock' | 'damaged' | 'discard' | 'repair';
  @IsOptional() @IsString() notes?: string;
}

class QcDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => QcItemDto) items!: QcItemDto[];
  @IsOptional() @IsString() qcNotes?: string;
  @IsOptional()
  @IsArray()
  createExchange?: Array<{
    originalVariantId: string;
    replacementVariantId: string;
    quantity?: number;
  }>;
}

class RefundDto {
  @IsOptional() @IsNumber() amount?: number;
  @IsOptional() @IsEnum(['original', 'wallet', 'manual']) refundMethod?: 'original' | 'wallet' | 'manual';
  @IsOptional() @IsString() reason?: string;
}

@ApiTags('returns')
@ApiBearerAuth()
@Controller('returns')
export class ReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  @Get('eligibility/:orderId')
  eligibility(@CurrentUser() user: JwtPayload, @Param('orderId') orderId: string) {
    return this.returns.checkEligibility(orderId, user.sub);
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateReturnDto) {
    return this.returns.create(user.sub, {
      orderId: dto.orderId,
      reason: dto.reason as never,
      notes: dto.notes,
      returnType: dto.returnType,
      items: dto.items.map((i) => ({
        orderItemId: i.orderItemId,
        quantity: i.quantity ?? 1,
        reason: i.reason,
      })),
      imageUrls: dto.imageUrls,
    });
  }

  @Get()
  list(@CurrentUser() user: JwtPayload, @Query('page') page?: number, @Query('limit') limit?: number) {
    return this.returns.list(user.sub, page ? Number(page) : 1, limit ? Number(limit) : 20);
  }

  @Get(':id')
  detail(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.returns.getDetail(id, user.sub);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.returns.cancel(id, user.sub);
  }
}

@ApiTags('refunds')
@ApiBearerAuth()
@Controller('refunds')
export class RefundsController {
  constructor(private readonly returns: ReturnsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload, @Query('page') page?: number, @Query('limit') limit?: number) {
    return this.returns.listRefunds(user.sub, page ? Number(page) : 1, limit ? Number(limit) : 20);
  }

  @Get(':id')
  detail(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.returns.getRefund(id, user.sub);
  }
}

@ApiTags('returns-admin')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/returns')
export class ReturnsAdminController {
  constructor(private readonly returns: ReturnsService) {}

  @RequirePermissions('orders:return')
  @Get('dashboard/summary')
  summary() {
    return this.returns.getDashboardSummary();
  }

  @RequirePermissions('orders:return')
  @Get()
  list(
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.returns.listAdmin({
      status,
      search: q,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @RequirePermissions('orders:return')
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.returns.getDetail(id);
  }

  @RequirePermissions('orders:return')
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() body: { notes?: string }) {
    return this.returns.approve(id, user.sub, body.notes);
  }

  @RequirePermissions('orders:return')
  @Post(':id/reject')
  reject(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() dto: RejectDto) {
    return this.returns.reject(id, user.sub, dto.reason);
  }

  @RequirePermissions('orders:return')
  @Post(':id/pickup')
  pickup(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() dto: PickupDto) {
    return this.returns.schedulePickup(id, user.sub, dto.pickupAt);
  }

  @RequirePermissions('orders:return')
  @Post(':id/receive')
  receive(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() body: { notes?: string }) {
    return this.returns.markReceived(id, user.sub, body.notes);
  }

  @RequirePermissions('orders:return')
  @Post(':id/qc')
  qc(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() dto: QcDto) {
    return this.returns.completeQc(id, user.sub, dto);
  }

  @RequirePermissions('orders:refund')
  @Post(':id/refund')
  refund(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() dto: RefundDto) {
    return this.returns.processReturnRefund(id, user.sub, dto);
  }
}

@ApiTags('refunds-admin')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/refunds')
export class RefundsAdminController {
  constructor(
    private readonly returns: ReturnsService,
    private readonly refundEngine: RefundEngineService,
  ) {}

  @RequirePermissions('orders:refund')
  @Get()
  list(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.returns.listRefundsAdmin(page ? Number(page) : 1, limit ? Number(limit) : 50);
  }

  @RequirePermissions('orders:refund')
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.returns.getRefund(id);
  }

  @RequirePermissions('orders:refund')
  @Post('orders/:orderId')
  refundOrder(
    @Param('orderId') orderId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: RefundDto,
  ) {
    return this.refundEngine.processRefund({
      orderId,
      amount: dto.amount,
      refundMethod: dto.refundMethod,
      reason: dto.reason,
      adminId: user.sub,
    });
  }
}
