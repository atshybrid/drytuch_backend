import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ManufactureBranchOpsKind } from '@gumasta/database';

export class CreateBranchOpsCatalogItemDto {
  @IsEnum(ManufactureBranchOpsKind)
  kind!: ManufactureBranchOpsKind;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  intervalDays?: number;

  @IsOptional()
  @IsBoolean()
  requiresAmount?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresPhoto?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  /** All outlets under this GST company (dynamic — includes new branches later). */
  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  /** Specific outlets only — do not combine with legalEntityId */
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  retailBranchIds?: string[];
}

export class UpdateBranchOpsCatalogItemDto {
  @IsOptional()
  @IsEnum(ManufactureBranchOpsKind)
  kind?: ManufactureBranchOpsKind;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  intervalDays?: number | null;

  @IsOptional()
  @IsBoolean()
  requiresAmount?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresPhoto?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  retailBranchIds?: string[];
}

export class CreateBranchOpsLogDto {
  @IsUUID()
  retailBranchId!: string;

  @IsUUID()
  catalogItemId!: string;

  @IsDateString()
  eventDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  vendorName?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amountInr?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  invoiceDocUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photoUrls?: string[];
}
