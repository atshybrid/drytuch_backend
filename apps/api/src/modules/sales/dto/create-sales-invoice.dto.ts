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
import { SalesInvoiceSource } from '@gumasta/database';

export class CreateSalesInvoiceLineDto {
  @ApiProperty()
  @IsUUID()
  tenantProductVariantId!: string;

  @ApiProperty({ example: 2 })
  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @ApiProperty({ example: 45 })
  @IsNumber()
  @Min(0)
  rate!: number;

  @ApiPropertyOptional({ example: 'KG' })
  @IsOptional()
  @IsString()
  uom?: string;
}

export class CreateSalesInvoiceDto {
  @ApiPropertyOptional({ description: 'Existing customer partner id' })
  @IsOptional()
  @IsUUID()
  customerId?: string | null;

  @ApiPropertyOptional({ example: 'రాము కిరాణా' })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiProperty({ example: '2026-06-28' })
  @IsDateString()
  invoiceDate!: string;

  @ApiProperty()
  @IsUUID()
  warehouseId!: string;

  @ApiProperty({ type: [CreateSalesInvoiceLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSalesInvoiceLineDto)
  lines!: CreateSalesInvoiceLineDto[];

  @ApiProperty({ enum: SalesInvoiceSource, example: 'VOICE' })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(SalesInvoiceSource)
  source!: SalesInvoiceSource;

  @ApiPropertyOptional({ description: 'Mobile local draft id for idempotency tracking' })
  @IsOptional()
  @IsString()
  draftRef?: string;
}
