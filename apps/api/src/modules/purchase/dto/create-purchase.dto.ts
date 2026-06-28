import {
  IsString,
  IsOptional,
  IsUUID,
  IsArray,
  ValidateNested,
  IsNumber,
  Min,
  IsDateString,
  IsEnum,
  ArrayMinSize,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import { PurchaseSource } from '@gumasta/database';

export class CreatePurchaseLineDto {
  @ApiPropertyOptional({ description: 'Null when product not yet in tenant catalog' })
  @IsOptional()
  @IsUUID()
  tenantProductVariantId?: string | null;

  @ApiProperty({ example: 'Tata Salt 1kg' })
  @IsString()
  productName!: string;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @ApiProperty({ example: 42 })
  @IsNumber()
  @Min(0)
  rate!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gstRateId?: string;

  @ApiPropertyOptional({ example: 'KG' })
  @IsOptional()
  @IsString()
  uom?: string;
}

export class CreatePurchaseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string | null;

  @ApiPropertyOptional({ example: 'ABC Traders' })
  @IsOptional()
  @IsString()
  supplierName?: string;

  @ApiPropertyOptional({ example: 'INV-123' })
  @IsOptional()
  @IsString()
  invoiceNo?: string;

  @ApiProperty({ example: '2026-06-28' })
  @IsDateString()
  invoiceDate!: string;

  @ApiPropertyOptional({ description: 'Defaults to tenant main warehouse when omitted' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiProperty({ type: [CreatePurchaseLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePurchaseLineDto)
  lines!: CreatePurchaseLineDto[];

  @ApiProperty({ enum: PurchaseSource, example: 'AI_SCAN' })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(PurchaseSource)
  source!: PurchaseSource;
}
