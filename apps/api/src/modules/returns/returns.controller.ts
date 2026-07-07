import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ReturnsService } from './returns.service';
import { IsArray, IsEnum, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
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
  @IsArray() @ValidateNested({ each: true }) @Type(() => ReturnItemDto) items!: ReturnItemDto[];
  @IsOptional() @IsArray() @IsString({ each: true }) imageUrls?: string[];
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
    const items = dto.items.map((i) => ({
      orderItemId: i.orderItemId,
      quantity: i.quantity ?? 1,
      reason: i.reason,
    }));
    return this.returns.create(user.sub, {
      orderId: dto.orderId,
      reason: dto.reason as never,
      notes: dto.notes,
      items,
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
