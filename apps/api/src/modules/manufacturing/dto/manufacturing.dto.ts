import { Allow, ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { BusinessType, CustomerStatus, EntityStatus, ManufactureProductKind, ManufactureQcDecision, ManufactureSourceType, ManufactureWasteType, ManufactureWorkOrderStatus, RegistrationType, SupplierType } from '@prisma/client';

export class ManufacturingLoginDto {
  @IsString()
  mobile!: string;

  @IsString()
  mpin!: string;

  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

export class CreateTenantProductDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsEnum(ManufactureProductKind)
  productKind!: ManufactureProductKind;

  @IsOptional()
  @IsString()
  variantName?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPrice?: number;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  buyPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  mrp?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discountPct?: number;

  @IsOptional()
  @IsString()
  hsnCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstPercent?: number;

  @IsOptional()
  isGstApplicable?: boolean;

  @IsOptional()
  @IsString()
  primaryUom?: string;

  @IsOptional()
  @IsString()
  secondaryUom?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  secondaryUomFactor?: number;

  @IsOptional()
  @IsString()
  sourceLevel?: string;

  @IsOptional()
  @IsString()
  honeyVariety?: string;

  @IsOptional()
  @IsIn(['HONEY', 'PACKAGING', 'OTHER'])
  rawMaterialClass?: string;

  @IsOptional()
  @IsString()
  finishType?: string;

  @IsOptional()
  @IsString()
  categoryLabel?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  unitsPerCase?: number;

  @IsOptional()
  @IsString()
  caseLabelPrefix?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  videoUrl?: string;

  /** Legal-entity brand (required for finished goods) */
  @IsOptional()
  @IsUUID()
  tenantBrandId?: string;

  /** Finished-good bundle: multiple size variations + case packs */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateProductVariantBundleDto)
  variants?: CreateProductVariantBundleDto[];
}

/** Copy a finished-good master (all variations + case packs) to other tenant brands. */
export class CloneProductToBrandsDto {
  @IsArray()
  @IsUUID('4', { each: true })
  tenantBrandIds!: string[];
}

export class VariantCasePackDto {
  @IsString()
  caseName!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  heightCm?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  breadthCm?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lengthCm?: number;

  @IsInt()
  @Min(1)
  unitsPerCase!: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class CreateProductVariantBundleDto {
  @IsString()
  variantName!: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsString()
  barcode?: string;

  @IsOptional()
  @IsIn(['KG', 'GM', 'PCS', 'ML', 'LTR', 'NOS', 'BTL', 'JAR', 'PAC'])
  primaryUom?: string;

  @IsNumber()
  @Min(0)
  netQuantity!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  mrp?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPrice?: number;

  @IsOptional()
  @IsString()
  caseLabelPrefix?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariantCasePackDto)
  casePacks?: VariantCasePackDto[];
}

export class SyncVariantCasePacksDto {
  @IsOptional()
  @IsString()
  caseLabelPrefix?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariantCasePackDto)
  casePacks!: VariantCasePackDto[];
}

export class UpdateProductProfileDto {
  @IsOptional()
  @IsEnum(ManufactureProductKind)
  productKind?: ManufactureProductKind;

  @IsOptional()
  @IsNumber()
  @Min(0)
  buyPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  mrp?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discountPct?: number;

  @IsOptional()
  @IsString()
  hsnCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstPercent?: number;

  @IsOptional()
  isGstApplicable?: boolean;

  @IsOptional()
  @IsString()
  primaryUom?: string;

  @IsOptional()
  @IsString()
  secondaryUom?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  secondaryUomFactor?: number;

  @IsOptional()
  @IsString()
  sourceLevel?: string;

  @IsOptional()
  @IsString()
  honeyVariety?: string;

  @IsOptional()
  @IsIn(['HONEY', 'PACKAGING', 'OTHER'])
  rawMaterialClass?: string;

  @IsOptional()
  @IsString()
  finishType?: string;

  @IsOptional()
  @IsString()
  categoryLabel?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  unitsPerCase?: number;

  @IsOptional()
  @IsString()
  caseLabelPrefix?: string;
}

export class CreateMfgCategoryDto {
  @IsEnum(ManufactureProductKind)
  productKind!: ManufactureProductKind;

  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateTenantProductDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  videoUrl?: string;

  @IsOptional()
  @IsUUID()
  tenantBrandId?: string | null;
}

export class UpsertProductVariantDto {
  @IsString()
  variantName!: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsString()
  barcode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  netQuantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  mrp?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPrice?: number;

  @IsOptional()
  @IsIn(['KG', 'GM', 'PCS', 'ML', 'LTR', 'NOS', 'BTL', 'JAR', 'PAC'])
  primaryUom?: string;

  @IsOptional()
  @IsString()
  caseLabelPrefix?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class BomLineDto {
  @IsUUID()
  componentProductId!: string;

  @IsNumber()
  @Min(0)
  qtyPerUnit!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  scrapPct?: number;
}

export class CreateBomDto {
  @IsUUID()
  finishedProductId!: string;

  @IsUUID()
  finishedVariantId!: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BomLineDto)
  lines!: BomLineDto[];
}

export class UpdateBomDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BomLineDto)
  lines?: BomLineDto[];

  @IsOptional()
  isActive?: boolean;
}

export class CreateWorkOrderDto {
  @IsUUID()
  finishedProductId!: string;

  @IsOptional()
  @IsUUID()
  finishedVariantId?: string;

  @IsOptional()
  @IsUUID()
  bomId?: string;

  @IsUUID()
  warehouseId!: string;

  @IsNumber()
  @Min(0.0001)
  qtyPlanned!: number;

  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CompleteWorkOrderDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  qtyProduced?: number;
}

export class PreviewProductionPlanDto {
  @IsUUID()
  finishedProductId!: string;

  @IsUUID()
  warehouseId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  qtyPlanned!: number;
}

export class UpdateManufactureSettingsDto {
  @IsOptional()
  @IsString()
  businessName?: string;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsOptional()
  @IsString()
  tagline?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  pan?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  pincode?: string;

  @IsOptional()
  @IsString()
  stateCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  defaultGstPercent?: number;

  @IsOptional()
  @IsString()
  bankName?: string;

  @IsOptional()
  @IsString()
  bankAccount?: string;

  @IsOptional()
  @IsString()
  bankIfsc?: string;

  @IsOptional()
  @IsString()
  invoicePrefix?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  primaryColor?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  loginBackgroundUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  loginBackgroundFade?: number;

  @IsOptional()
  @IsString()
  invoiceStampUrl?: string;

  @IsOptional()
  @IsString()
  invoiceSignatureUrl?: string;

  @IsOptional()
  @IsString()
  authorizedSignatoryName?: string;

  @IsOptional()
  @IsString()
  invoiceTermsNote?: string;

  @IsOptional()
  @IsString()
  invoiceFooterNote?: string;

  @IsOptional()
  @IsString()
  bankBranch?: string;

  @IsOptional()
  @IsString()
  bankUpi?: string;

  @IsOptional()
  @IsString()
  bankAccountHolder?: string;

  @IsOptional()
  invoiceConfig?: Record<string, unknown>;

  @IsOptional()
  hrmConfig?: Record<string, unknown>;
}

export class ConvertMfgInvoiceDto {
  @IsOptional()
  forceOnCredit?: boolean;
}

export class ProcurementLineDto {
  @IsUUID()
  tenantProductVariantId!: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsNumber()
  @Min(0)
  rate!: number;

  @IsOptional()
  @IsString()
  uom?: string;
}

export class CreateProcurementDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  supplierName?: string;

  @IsOptional()
  @IsString()
  supplierGstin?: string;

  @IsOptional()
  @IsString()
  invoiceNo?: string;

  @IsDateString()
  invoiceDate!: string;

  @IsUUID()
  warehouseId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstPercent?: number;

  @IsOptional()
  @IsIn(['PAID', 'CREDIT'])
  paymentTiming?: 'PAID' | 'CREDIT';

  @IsOptional()
  @IsIn(['CASH', 'BANK', 'UPI', 'CHEQUE'])
  paymentMode?: 'CASH' | 'BANK' | 'UPI' | 'CHEQUE';

  @IsOptional()
  @IsInt()
  @Min(0)
  creditDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  amountPaid?: number;

  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;

  @IsOptional()
  @IsString()
  documentUrl?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ocrConfidence?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsIn(['MANUAL', 'AI_SCAN'])
  entrySource?: 'MANUAL' | 'AI_SCAN';

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProcurementLineDto)
  lines!: ProcurementLineDto[];
}

export class RecordWasteDto {
  @IsUUID()
  productId!: string;

  @IsOptional()
  @IsUUID()
  variantId?: string;

  @IsUUID()
  warehouseId!: string;

  @IsEnum(ManufactureWasteType)
  wasteType!: ManufactureWasteType;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsUUID()
  workOrderId?: string;
}

export class PoLineDto {
  @IsUUID()
  tenantProductVariantId!: string;

  @IsString()
  productName!: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsNumber()
  @Min(0)
  rate!: number;

  @IsOptional()
  @IsString()
  uom?: string;

  @IsOptional()
  @IsString()
  rateUom?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cansOrdered?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estKgPerCan?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstPercent?: number;

  @IsOptional()
  isGstApplicable?: boolean;
}

export class CreatePurchaseOrderDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  supplierName?: string;

  @IsUUID()
  warehouseId!: string;

  @IsDateString()
  orderDate!: string;

  @IsOptional()
  @IsString()
  poCategory?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  advanceAmount?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PoLineDto)
  lines!: PoLineDto[];
}

export class GrnLineDto {
  @IsUUID()
  tenantProductVariantId!: string;

  @IsString()
  productName!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  declaredQty?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  grossWeight?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tareWeight?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  netWeight?: number;

  @IsNumber()
  @Min(0)
  acceptedQty!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rejectedQty?: number;

  @IsNumber()
  @Min(0)
  rate!: number;

  @IsOptional()
  @IsString()
  supplierLotNo?: string;
}

export class CreateGrnDto {
  @IsOptional()
  @IsUUID()
  purchaseOrderId?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  supplierName?: string;

  @IsUUID()
  warehouseId!: string;

  @IsDateString()
  receivedDate!: string;

  @IsOptional()
  @IsEnum(ManufactureSourceType)
  sourceType?: ManufactureSourceType;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrnLineDto)
  lines!: GrnLineDto[];
}

export class QcDecisionDto {
  @IsString()
  entityType!: string;

  @IsUUID()
  entityId!: string;

  @IsEnum(ManufactureQcDecision)
  decision!: ManufactureQcDecision;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  moisturePct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sugarBrickValue?: number;

  @IsOptional()
  @IsNumber()
  roomTempC?: number;
}

export class HoneyCanEntryDto {
  @IsUUID()
  variantId!: string;

  @IsString()
  honeyTypeName!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  grossWeightKg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tareWeightKg?: number;

  @IsNumber()
  @Min(0.0001)
  netWeightKg!: number;

  @IsNumber()
  @Min(0)
  ratePerKg!: number;
}

export class CreateHoneyGrnDto {
  @IsOptional()
  @IsUUID()
  purchaseOrderId?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  supplierName?: string;

  @IsUUID()
  warehouseId!: string;

  @IsDateString()
  receivedDate!: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HoneyCanEntryDto)
  cans!: HoneyCanEntryDto[];
}

export class RecordPartnerPaymentDto {
  @IsUUID()
  partnerId!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsDateString()
  entryDate?: string;
}

export class QcHoneyCanDto {
  @IsUUID()
  canId!: string;

  @IsEnum(ManufactureQcDecision)
  decision!: ManufactureQcDecision;

  @IsNumber()
  @Min(0)
  moisturePct!: number;

  @IsNumber()
  @Min(0)
  sugarBrickValue!: number;

  @IsNumber()
  roomTempC!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

/** Revise lab readings on a can that already passed QC (no second stock post). */
export class UpdateHoneyCanQcDto {
  @IsNumber()
  @Min(0)
  moisturePct!: number;

  @IsNumber()
  @Min(0)
  sugarBrickValue!: number;

  @IsNumber()
  roomTempC!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateProcessingTankDto {
  @IsUUID()
  warehouseId!: string;

  @IsString()
  name!: string;

  @IsString()
  tankCode!: string;

  @IsNumber()
  @Min(1)
  capacityLiters!: number;

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  honeyDensityKgPerLiter?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class PourCanToTankDto {
  @IsUUID()
  tankId!: string;

  @IsOptional()
  @IsUUID()
  canId?: string;

  @IsOptional()
  @IsString()
  barcode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  honeyKg?: number;

  @IsOptional()
  allowReadyTank?: boolean;

  /** Finished goods this tank lot will pack into — filters compatible raw cans */
  @IsOptional()
  @IsUUID()
  linkedFinishedProductId?: string;

  /** Multiple FG SKUs (multi-brand Wild Honey, etc.) — can must match any linked BOM */
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  linkedFinishedProductIds?: string[];
}

export class FinalizeTankLotDto {
  @IsUUID()
  tankId!: string;

  @IsNumber()
  @Min(0)
  moisturePct!: number;

  @IsNumber()
  @Min(0)
  sugarBrickValue!: number;

  @IsNumber()
  roomTempC!: number;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateHoneyBomSpecDto {
  @IsOptional()
  @IsString()
  rawHoneyName?: string;

  @IsNumber()
  @Min(0)
  honeyPerUnitKg!: number;

  @IsOptional()
  @IsString()
  honeyUom?: string;

  @IsOptional()
  @IsUUID()
  bottleProductId?: string;

  @IsOptional()
  @IsUUID()
  capProductId?: string;

  @IsOptional()
  @IsUUID()
  stickerProductId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  bottlesPerUnit?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  capsPerUnit?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  stickersPerUnit?: number;
}

export class CreatePackingRunDto {
  @IsUUID()
  bomId!: string;

  @IsUUID()
  tankLotId!: string;

  @IsUUID()
  warehouseId!: string;

  @IsNumber()
  @Min(1)
  qtyBottles!: number;
}

export class BulkPackingRunLineDto {
  @IsUUID()
  bomId!: string;

  @IsNumber()
  @Min(1)
  qtyBottles!: number;
}

export class CreateBulkPackingRunsDto {
  @IsUUID()
  tankLotId!: string;

  @IsUUID()
  warehouseId!: string;

  @ValidateNested({ each: true })
  @Type(() => BulkPackingRunLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  lines!: BulkPackingRunLineDto[];
}

export class RequestTankWastageDto {
  @IsUUID()
  tankId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  packedKg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  wastageKg?: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class EmptyTankDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ApproveTankWastageDto {
  @IsBoolean()
  approve!: boolean;
}

export type MfgPartnerKind = 'supplier' | 'b2b_customer' | 'b2c_customer' | 'both';

export class MfgPartnerAddressDto {
  @IsString()
  @IsNotEmpty()
  addressLine1!: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  pincode?: string;

  @IsOptional()
  @IsString()
  country?: string;
}

export class MfgPartnerFinanceDto {
  @IsOptional()
  @IsString()
  interestSlabId?: string | null;

  @IsOptional()
  @IsBoolean()
  interestEnabled?: boolean;

  @IsOptional()
  @IsIn(['DEALER', 'DISTRIBUTOR'])
  dealerKind?: 'DEALER' | 'DISTRIBUTOR' | null;
}

export class CreateMfgPartnerDto {
  @IsIn(['supplier', 'b2b_customer', 'b2c_customer', 'both'])
  partnerKind!: MfgPartnerKind;

  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  @IsNotEmpty()
  legalName!: string;

  @IsString()
  @IsNotEmpty()
  displayName!: string;

  @IsString()
  @IsNotEmpty()
  mobile!: string;

  @IsOptional()
  @IsString()
  alternateMobile?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  pan?: string;

  @IsOptional()
  @IsEnum(RegistrationType)
  registrationType?: RegistrationType;

  @IsOptional()
  @IsEnum(SupplierType)
  supplierType?: SupplierType;

  @IsOptional()
  @IsString()
  stateCode?: string;

  @IsOptional()
  @IsEnum(BusinessType)
  businessType?: BusinessType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => MfgPartnerAddressDto)
  billingAddress?: MfgPartnerAddressDto;

  /** Opening advance paid to supplier/farmer — posts ADVANCE_PAID ledger entry */
  @IsOptional()
  @IsNumber()
  @Min(0)
  advanceAmount?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => MfgPartnerFinanceDto)
  mfgFinance?: MfgPartnerFinanceDto;
}

export class QuickMfgCustomerDto {
  @IsString()
  @IsNotEmpty()
  displayName!: string;

  @IsString()
  @IsNotEmpty()
  mobile!: string;

  @IsOptional()
  @IsString()
  gstin?: string;
}

export class UpdateMfgPartnerDto {
  @IsOptional()
  @IsIn(['supplier', 'b2b_customer', 'b2c_customer', 'both'])
  partnerKind?: MfgPartnerKind;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsString()
  mobile?: string;

  @IsOptional()
  @IsString()
  alternateMobile?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  pan?: string;

  @IsOptional()
  @IsEnum(RegistrationType)
  registrationType?: RegistrationType;

  @IsOptional()
  @IsEnum(SupplierType)
  supplierType?: SupplierType;

  @IsOptional()
  @IsString()
  stateCode?: string;

  @IsOptional()
  @IsEnum(BusinessType)
  businessType?: BusinessType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  creditLimit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsEnum(CustomerStatus)
  customerStatus?: CustomerStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => MfgPartnerAddressDto)
  billingAddress?: MfgPartnerAddressDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => MfgPartnerFinanceDto)
  mfgFinance?: MfgPartnerFinanceDto;
}

export class UpdateMfgPartnerCreditDto {
  @IsNumber()
  @Min(0)
  creditLimit!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;
}

export class MfgSupplyBillLineDto {
  @IsUUID()
  tenantProductVariantId!: string;

  @IsOptional()
  @IsString()
  productName?: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsOptional()
  @IsString()
  uom?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rate?: number;

  @IsOptional()
  @IsIn(['PCS', 'CASE'])
  billingUnit?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  unitsPerCase?: number;

  @IsOptional()
  @IsBoolean()
  isFree?: boolean;

  @IsOptional()
  @IsUUID()
  schemeId?: string;

  @IsOptional()
  @IsUUID()
  freeItemSchemeId?: string;

  /** Counter sale: bill from this FG production batch (honey lot). */
  @IsOptional()
  @IsUUID()
  productionBatchId?: string;
}

export class MfgSupplyBillPaymentSplitDto {
  @IsIn(['CASH', 'UPI', 'BANK'])
  paymentMode!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  transactionRef?: string;
}

export class CreateMfgSupplyBillDto {
  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsIn(['RETAIL', 'WHOLESALE', 'B2B', 'B2C', 'RETAIL_BRANCH', 'FIELD', 'INTERNAL'])
  saleChannel?: string;

  @IsOptional()
  @IsUUID()
  workSiteId?: string;

  @ValidateIf((o: CreateMfgSupplyBillDto) => !o.payments?.length)
  @IsIn(['CASH', 'CREDIT', 'UPI', 'BANK', 'SPLIT'])
  paymentMode?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgSupplyBillPaymentSplitDto)
  payments?: MfgSupplyBillPaymentSplitDto[];

  /** UPI / bank reference when paymentMode is UPI or BANK */
  @IsOptional()
  @IsString()
  transactionRef?: string;

  /** Cashfree PG order id after customer paid via branch QR */
  @IsOptional()
  @IsString()
  cashfreeOrderId?: string;

  /** Razorpay Standard Checkout / UPI QR after customer paid */
  @IsOptional()
  @IsString()
  razorpayOrderId?: string;

  @IsOptional()
  @IsString()
  razorpayPaymentId?: string;

  @IsOptional()
  @IsString()
  razorpaySignature?: string;

  /** Retail UPI: bill saved, payment pending accounts approval (UTR only — screenshot auto-posts). */
  @IsOptional()
  @IsBoolean()
  paymentAwaitingApproval?: boolean;

  /** UPI success screenshot (upload via payment-proofs API) when pending approval */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  paymentProofUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  paymentProofName?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsUUID()
  retailBranchId?: string;

  @IsOptional()
  @IsDateString()
  billDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  advanceAmount?: number;

  @IsOptional()
  @IsString()
  vehicleNo?: string;

  @IsOptional()
  @IsString()
  driverName?: string;

  @IsOptional()
  @IsString()
  driverMobile?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  /** Child IC-PO fulfilled via plant internal sale (bill to child company). */
  @IsOptional()
  @IsUUID()
  interCompanyPurchaseOrderId?: string;

  /** One-time owner-generated retail discount code */
  @IsOptional()
  @IsString()
  discountCode?: string;

  @IsOptional()
  @IsString()
  customerMobile?: string;

  /** EXCLUSIVE = rate is before GST; INCLUSIVE = rate includes GST */
  @IsOptional()
  @IsIn(['INCLUSIVE', 'EXCLUSIVE'])
  gstTreatment?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgSupplyBillLineDto)
  lines!: MfgSupplyBillLineDto[];
}

export class CreateRetailDiscountCodeDto {
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(9_999_999)
  discountAmount?: number;

  @IsOptional()
  @IsUUID()
  customerPartnerId?: string;

  @IsOptional()
  @IsString()
  customerMobile?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsUUID()
  retailBranchId?: string;

  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9999)
  maxUses?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ValidateRetailDiscountCodeDto {
  @IsString()
  code!: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsString()
  customerMobile?: string;
}

export class RecordMfgSupplyBillPaymentDto {
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  receiptNo?: string;

  @IsOptional()
  @IsString()
  paymentMode?: string;

  @IsOptional()
  @IsString()
  transactionRef?: string;

  @IsOptional()
  @IsString()
  documentUrl?: string;

  @IsOptional()
  @IsString()
  documentName?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  razorpayOrderId?: string;

  @IsOptional()
  @IsString()
  razorpayPaymentId?: string;

  @IsOptional()
  @IsString()
  razorpaySignature?: string;
}

export class RejectMfgPaymentDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ScanMfgGatePassDto {
  @IsString()
  @IsNotEmpty()
  qrToken!: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  exitPhotoUrl?: string;

  @IsOptional()
  @IsString()
  exitPhotoName?: string;
}

/** Desk approval from gate pass list (no QR scan). */
export class ApproveMfgGatePassExitDto {
  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  exitPhotoUrl?: string;

  @IsOptional()
  @IsString()
  exitPhotoName?: string;
}

export class CreateMfgDepartmentDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class UpdateMfgDepartmentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class CreateMfgDesignationDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class UpdateMfgDesignationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class CreateMfgShiftDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  startTime!: string;

  @IsString()
  endTime!: string;

  @IsOptional()
  @IsNumber()
  graceMinutes?: number;
}

export class UpdateMfgShiftDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  startTime?: string;

  @IsOptional()
  @IsString()
  endTime?: string;

  @IsOptional()
  @IsNumber()
  graceMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class MfgEmployeeWarehouseAssignmentDto {
  @IsUUID()
  warehouseId!: string;

  @IsIn(['KEEPER', 'SUPERVISOR', 'RECEIVER', 'DISPATCHER'])
  staffRole!: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class CreateMfgWarehouseDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  code!: string;

  /** Retail branch — optional when businessUnitId is set (main-plan godowns). */
  @IsOptional()
  @IsUUID()
  branchId?: string;

  /** Main unit — used when no retail branches exist; auto-links an internal branch. */
  @IsOptional()
  @IsUUID()
  businessUnitId?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  stateCode?: string;

  @IsOptional()
  @IsString()
  pincode?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsIn(['FACTORY', 'DEPOT', 'BRANCH_STORE', 'TRANSIT'])
  warehouseKind?: string;

  @IsOptional()
  @IsBoolean()
  isTransitHub?: boolean;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;
}

export class UpdateMfgWarehouseDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  businessUnitId?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  stateCode?: string;

  @IsOptional()
  @IsString()
  pincode?: string;

  @IsOptional()
  @IsString()
  gstin?: string | null;

  @IsOptional()
  @IsIn(['FACTORY', 'DEPOT', 'BRANCH_STORE', 'TRANSIT'])
  warehouseKind?: string;

  @IsOptional()
  @IsBoolean()
  isTransitHub?: boolean;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;
}

export class UpdateMfgOrgBranchDto {
  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;

  @IsOptional()
  @IsUUID()
  businessUnitId?: string;
}

export class CreateTenantBrandDto {
  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class UpdateTenantBrandDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class UpdateMfgWarehouseProfileDto {
  @IsOptional()
  @IsString()
  gstin?: string | null;

  @IsOptional()
  @IsString()
  stateCode?: string | null;

  @IsOptional()
  @IsString()
  state?: string | null;

  @IsOptional()
  @IsString()
  city?: string | null;

  @IsOptional()
  @IsString()
  pincode?: string | null;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;

  @IsOptional()
  @IsIn(['FACTORY', 'DEPOT', 'BRANCH_STORE', 'TRANSIT'])
  warehouseKind?: string;

  @IsOptional()
  @IsBoolean()
  isTransitHub?: boolean;
}

export class MfgStockTransferLineDto {
  @IsUUID()
  variantId!: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitCost?: number;

  @IsOptional()
  @IsString()
  lotNo?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsOptional()
  @IsUUID()
  productionBatchId?: string;
}

export class CreateMfgStockTransferDto {
  @IsUUID()
  fromWarehouseId!: string;

  /** Destination godown — omit when sending toRetailBranchId */
  @IsOptional()
  @IsUUID()
  toWarehouseId?: string;

  /** Sales branch / outlet — system resolves internal stock location */
  @IsOptional()
  @IsUUID()
  toRetailBranchId?: string;

  @IsOptional()
  @IsUUID()
  transitWarehouseId?: string;

  @IsDateString()
  transferDate!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgStockTransferLineDto)
  lines!: MfgStockTransferLineDto[];

  @IsOptional()
  @IsString()
  vehicleNo?: string;

  @IsOptional()
  @IsUUID()
  fleetVehicleId?: string;

  @IsOptional()
  @IsString()
  transporterName?: string;

  @IsOptional()
  @IsString()
  lrNo?: string;

  @IsOptional()
  @IsString()
  ewayBillNo?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  /** Plant step 2 — delivery to child depot after internal sale (cross-GST). */
  @IsOptional()
  @IsUUID()
  interCompanyPurchaseOrderId?: string;
}

export class PreviewMfgStockTransferDto {
  @IsUUID()
  fromWarehouseId!: string;

  @IsUUID()
  toWarehouseId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgStockTransferLineDto)
  lines!: MfgStockTransferLineDto[];
}

export class DispatchMfgStockTransferDto {
  @IsOptional()
  @IsString()
  vehicleNo?: string;

  @IsOptional()
  @IsString()
  transporterName?: string;

  @IsOptional()
  @IsString()
  driverName?: string;

  @IsOptional()
  @IsString()
  driverMobile?: string;

  @IsOptional()
  @IsString()
  lrNo?: string;

  @IsOptional()
  @IsString()
  ewayBillNo?: string;

  @IsOptional()
  @IsBoolean()
  generateEwayBill?: boolean;
}

export class DriverTrackLocationDto {
  @IsString()
  token!: string;

  @IsNumber()
  latitude!: number;

  @IsNumber()
  longitude!: number;

  @IsOptional()
  @IsNumber()
  accuracyM?: number;
}

export class UpdateMfgStockTransferDto {
  @IsOptional()
  @IsDateString()
  transferDate?: string;

  @IsOptional()
  @IsUUID()
  transitWarehouseId?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgStockTransferLineDto)
  lines?: MfgStockTransferLineDto[];

  @IsOptional()
  @IsString()
  vehicleNo?: string;

  @IsOptional()
  @IsUUID()
  fleetVehicleId?: string | null;

  @IsOptional()
  @IsString()
  transporterName?: string;

  @IsOptional()
  @IsString()
  lrNo?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateMfgEmployeeDto {
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @IsOptional()
  @IsString()
  mobile?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsUUID()
  designationId?: string;

  @IsOptional()
  @IsUUID()
  shiftId?: string;

  @IsOptional()
  @IsString()
  roleCode?: string;

  @IsOptional()
  @IsString()
  workPlacement?: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @IsOptional()
  @IsBoolean()
  enableLoginAccess?: boolean;

  @IsOptional()
  @IsString()
  employeeType?: string;

  @IsOptional()
  @IsString()
  wageType?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyWage?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlySalary?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryBasic?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryHra?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryTa?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryDa?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tdsRatePct?: number;

  @IsOptional()
  @IsBoolean()
  incentiveEligible?: boolean;

  @IsOptional()
  @IsBoolean()
  incentivePaySeparately?: boolean;

  @IsOptional()
  @IsBoolean()
  isFieldStaff?: boolean;

  @IsOptional()
  @IsString()
  workLocation?: string;

  @IsOptional()
  @IsString()
  territory?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsString()
  panNo?: string;

  @IsOptional()
  @IsString()
  aadhaarNo?: string;

  @IsOptional()
  @IsString()
  bankName?: string;

  @IsOptional()
  @IsString()
  bankAccountNo?: string;

  @IsOptional()
  @IsString()
  bankIfsc?: string;

  @IsOptional()
  @IsNumber()
  noticePeriodDays?: number;

  @IsOptional()
  @IsDateString()
  probationEndDate?: string;

  @IsOptional()
  @IsDateString()
  agreementStartDate?: string;

  @IsOptional()
  @IsDateString()
  agreementEndDate?: string;

  @IsOptional()
  @IsBoolean()
  pfEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  esiEnabled?: boolean;

  @IsOptional()
  @IsString()
  emergencyContact?: string;

  @IsOptional()
  @IsString()
  emergencyMobile?: string;

  @IsOptional()
  @IsDateString()
  joinedAt?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgEmployeeWarehouseAssignmentDto)
  warehouseAssignments?: MfgEmployeeWarehouseAssignmentDto[];
}

export class UpdateMfgEmployeeDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  mobile?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsUUID()
  designationId?: string;

  @IsOptional()
  @IsUUID()
  shiftId?: string;

  @IsOptional()
  @IsString()
  roleCode?: string;

  @IsOptional()
  @IsString()
  workPlacement?: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @IsOptional()
  @IsBoolean()
  enableLoginAccess?: boolean;

  @IsOptional()
  @IsString()
  employeeType?: string;

  @IsOptional()
  @IsString()
  wageType?: string;

  @IsOptional()
  @IsNumber()
  dailyWage?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlySalary?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryBasic?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryHra?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryTa?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryDa?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tdsRatePct?: number;

  @IsOptional()
  @IsBoolean()
  incentiveEligible?: boolean;

  @IsOptional()
  @IsBoolean()
  incentivePaySeparately?: boolean;

  @IsOptional()
  @IsBoolean()
  isFieldStaff?: boolean;

  @IsOptional()
  @IsString()
  workLocation?: string;

  @IsOptional()
  @IsString()
  territory?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsNumber()
  noticePeriodDays?: number;

  @IsOptional()
  @IsDateString()
  agreementStartDate?: string;

  @IsOptional()
  @IsDateString()
  agreementEndDate?: string;

  @IsOptional()
  @IsBoolean()
  pfEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  esiEnabled?: boolean;

  @IsOptional()
  @IsString()
  bankName?: string;

  @IsOptional()
  @IsString()
  bankAccountNo?: string;

  @IsOptional()
  @IsString()
  bankIfsc?: string;

  @IsOptional()
  @IsString()
  panNo?: string;

  @IsOptional()
  @IsString()
  aadhaarNo?: string;

  @IsOptional()
  @IsString()
  emergencyContact?: string;

  @IsOptional()
  @IsString()
  emergencyMobile?: string;

  @IsOptional()
  @IsDateString()
  joinedAt?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsDateString()
  resignedAt?: string;

  @IsOptional()
  @IsDateString()
  lastWorkingDate?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgEmployeeWarehouseAssignmentDto)
  warehouseAssignments?: MfgEmployeeWarehouseAssignmentDto[];
}

export class InviteMfgEmployeeDto {
  @IsString()
  email!: string;

  @IsString()
  mobile!: string;

  @IsOptional()
  @IsString()
  mpin?: string;

  @IsOptional()
  @IsString()
  roleCode?: string;

  @IsOptional()
  @IsString()
  password?: string;
}

export class CreateMfgEmployeeDocumentDto {
  @IsString()
  docType!: string;

  @IsString()
  title!: string;

  @IsString()
  fileUrl!: string;

  @IsOptional()
  @IsString()
  fileName?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class CreateMfgEmployeeExperienceDto {
  @IsString()
  companyName!: string;

  @IsString()
  roleTitle!: string;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class MarkMfgAttendanceDto {
  @IsUUID()
  employeeId!: string;

  @IsDateString()
  workDate!: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  shiftId?: string;

  @IsOptional()
  @IsDateString()
  checkIn?: string;

  @IsOptional()
  @IsDateString()
  checkOut?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsString()
  locationNote?: string;

  @IsOptional()
  @IsString()
  checkInPhotoUrl?: string;

  @IsOptional()
  @IsString()
  checkOutPhotoUrl?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class FieldMfgCheckInDto {
  @IsUUID()
  employeeId!: string;

  @IsNumber()
  latitude!: number;

  @IsNumber()
  longitude!: number;

  @IsOptional()
  @IsString()
  locationNote?: string;

  @IsOptional()
  @IsString()
  checkInPhotoUrl?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class FaceMfgCheckInDto {
  @IsUUID()
  employeeId!: string;

  @IsString()
  checkInPhotoUrl!: string;

  @IsNumber()
  latitude!: number;

  @IsNumber()
  longitude!: number;

  @IsOptional()
  @IsString()
  locationNote?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class FieldMfgRoutePingDto {
  @IsUUID()
  employeeId!: string;

  @IsNumber()
  latitude!: number;

  @IsNumber()
  longitude!: number;

  @IsOptional()
  @IsNumber()
  accuracyM?: number;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsString()
  visitNote?: string;

  @IsOptional()
  @IsIn(['CHECK_IN', 'VISIT', 'CHECK_OUT'])
  pingType?: 'CHECK_IN' | 'VISIT' | 'CHECK_OUT';
}

export class MfgIdCardBatchPdfDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  employeeIds!: string[];

  @IsOptional()
  @IsUUID()
  retailBranchId?: string;
}

export class MfgPayrollPeriodDto {
  @IsDateString()
  from!: string;

  @IsDateString()
  to!: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @IsOptional()
  @IsUUID()
  retailBranchId?: string;

  @IsOptional()
  @IsUUID()
  employeeId?: string;

  /** PLANT | UNIT_ADMIN | TRADE_BRANCH | HQ_GROUP | FIELD | WAREHOUSE */
  @IsOptional()
  @IsString()
  workPlacement?: string;

  /** branch = outlet staff; company = not on any active outlet roster */
  @IsOptional()
  @IsIn(['branch', 'company'])
  workforceScope?: 'branch' | 'company';
}

export class UpdateMfgPayrollLineDto {
  @IsOptional()
  @IsNumber()
  incentives?: number;

  @IsOptional()
  @IsNumber()
  branchIncentive?: number;

  @IsOptional()
  @IsNumber()
  tdsDeduction?: number;

  @IsOptional()
  @IsNumber()
  fineDeduction?: number;

  @IsOptional()
  @IsNumber()
  advanceRecovery?: number;

  @IsOptional()
  @IsNumber()
  advanceInterest?: number;

  @IsOptional()
  @IsNumber()
  otherDeduction?: number;

  @IsOptional()
  @IsNumber()
  manualAdjustment?: number;

  @IsOptional()
  @IsString()
  incentiveNotes?: string;

  @IsOptional()
  @IsString()
  lineNotes?: string;
}

export class CreateMfgLeaveTypeDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsNumber()
  annualDays!: number;

  @IsOptional()
  @IsBoolean()
  isPaid?: boolean;
}

export class UpdateMfgLeaveTypeDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  annualDays?: number;

  @IsOptional()
  @IsBoolean()
  isPaid?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class InitMfgLeaveBalancesDto {
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsOptional()
  @IsNumber()
  year?: number;

  /** When true (default), refresh allotted days from role/designation leave policy. */
  @IsOptional()
  @IsBoolean()
  syncFromPolicy?: boolean;
}

export class UpsertMfgLeavePolicyDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsArray()
  lines!: { leaveTypeId: string; annualDays: number }[];
}

export class UpdateMfgLeavePolicyDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  lines?: { leaveTypeId: string; annualDays: number }[];
}

export class SetMfgLeavePolicyRoleRuleDto {
  @IsString()
  roleCode!: string;

  @IsUUID()
  policyId!: string;
}

export class SetMfgDesignationLeavePolicyDto {
  @IsOptional()
  @IsUUID()
  leavePolicyId?: string | null;
}

export class UpdateMfgLeaveBalanceDto {
  @IsNumber()
  allotted!: number;
}

export class ApplyMfgLeaveDto {
  @IsUUID()
  employeeId!: string;

  @IsUUID()
  leaveTypeId!: string;

  @IsDateString()
  fromDate!: string;

  @IsDateString()
  toDate!: string;

  @IsNumber()
  days!: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class RevokeMfgLeaveDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ReviewMfgLeaveDto {
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  rejectionReason?: string;

  /** Branch managers must pass outlet id — request employee must be active staff on that branch. */
  @IsOptional()
  @IsUUID()
  retailBranchId?: string;
}

export class CreateMfgAdvanceDto {
  @IsUUID()
  employeeId!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsDateString()
  advanceDate?: string;

  /** AUTO_CAP (30% of earned basic) | FIXED_MONTHLY | ONE_TIME (full balance this run). */
  @IsOptional()
  @IsIn(['AUTO_CAP', 'FIXED_MONTHLY', 'ONE_TIME'])
  recoveryMode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyRecoveryAmount?: number;

  /** Simple monthly % on outstanding (monthly wage staff only). */
  @IsOptional()
  @IsNumber()
  @Min(0)
  interestRatePctMonthly?: number;
}

export class CreateMfgDeductionDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(['FINE', 'ADVANCE_RECOVERY', 'OTHER'])
  deductionType!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsDateString()
  deductionDate?: string;

  @IsOptional()
  @IsIn(['ONE_TIME', 'MONTHLY'])
  schedule?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyAmount?: number;
}

export class InitiateMfgExitDto {
  @IsUUID()
  employeeId!: string;

  @IsDateString()
  resignedAt!: string;

  @IsDateString()
  lastWorkingDate!: string;

  @IsOptional()
  @IsNumber()
  noticeServedDays?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateMfgExitChecklistDto {
  @IsArray()
  checklist!: Array<{ key: string; done: boolean; notes?: string }>;

  @IsOptional()
  @IsNumber()
  finalSettlement?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateMfgExpenseCategoryDto {
  @IsString()
  name!: string;
}

export class CreateMfgExpenseDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tdsAmount?: number;

  @IsOptional()
  @IsString()
  vendorName?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  referenceNo?: string;

  @IsOptional()
  @IsString()
  paidVia?: string;

  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsOptional()
  @IsUUID()
  retailBranchId?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsString()
  receiptFileName?: string;
}

export class UpdateMfgExpenseDto {
  @IsOptional()
  @IsString()
  retailBranchId?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateMfgIncomeDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsDateString()
  incomeDate?: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstAmount?: number;

  @IsOptional()
  @IsString()
  receivedVia?: string;

  @IsOptional()
  @IsString()
  payerName?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  referenceNo?: string;

  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsString()
  receiptFileName?: string;
}

export class RejectMfgTreasuryDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ApproveMfgCashTransferDto {
  @IsOptional()
  @IsString()
  @MinLength(6)
  utrNumber?: string;

  @IsOptional()
  @IsString()
  bankSlipUrl?: string;
}

export class CreateMfgCashTransferDto {
  @IsUUID()
  retailBranchId!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  transferDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsIn(['BANK', 'UPI'])
  toAccount?: 'BANK' | 'UPI';

  @IsOptional()
  @IsUUID()
  bankAccountId?: string;
}

/** Manual cash book receipt or payment (adjustment voucher). */
export class CreateMfgTreasuryVoucherDto {
  @IsIn(['IN', 'OUT'])
  direction!: 'IN' | 'OUT';

  @IsIn(['CASH', 'BANK', 'UPI'])
  account!: 'CASH' | 'BANK' | 'UPI';

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @MinLength(3)
  narration!: string;

  @IsOptional()
  @IsDateString()
  entryDate?: string;

  @IsOptional()
  @IsString()
  refNo?: string;

  @IsOptional()
  @IsUUID()
  retailBranchId?: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @IsOptional()
  @IsUUID()
  bankAccountId?: string;
}

export class RecordPartnerReceiptDto {
  @IsUUID()
  partnerId!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  refNo?: string;

  @IsOptional()
  @IsString()
  paymentMode?: string;

  @IsOptional()
  @IsString()
  transactionRef?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsDateString()
  entryDate?: string;
}

export class UpdateMfgFinanceSettingsDto {
  @IsOptional()
  @IsBoolean()
  enableOverdueInterest?: boolean;

  @IsOptional()
  @IsBoolean()
  enableCashDiscount?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  defaultAnnualRate?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  graceDaysAfterDue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minInterestAmount?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  creditNoteValidityDays?: number;
}

export class InterestSlabTierDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsInt()
  @Min(1)
  fromDays!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  toDays?: number;

  @IsNumber()
  @Min(0)
  annualRatePercent!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateMfgInterestSlabDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  annualRate?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  graceDaysAfterDue?: number;

  @IsOptional()
  @IsBoolean()
  gstApplicable?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstRatePercent?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InterestSlabTierDto)
  tiers?: InterestSlabTierDto[];
}

export class UpdateMfgInterestSlabDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  annualRate?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  graceDaysAfterDue?: number;

  @IsOptional()
  @IsBoolean()
  gstApplicable?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstRatePercent?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InterestSlabTierDto)
  tiers?: InterestSlabTierDto[];
}

export class SettlePartnerInterestDto {
  @IsNumber()
  @Min(0.01)
  interestAmount!: number;

  @IsOptional()
  @IsBoolean()
  waiveRemaining?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  waiveAmount?: number;

  @IsOptional()
  @IsString()
  paymentMode?: string;

  @IsOptional()
  @IsString()
  transactionRef?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateMfgCashDiscountSlabDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsUUID()
  planId?: string;

  @IsInt()
  @Min(1)
  maxDays!: number;

  @IsNumber()
  @Min(0)
  discountPercent!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateMfgCashDiscountSlabDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsUUID()
  planId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discountPercent?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class RunMfgInterestDto {
  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsDateString()
  asOfDate?: string;
}

export class DueReceivablesQueryDto {
  @IsOptional()
  @IsDateString()
  dueFrom?: string;

  @IsOptional()
  @IsDateString()
  dueTo?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsString()
  pincode?: string;

  @IsOptional()
  @IsString()
  routeCode?: string;

  @IsOptional()
  @IsIn(['today', 'tomorrow', 'week', 'overdue', 'later'])
  bucket?: 'today' | 'tomorrow' | 'week' | 'overdue' | 'later';
}

export class CreateMfgSalesSchemeDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(['BUY_X_GET_Y', 'VALUE_TARGET', 'QTY_TARGET'])
  schemeType!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  partnerKinds?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  windowDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  targetValue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  targetQtyKg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  buyQty?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  freeQty?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rewardAmount?: number;

  @IsOptional()
  @IsUUID()
  variantId?: string;

  @IsOptional()
  @IsUUID()
  freeVariantId?: string;

  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @IsOptional()
  @IsDateString()
  validTo?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateMfgSalesSchemeDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsIn(['BUY_X_GET_Y', 'VALUE_TARGET', 'QTY_TARGET'])
  schemeType?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  partnerKinds?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  windowDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  targetValue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  targetQtyKg?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  buyQty?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  freeQty?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rewardAmount?: number;

  @IsOptional()
  @IsUUID()
  variantId?: string;

  @IsOptional()
  @IsUUID()
  freeVariantId?: string;

  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @IsOptional()
  @IsDateString()
  validTo?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class IssueMfgCreditNoteDto {
  @IsUUID()
  partnerId!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  validityDays?: number;
}

export class ApplyMfgCreditNoteLineDto {
  @IsUUID()
  creditNoteId!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;
}

export class ApplyMfgCreditNotesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplyMfgCreditNoteLineDto)
  applications!: ApplyMfgCreditNoteLineDto[];
}

export class ApplyPartnerWalletDto {
  @IsUUID()
  billId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amount?: number;

  @IsOptional()
  @IsUUID()
  creditNoteId?: string;
}

export class CreateMfgFreeItemSchemeDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsUUID()
  buyTenantProductId?: string;

  @IsOptional()
  @IsUUID()
  buyVariantId?: string;

  @IsOptional()
  @IsIn(['SAME_AS_BOUGHT', 'OTHER_PRODUCT', 'SPECIFIC_VARIANT'])
  freeGrantType?: 'SAME_AS_BOUGHT' | 'OTHER_PRODUCT' | 'SPECIFIC_VARIANT';

  @IsOptional()
  @IsUUID()
  freeTenantProductId?: string;

  @IsOptional()
  @IsUUID()
  freeVariantId?: string;

  @IsNumber()
  @Min(1)
  buyQty!: number;

  @IsNumber()
  @Min(1)
  freeQty!: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  partnerKinds?: string[];

  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @IsOptional()
  @IsDateString()
  validTo?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateMfgFreeItemSchemeDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsUUID()
  buyTenantProductId?: string;

  @IsOptional()
  @IsUUID()
  buyVariantId?: string;

  @IsOptional()
  @IsIn(['SAME_AS_BOUGHT', 'OTHER_PRODUCT', 'SPECIFIC_VARIANT'])
  freeGrantType?: 'SAME_AS_BOUGHT' | 'OTHER_PRODUCT' | 'SPECIFIC_VARIANT';

  @IsOptional()
  @IsUUID()
  freeTenantProductId?: string;

  @IsOptional()
  @IsUUID()
  freeVariantId?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  buyQty?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  freeQty?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  partnerKinds?: string[];

  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @IsOptional()
  @IsDateString()
  validTo?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class MfgAttendancePunchDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(['CHECK_IN', 'CHECK_OUT', 'VISIT', 'BREAK_START', 'BREAK_END'])
  punchType!: 'CHECK_IN' | 'CHECK_OUT' | 'VISIT' | 'BREAK_START' | 'BREAK_END';

  @IsOptional()
  @IsIn(['KIOSK', 'MOBILE', 'WEB', 'QR', 'ADMIN'])
  punchSource?: 'KIOSK' | 'MOBILE' | 'WEB' | 'QR' | 'ADMIN';

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsNumber()
  accuracyM?: number;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsString()
  deviceKey?: string;

  @IsOptional()
  @IsUUID()
  workSiteId?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsString()
  visitNote?: string;

  @IsOptional()
  @IsString()
  clientEventId?: string;

  @IsOptional()
  @IsDateString()
  punchedAt?: string;

  @IsOptional()
  @IsUUID()
  retailBranchId?: string;
}

export class MfgAttendanceHrVerifyRequestDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(['CHECK_IN', 'CHECK_OUT', 'VISIT'])
  punchType!: 'CHECK_IN' | 'CHECK_OUT' | 'VISIT';

  @IsString()
  photoUrl!: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsNumber()
  accuracyM?: number;

  @IsOptional()
  @IsUUID()
  workSiteId?: string;

  @IsOptional()
  @IsString()
  visitNote?: string;

  @IsOptional()
  @IsDateString()
  punchedAt?: string;

  @IsOptional()
  @IsUUID()
  retailBranchId?: string;
}

export class MfgHrVerifyAttendanceFlagDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  reviewNote?: string;
}

export class MfgOfflineSyncDto {
  @IsArray()
  punches!: MfgAttendancePunchDto[];
}

export class MfgBindDeviceDto {
  @IsUUID()
  employeeId!: string;

  @IsString()
  deviceKey!: string;

  @IsOptional()
  @IsString()
  platform?: string;

  @IsOptional()
  @IsString()
  label?: string;
}

export class MfgFaceEnrollDto {
  @IsString()
  photoUrl!: string;

  /** Center + liveness angles — server checks same person (~90% match). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  additionalPhotoUrls?: string[];
}

export class MfgAttendanceCorrectionDto {
  @IsUUID()
  employeeId!: string;

  @IsDateString()
  workDate!: string;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  proposedStatus?: string;

  @IsOptional()
  @IsDateString()
  proposedCheckIn?: string;

  @IsOptional()
  @IsDateString()
  proposedCheckOut?: string;
}

export class MfgReviewCorrectionDto {
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  reviewNote?: string;
}

export class MfgVoidBranchCheckoutDto {
  @IsUUID()
  employeeId!: string;

  @IsOptional()
  @IsDateString()
  workDate?: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class MfgCreateWorkSiteDto {
  @IsOptional()
  @IsUUID()
  businessPartnerId?: string;

  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsIn(['FACTORY', 'STALL', 'EVENT', 'WAREHOUSE', 'OFFICE'])
  siteType!: 'FACTORY' | 'STALL' | 'EVENT' | 'WAREHOUSE' | 'OFFICE';

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsNumber()
  geofenceRadiusM?: number;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsDateString()
  activeFrom?: string;

  @IsOptional()
  @IsDateString()
  activeTo?: string;
}

export class MfgUpdateWorkSiteDto {
  @IsOptional()
  @IsUUID()
  businessPartnerId?: string | null;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsIn(['FACTORY', 'STALL', 'EVENT', 'WAREHOUSE', 'OFFICE'])
  siteType?: 'FACTORY' | 'STALL' | 'EVENT' | 'WAREHOUSE' | 'OFFICE';

  @IsOptional()
  @IsNumber()
  latitude?: number | null;

  @IsOptional()
  @IsNumber()
  longitude?: number | null;

  @IsOptional()
  @IsNumber()
  geofenceRadiusM?: number | null;

  @IsOptional()
  @IsString()
  address?: string | null;

  @IsOptional()
  @IsDateString()
  activeFrom?: string | null;

  @IsOptional()
  @IsDateString()
  activeTo?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class MfgWorkSiteAssignDto {
  @IsUUID()
  employeeId!: string;

  @IsDateString()
  fromDate!: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class MfgRosterUpsertDto {
  @IsUUID()
  employeeId!: string;

  @IsUUID()
  shiftId!: string;

  @IsDateString()
  workDate!: string;

  @IsOptional()
  @IsUUID()
  workSiteId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateMfgBranchConfigDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  subIndustry?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lowStockThreshold?: number;

  @IsOptional()
  @IsBoolean()
  reorderAlertEnabled?: boolean;

  @IsOptional()
  @IsString()
  reorderAlertPhone?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reorderAlertHour?: number;

  @IsOptional()
  @IsBoolean()
  monthlyPlEmailEnabled?: boolean;

  @IsOptional()
  @IsString()
  monthlyPlEmailTo?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  monthlyPlEmailDay?: number;

  @IsOptional()
  @IsBoolean()
  autoDispatchReorderTransfers?: boolean;

  @IsOptional()
  @IsBoolean()
  gstFilingEmailEnabled?: boolean;

  @IsOptional()
  @IsString()
  gstFilingEmailTo?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  gstFilingEmailDay?: number;

  @IsOptional()
  @IsBoolean()
  gstFilingReminderEnabled?: boolean;

  @IsOptional()
  @IsString()
  gstFilingReminderPhone?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  gstFilingReminderDay?: number;

  @IsOptional()
  @IsBoolean()
  commissionAutoFinalizeEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  commissionAutoFinalizeDay?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyNetworkSalesBudget?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyNetworkProfitBudget?: number;

  @IsOptional()
  @IsBoolean()
  weeklyDigestEmailEnabled?: boolean;

  @IsOptional()
  @IsString()
  weeklyDigestEmailTo?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  weeklyDigestWeekday?: number;
}

export class MfgBranchBudgetRowDto {
  @IsUUID()
  branchId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlySalesBudget?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyProfitBudget?: number;
}

export class UpdateMfgBranchBudgetsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgBranchBudgetRowDto)
  budgets!: MfgBranchBudgetRowDto[];
}

export class MfgReorderTransferDraftsDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  branchIds?: string[];

  @IsOptional()
  @IsBoolean()
  autoDispatch?: boolean;
}

export class MfgPlannerTransferDraftsDto {
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  branchIds?: string[];

  @IsOptional()
  @IsBoolean()
  autoDispatch?: boolean;
}

export class EmailMfgGstFilingPackDto {
  @IsString()
  month!: string;

  @IsOptional()
  @IsString()
  toEmail?: string;
}

export class CreateMfgRetailBranchDto {
  @ValidateIf((o: CreateMfgRetailBranchDto) => !o.legalEntityId)
  @IsUUID()
  branchId?: string;

  @ValidateIf((o: CreateMfgRetailBranchDto) => !o.branchId)
  @IsUUID()
  legalEntityId?: string;

  @ValidateIf((o: CreateMfgRetailBranchDto) => !o.autoCreateWarehouse && Boolean(o.warehouseId))
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsBoolean()
  autoCreateWarehouse?: boolean;

  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  name!: string;

  @IsIn(['DIRECT', 'CHANNEL_PARTNER', 'MOVING'])
  branchType!: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsString()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  contactPerson?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  pincode?: string;

  @IsOptional()
  @IsString()
  branchLocation?: string;

  @IsOptional()
  @IsString()
  invoiceName?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  foodLicenseNo?: string;

  @IsOptional()
  @IsString()
  tradeLicenseNo?: string;

  @IsOptional()
  @IsString()
  metrologyLicenseNo?: string;

  @IsOptional()
  @IsString()
  labourLicenseNo?: string;

  @IsOptional()
  @IsString()
  invoicePrefix?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  partnerName?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  investmentAmount?: number;

  @IsOptional()
  @IsDateString()
  eventStartDate?: string;

  @IsOptional()
  @IsDateString()
  eventEndDate?: string;

  @IsOptional()
  @IsString()
  locationNote?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateMfgRetailBranchDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string | null;

  @IsOptional()
  @IsBoolean()
  autoCreateWarehouse?: boolean;

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  partnerName?: string;

  @IsOptional()
  @IsString()
  partnerPan?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionTdsPct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  investmentAmount?: number;

  @IsOptional()
  @IsString()
  agreementDocUrl?: string;

  @IsOptional()
  @IsDateString()
  eventStartDate?: string;

  @IsOptional()
  @IsDateString()
  eventEndDate?: string;

  @IsOptional()
  @IsString()
  locationNote?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AssignMfgRetailBranchStaffDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(['MANAGER', 'SALES', 'ASSISTANT'])
  staffRole!: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @IsOptional()
  @IsString()
  agreementDocUrl?: string;
}

export class MfgBranchIncentiveSplitDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  manager!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  sales!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  assistant!: number;
}

export class MfgBranchIncentiveItemRuleDto {
  @IsUUID()
  variantId!: string;

  @IsNumber()
  @Min(0)
  amountPerUnit!: number;
}

export class MfgBranchIncentiveSalesSlabDto {
  @IsNumber()
  @Min(0)
  minSales!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  percent!: number;
}

export class UpdateMfgBranchIncentiveConfigDto {
  @IsOptional()
  @IsString()
  schemeName?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salesPercent?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgBranchIncentiveSalesSlabDto)
  salesSlabs?: MfgBranchIncentiveSalesSlabDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgBranchIncentiveItemRuleDto)
  itemRules?: MfgBranchIncentiveItemRuleDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => MfgBranchIncentiveSplitDto)
  split?: MfgBranchIncentiveSplitDto;

  @IsOptional()
  @IsIn(['ALL', 'SELECTED'])
  eligibleMode?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  eligibleEmployeeIds?: string[];

  @IsOptional()
  @IsIn(['EMPLOYEE', 'ROLE_POOL', 'BRANCH_POOL'])
  damageDeductionTarget?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionPct?: number;
}

export class CalculateMfgBranchIncentiveDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  month!: string;
}

export class CreateMfgBranchStockAuditDto {
  @IsUUID()
  auditorEmployeeId!: string;

  @IsOptional()
  @IsDateString()
  auditDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class MfgBranchStockAuditLineDto {
  @IsUUID()
  id!: string;

  @IsOptional()
  @IsNumber()
  physicalQty?: number;

  @IsOptional()
  @IsIn(['SHORTAGE', 'DAMAGE', 'EXPIRY', 'OVERAGE'])
  varianceType?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitCost?: number;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsIn(['EMPLOYEE', 'ROLE_POOL', 'BRANCH_POOL'])
  deductionTarget?: string;

  @IsOptional()
  @IsUUID()
  deductionEmployeeId?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deductionAmount?: number;
}

export class UpdateMfgBranchStockAuditLinesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgBranchStockAuditLineDto)
  lines!: MfgBranchStockAuditLineDto[];
}

export class CloseMfgBranchDayDto {
  @IsOptional()
  @IsDateString()
  closeDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  createReturnTransfer?: boolean;
}

export class UpdateMfgBranchProfileDto {
  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsString()
  invoiceName?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  foodLicenseNo?: string;

  @IsOptional()
  @IsString()
  tradeLicenseNo?: string;

  @IsOptional()
  @IsString()
  metrologyLicenseNo?: string;

  @IsOptional()
  @IsString()
  labourLicenseNo?: string;

  @IsOptional()
  @IsString()
  invoicePrefix?: string;

  @IsOptional()
  @IsString()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  contactPerson?: string;

  @IsOptional()
  @IsString()
  branchLocation?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  invoiceAddress?: string;

  @IsOptional()
  @IsString()
  invoiceCity?: string;

  @IsOptional()
  @IsString()
  invoiceState?: string;

  @IsOptional()
  @IsString()
  invoicePincode?: string;

  @IsOptional()
  @IsString()
  cashLedgerName?: string;

  @IsOptional()
  @IsString()
  bankLedgerName?: string;

  @IsOptional()
  @IsIn(['CASH', 'BANK', 'UPI'])
  defaultCashAccount?: string;

  @IsOptional()
  @IsIn(['CASH', 'BANK', 'UPI'])
  defaultBankAccount?: string;

  @IsOptional()
  @IsUUID()
  defaultTreasuryBankAccountId?: string;

  @IsOptional()
  @IsBoolean()
  thermalPrintEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  attendanceGeoEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  attendanceLatitude?: number;

  @IsOptional()
  @IsNumber()
  attendanceLongitude?: number;

  @IsOptional()
  @IsNumber()
  attendanceGeofenceRadiusM?: number;

  @IsOptional()
  @IsBoolean()
  attendanceFaceRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  attendanceQuickPunch?: boolean;

  @IsOptional()
  @IsString()
  branchWorkStart?: string;

  @IsOptional()
  @IsString()
  branchWorkEnd?: string;

  @IsOptional()
  @IsNumber()
  branchHalfDayHours?: number;

  @IsOptional()
  @IsNumber()
  branchFullDayHours?: number;

  @IsOptional()
  @IsArray()
  documents?: Array<{
    label: string;
    url: string;
    kind?: 'support' | 'other' | 'license';
    uploadedAt?: string;
  }>;
}

export class MfgBranchStockRequestLineDto {
  @IsUUID()
  variantId!: string;

  @IsString()
  productName!: string;

  @IsOptional()
  @IsString()
  variantName?: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;
}

export class CreateMfgBranchStockRequestDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgBranchStockRequestLineDto)
  lines!: MfgBranchStockRequestLineDto[];

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RejectMfgBranchStockRequestDto {
  @IsString()
  reason!: string;
}

export class ApproveMfgBranchStockRequestLotDto {
  @IsUUID()
  productionBatchId!: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsOptional()
  @IsString()
  lotNo?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;
}

export class ApproveMfgBranchStockRequestLineDto {
  @IsUUID()
  variantId!: string;

  @IsNumber()
  @Min(0)
  quantity!: number;

  /** Branch transfer valuation (taxable rate per unit). Omit to use factory stock ledger cost. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  unitCost?: number;

  /** Split dispatch across factory lots (sum must match quantity when provided). */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApproveMfgBranchStockRequestLotDto)
  allocations?: ApproveMfgBranchStockRequestLotDto[];
}

export class ApproveMfgBranchStockRequestDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApproveMfgBranchStockRequestLineDto)
  lines?: ApproveMfgBranchStockRequestLineDto[];

  @IsOptional()
  @IsBoolean()
  autoDispatch?: boolean;

  @IsOptional()
  @IsUUID()
  fleetVehicleId?: string;

  @IsOptional()
  @IsString()
  vehicleNo?: string;

  @IsOptional()
  @IsString()
  transporterName?: string;

  @IsOptional()
  @IsString()
  driverName?: string;

  @IsOptional()
  @IsString()
  driverMobile?: string;
}

export class ReceiveMfgBranchStockRequestLineDto {
  @IsUUID()
  variantId!: string;

  @IsNumber()
  @Min(0)
  receivedQty!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  damageQty?: number;

  @IsOptional()
  @IsString()
  damageNote?: string;
}

export class ReceiveMfgBranchStockRequestDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReceiveMfgBranchStockRequestLineDto)
  lines!: ReceiveMfgBranchStockRequestLineDto[];

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ApproveMfgStockDamageSettlementDto {
  @IsIn(['WAIVE', 'CHARGE_BRANCH', 'CHARGE_EMPLOYEE'])
  action!: 'WAIVE' | 'CHARGE_BRANCH' | 'CHARGE_EMPLOYEE';

  @IsOptional()
  @IsNumber()
  @Min(0)
  chargeAmount?: number;

  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RejectMfgBranchStaffDto {
  @IsString()
  reason!: string;
}

export class OpenRetailBranchCounterDto {
  @IsNumber()
  @Min(0)
  openingCash!: number;

  @IsOptional()
  @IsDateString()
  businessDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CloseRetailBranchCounterDto {
  @IsNumber()
  @Min(0)
  actualCash!: number;

  @IsOptional()
  @IsDateString()
  businessDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  /** Active branch manager employee id — required when outlet has multiple managers. */
  @IsOptional()
  @IsUUID()
  handoverManagerEmployeeId?: string;
}

export class ApproveRetailBranchCounterSettlementDto {
  @IsBoolean()
  approved!: boolean;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CreateRetailSaleReturnLineDto {
  @IsUUID()
  supplyBillLineId!: string;

  @IsNumber()
  @Min(0.0001)
  quantityReturned!: number;
}

export class CreateRetailSaleReturnDto {
  @IsIn(['RETURN', 'EXCHANGE'])
  returnType!: 'RETURN' | 'EXCHANGE';

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  /** Requested refund tender — accounts approves with this mode (cash adjusts drawer). */
  @IsOptional()
  @IsIn(['CASH', 'UPI', 'BANK'])
  requestedRefundMode?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateRetailSaleReturnLineDto)
  lines!: CreateRetailSaleReturnLineDto[];
}

export class ApproveRetailSaleRefundDto {
  @IsIn(['CASH', 'UPI', 'BANK'])
  refundMode!: string;

  @IsOptional()
  @IsString()
  refundRef?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RejectRetailSaleReturnDto {
  @IsString()
  @MinLength(3)
  rejectionReason!: string;
}

export class CreateMfgEmployeeBranchMovementDto {
  @IsIn(['TRANSFER', 'DEPUTATION'])
  movementType!: 'TRANSFER' | 'DEPUTATION';

  @IsUUID()
  employeeId!: string;

  @IsOptional()
  @IsUUID()
  fromRetailBranchId?: string;

  @IsUUID()
  toRetailBranchId!: string;

  @IsIn(['MANAGER', 'SALES', 'ASSISTANT'])
  staffRole!: string;

  @IsOptional()
  @IsUUID()
  toLegalEntityId?: string;

  @IsString()
  startDate!: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RejectMfgEmployeeBranchMovementDto {
  @IsString()
  @MinLength(3)
  reason!: string;
}

export class LegacyCashLedgerSyncDto {
  @IsOptional()
  @IsUUID()
  retailBranchId?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @IsBoolean()
  confirm?: boolean;
}

export class FgUnitLabelBodyDto {
  @IsString()
  @MaxLength(120)
  productName!: string;

  @IsString()
  @MaxLength(50)
  batchNo!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  mrp?: number;

  @IsOptional()
  @IsString()
  mfgDate?: string;

  @IsOptional()
  @IsString()
  expiryDate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  copies?: number;
}

export class FgUnitLabelThermalPrintDto extends FgUnitLabelBodyDto {
  @IsString()
  @MaxLength(200)
  printerUrl!: string;
}

/** HR letter studio — draft overrides (merged on load; locked after issue). */
export class PatchMfgEmployeeLetterDto {
  @Allow()
  overrides?: Record<string, unknown>;
}

export { ManufactureWorkOrderStatus, ManufactureProductKind };
