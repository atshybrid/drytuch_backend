import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  GstTaxability,
  PurchaseSource,
  RegistrationType,
  SupplierType,
} from '@gumasta/database';

export class CreateProductGstClassificationDto {
  @IsOptional()
  @IsUUID()
  tenantProductVariantId?: string;

  @IsOptional()
  @IsUUID()
  tenantProductId?: string;

  @IsString()
  @IsNotEmpty()
  hsnCode!: string;

  @IsNumber()
  @Min(0)
  gstRatePercent!: number;

  @IsEnum(GstTaxability)
  taxability!: GstTaxability;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cessRatePercent?: number;

  @IsOptional()
  @IsBoolean()
  defaultRcmApplicable?: boolean;

  @IsOptional()
  @IsUUID()
  taxRuleId?: string;

  @IsDateString()
  effectiveFrom!: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;
}

export class UpdateProductGstClassificationDto {
  @IsOptional()
  @IsString()
  hsnCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstRatePercent?: number;

  @IsOptional()
  @IsEnum(GstTaxability)
  taxability?: GstTaxability;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cessRatePercent?: number;

  @IsOptional()
  @IsBoolean()
  defaultRcmApplicable?: boolean;

  @IsOptional()
  @IsUUID()
  taxRuleId?: string;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class PurchaseGstLineDto {
  @IsOptional()
  @IsUUID()
  tenantProductVariantId?: string;

  @IsString()
  @IsNotEmpty()
  productName!: string;

  @IsNumber()
  @Min(0)
  quantity!: number;

  @IsOptional()
  @IsString()
  uom?: string;

  @IsNumber()
  @Min(0)
  rate!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  supplierGstCharged?: number;

  @IsOptional()
  @IsBoolean()
  forceRcm?: boolean;
}

export class CreatePurchaseGstInvoiceDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  supplierName?: string;

  @IsOptional()
  @IsString()
  invoiceNo?: string;

  @IsDateString()
  invoiceDate!: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsEnum(PurchaseSource)
  source?: PurchaseSource;

  @IsOptional()
  @IsString()
  placeOfSupply?: string;

  @IsOptional()
  @IsString()
  placeOfSupplyStateCode?: string;

  @IsOptional()
  @IsBoolean()
  isReverseCharge?: boolean;

  @IsOptional()
  @IsEnum(SupplierType)
  supplierTypeOverride?: SupplierType;

  @IsOptional()
  @IsEnum(RegistrationType)
  registrationTypeOverride?: RegistrationType;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PurchaseGstLineDto)
  lines!: PurchaseGstLineDto[];
}

export class PreviewPurchaseGstDto extends CreatePurchaseGstInvoiceDto {}

export class PurchaseRegisterQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  supplierGstin?: string;

  @IsOptional()
  @IsEnum(SupplierType)
  supplierType?: SupplierType;

  @IsOptional()
  @IsString()
  invoiceNo?: string;

  @IsOptional()
  @IsString()
  hsn?: string;

  @IsOptional()
  @IsString()
  returnClassification?: string;

  @IsOptional()
  @IsBoolean()
  rcm?: boolean;

  @IsOptional()
  @IsBoolean()
  itcEligible?: boolean;

  @IsOptional()
  @IsString()
  gstr2bStatus?: string;
}

export class UpdatePartnerGstProfileDto {
  @IsOptional()
  @IsEnum(SupplierType)
  supplierType?: SupplierType;

  @IsOptional()
  @IsEnum(RegistrationType)
  registrationType?: RegistrationType;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  pan?: string;

  @IsOptional()
  @IsString()
  stateCode?: string;
}
