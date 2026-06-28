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
  IsDateString,
  IsEnum,
  IsObject,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class TenantProductVariantDto {
  @ApiProperty({ example: '1kg' })
  @IsString()
  @IsNotEmpty()
  variantName!: string;

  @ApiPropertyOptional({ example: 'ITEM-001-1KG' })
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional({ description: 'Unit/piece barcode for scanning' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiPropertyOptional({ description: 'Outer carton barcode (scan 1 carton = N units)' })
  @IsOptional()
  @IsString()
  cartonBarcode?: string;

  @ApiProperty()
  @IsUUID()
  baseUomId!: string;

  @ApiPropertyOptional({ description: 'Carton UOM id (e.g. CARTON). Required with unitsPerCarton.' })
  @IsOptional()
  @IsUUID()
  cartonUomId?: string;

  @ApiProperty({ example: 1, description: 'Net quantity in base UOM for one sellable unit' })
  @IsNumber()
  @Min(0.0001)
  netQuantity!: number;

  @ApiPropertyOptional({
    example: 100,
    description: 'Units per carton — e.g. 100 means 1 carton = 100 base units',
  })
  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  unitsPerCarton?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  mrp?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sellingPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTenantProductVariantDto {
  @ApiPropertyOptional({ example: 45, description: 'Maximum Retail Price' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  mrp?: number;

  @ApiPropertyOptional({ example: 42, description: 'Selling price for billing' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cartonBarcode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateTenantProductDto {
  @ApiProperty({ example: 'TATA-SALT' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Tata Salt' })
  @IsString()
  @IsNotEmpty()
  name!: string;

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

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description:
      'Category-specific extra fields (Agri). Keys from GET /master/categories/:id/attribute-fields',
    example: {
      technicalName: 'Chlorantraniliprole 18.5% SC',
      chemicalComposition: 'Chlorantraniliprole 18.5%',
      targetCrop: 'Cotton, Rice',
    },
  })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @ApiPropertyOptional({
    type: [String],
    description: 'Alternate search names (e.g. technical name when display name is Coragen)',
    example: ['Chlorantraniliprole 18.5% SC', 'Coragen SC'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  searchAliases?: string[];

  @ApiPropertyOptional({ type: [TenantProductVariantDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TenantProductVariantDto)
  variants?: TenantProductVariantDto[];
}

export class UpdateTenantProductDto {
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

  @ApiPropertyOptional({
    description: 'Category-specific extra fields (Agri seeds/pesticides/fertilizers)',
  })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @ApiPropertyOptional({
    type: [String],
    description: 'Alternate search names for billing search',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  searchAliases?: string[];
}

export class ImportTenantProductDto {
  @ApiProperty({ description: 'Approved global product id' })
  @IsUUID()
  globalProductId!: string;

  @ApiPropertyOptional({ description: 'Tenant-specific product code; defaults to global code' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ description: 'Override display name; defaults to global name' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Global variant ids to import; imports all approved variants if omitted',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  globalVariantIds?: string[];
}

export class TenantProductSearchQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  barcode?: string;
}

export class BillingIndexQueryDto {
  @ApiPropertyOptional({
    description: 'ISO timestamp — return only variants updated after this time (delta sync)',
    example: '2026-06-27T10:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  since?: string;
}

export class UpdateTenantProductAliasesDto {
  @ApiProperty({
    type: [String],
    example: ['టాటా సాల్ట్', 'salt packet', 'tata namak'],
  })
  @IsArray()
  @IsString({ each: true })
  searchAliases!: string[];
}

export enum StockQuantityUom {
  BASE = 'BASE',
  CARTON = 'CARTON',
}

export class OpeningStockLineDto {
  @ApiProperty()
  @IsUUID()
  tenantProductVariantId!: string;

  @ApiProperty({ example: 10, description: 'Quantity in BASE or CARTON UOM (see quantityUom)' })
  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @ApiPropertyOptional({
    enum: StockQuantityUom,
    default: StockQuantityUom.BASE,
    description: 'BASE = quantity in PCS/KG. CARTON = quantity × unitsPerCarton',
  })
  @IsOptional()
  @IsEnum(StockQuantityUom)
  quantityUom?: StockQuantityUom;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  unitCost?: number;
}

export class CreateOpeningStockDto {
  @ApiProperty()
  @IsUUID()
  warehouseId!: string;

  @ApiProperty({ example: '2026-04-01' })
  @IsDateString()
  entryDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [OpeningStockLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OpeningStockLineDto)
  lines!: OpeningStockLineDto[];
}

export class StockQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantProductVariantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantProductId?: string;
}

export class StockRegisterQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter by warehouse' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional({ description: 'Filter by branch (all warehouses in branch)' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Filter by product' })
  @IsOptional()
  @IsUUID()
  tenantProductId?: string;

  @ApiPropertyOptional({
    default: true,
    description: 'true = only variants with stock > 0. false = all catalog variants.',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'false' || value === false) return false;
    if (value === 'true' || value === true) return true;
    return true;
  })
  @IsBoolean()
  onlyInStock?: boolean;
}

export class StockLedgerQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantProductVariantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  toDate?: string;
}
