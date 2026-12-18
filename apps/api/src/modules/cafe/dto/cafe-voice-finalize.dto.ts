import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CafeOrderType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CafeVoiceFinalizeDto {
  @ApiProperty({ description: 'Client idempotency key for finalize' })
  @IsString()
  @MinLength(8)
  finalizeCommandId!: string;

  @ApiProperty({ enum: CafeOrderType })
  @IsEnum(CafeOrderType)
  orderType!: CafeOrderType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tableId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  deliveryLocationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryNote?: string;
}

export class CafeVoiceSettleDto {
  @ApiProperty({ description: 'Client idempotency key for settlement' })
  @IsString()
  @MinLength(8)
  settleCommandId!: string;

  @ApiProperty({ enum: ['CASH', 'UPI', 'CARD', 'CREDIT', 'PASS'] })
  @IsString()
  method!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;
}
