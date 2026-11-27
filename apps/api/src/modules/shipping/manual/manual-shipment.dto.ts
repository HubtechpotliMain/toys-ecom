import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  Equals,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MANUAL_EVENT_STATUS_VALUES, MANUAL_SHIPMENT_STATUS_VALUES, NDR_REASON_VALUES } from '@repo/types';

/**
 * class-validator DTOs for manual shipments. They mirror the zod schemas in
 * @repo/types (manual-shipment.ts) that the admin forms use; the global pipe
 * runs with whitelist + forbidNonWhitelisted, so unknown fields are refused.
 */
const AWB = /^\s*[A-Za-z0-9-]{4,40}\s*$/;
const HTTPS = /^https:\/\/\S+$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class ManualEventDto {
  @ApiProperty({ enum: MANUAL_EVENT_STATUS_VALUES }) @IsIn(MANUAL_EVENT_STATUS_VALUES as unknown as string[]) status!: string;
  @ApiProperty({ description: 'ISO 8601 with offset' }) @IsISO8601({ strict: true }) occurredAt!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) location?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) customerMessage?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) internalNote?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notifyCustomer?: boolean;
  @ApiPropertyOptional({ enum: NDR_REASON_VALUES }) @IsOptional() @IsIn(NDR_REASON_VALUES as unknown as string[]) ndrReason?: (typeof NDR_REASON_VALUES)[number];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() deliveryConfirmed?: boolean;
}

export class RecordManualEventDto extends ManualEventDto {
  @ApiProperty({ enum: MANUAL_SHIPMENT_STATUS_VALUES }) @IsIn(MANUAL_SHIPMENT_STATUS_VALUES as unknown as string[]) expectedShipmentStatus!: (typeof MANUAL_SHIPMENT_STATUS_VALUES)[number];
}

export class BookManualShipmentDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(40) partnerKey!: string;
  @ApiProperty({ description: '4–40 letters, digits or hyphens' }) @IsString() @Matches(AWB) awb!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) @Matches(HTTPS) trackingUrl?: string;
  @ApiProperty() @IsISO8601({ strict: true }) bookedAt!: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_ONLY) expectedDeliveryOn?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_ONLY) expectedPickupOn?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) partnerReference?: string;
  @ApiPropertyOptional({ description: 'Internal: paid to the partner (₹)' }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) costPaid?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) internalNote?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() itemsVerified?: boolean;
  @ApiPropertyOptional({ type: [ManualEventDto] }) @IsOptional() @IsArray() @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => ManualEventDto) initialEvents?: ManualEventDto[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notifyCustomer?: boolean;
}

export class EditManualBookingDto {
  @ApiProperty({ enum: MANUAL_SHIPMENT_STATUS_VALUES }) @IsIn(MANUAL_SHIPMENT_STATUS_VALUES as unknown as string[]) expectedShipmentStatus!: (typeof MANUAL_SHIPMENT_STATUS_VALUES)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(40) partnerKey?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(AWB) awb?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) @Matches(HTTPS) trackingUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601({ strict: true }) bookedAt?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @Matches(DATE_ONLY) expectedDeliveryOn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @Matches(DATE_ONLY) expectedPickupOn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(120) partnerReference?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) costPaid?: number | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(1000) internalNote?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class CancelManualBookingDto {
  @ApiProperty({ enum: ['BOOKED'] }) @Equals('BOOKED') expectedShipmentStatus!: 'BOOKED';
  @ApiProperty({ description: 'Staff confirm the booking was cancelled on the partner panel' }) @Equals(true) cancelledOnPanel!: true;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}

export class CorrectManualShipmentDto {
  @ApiProperty() @IsUUID() eventId!: string;
  @ApiProperty({ minLength: 10 }) @IsString() @MinLength(10) @MaxLength(500) reason!: string;
}

export class ManualPartnerDto {
  @ApiProperty() @IsString() @Matches(/^[a-z0-9_]{2,40}$/) key!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) displayName!: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) @Matches(HTTPS) panelUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) @Matches(HTTPS) trackingUrlTemplate?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(200) awbHint?: string | null;
  @ApiProperty() @IsBoolean() active!: boolean;
}

export class ReplaceManualPartnersDto {
  @ApiProperty({ type: [ManualPartnerDto] }) @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => ManualPartnerDto) partners!: ManualPartnerDto[];
}
