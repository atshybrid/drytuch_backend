import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsUUID,
  IsArray,
  ValidateNested,
  IsNumber,
  Min,
  IsEnum,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ProductApprovalStatus } from '@gumasta/database';

export class GlobalProductAliasDto {
  @ApiProperty({ example: 'Tata Uppu' })
  @IsString()
  @IsNotEmpty()
  alias!: string;

  @ApiPropertyOptional({ example: 'te' })
  @IsOptional()
  @IsString()
  language?: string;
}

export class GlobalProductVariantDto {
  @ApiProperty({ example: '1kg' })
  @IsString()
  @IsNotEmpty()
  variantName!: string;

  @ApiPropertyOptional({ example: 'TATA-SALT-1KG' })
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiPropertyOptional({ description: 'Barcode on outer carton/box pack' })
  @IsOptional()
  @IsString()
  cartonBarcode?: string;

  @ApiProperty()
  @IsUUID()
  baseUomId!: string;

  @ApiPropertyOptional({ description: 'UOM for carton (e.g. CARTON). Required when unitsPerCarton is set.' })
  @IsOptional()
  @IsUUID()
  cartonUomId?: string;

  @ApiProperty({ example: 1 })
  @IsNumber()
  @Min(0.0001)
  netQuantity!: number;

  @ApiPropertyOptional({
    example: 100,
    description: 'How many base units in one carton (e.g. 1 carton = 100 PCS)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  unitsPerCarton?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  dimensions?: Record<string, unknown>;
}

export class GlobalProductImageDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  imageUrl!: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class CreateGlobalProductDto {
  @ApiProperty({ example: 'TATA-SALT' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Tata Salt' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsUUID()
  brandId!: string;

  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiProperty()
  @IsUUID()
  gstRateId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  hsnId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: [GlobalProductAliasDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GlobalProductAliasDto)
  aliases?: GlobalProductAliasDto[];

  @ApiPropertyOptional({ type: [GlobalProductVariantDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GlobalProductVariantDto)
  variants?: GlobalProductVariantDto[];

  @ApiPropertyOptional({ type: [GlobalProductImageDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GlobalProductImageDto)
  images?: GlobalProductImageDto[];
}

export class UpdateGlobalProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  brandId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gstRateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  hsnId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class RejectGlobalProductDto {
  @ApiProperty({ example: 'Duplicate product already exists' })
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class GlobalProductSearchDto {
  @ApiProperty({ example: 'Tata Salt', description: 'Search by name, alias, SKU, barcode, or brand' })
  @IsString()
  @IsNotEmpty()
  q!: string;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  limit?: number;

  @ApiPropertyOptional({ enum: ProductApprovalStatus })
  @IsOptional()
  @IsEnum(ProductApprovalStatus)
  approvalStatus?: ProductApprovalStatus;

  @ApiPropertyOptional({
    example: 'DISTRIBUTOR',
    description: 'Filter by industry code (DISTRIBUTOR, TRADER, AGRICULTURAL_INPUTS, HARDWARE_SANITARY, ECOMMERCE)',
  })
  @IsOptional()
  @IsString()
  industryCode?: string;
}

export class AddAliasDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  alias!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  language?: string;
}

export class GlobalProductListDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    example: 'DISTRIBUTOR',
    description: 'Filter catalog by industry (voice masters)',
  })
  @IsOptional()
  @IsString()
  industryCode?: string;
}
