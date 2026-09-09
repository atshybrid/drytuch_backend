import { IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { BusinessType, CustomerStatus, ManufactureProductKind, ManufactureQcDecision, ManufactureSourceType, ManufactureWasteType, ManufactureWorkOrderStatus, RegistrationType } from '@prisma/client';

export class ManufacturingLoginDto {
  @IsString()
  mobile!: string;

  @IsString()
  mpin!: string;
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

  /** Finished-good bundle: multiple size variations + case packs */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateProductVariantBundleDto)
  variants?: CreateProductVariantBundleDto[];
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
  @IsIn(['KG', 'GM', 'PCS'])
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
  @IsIn(['KG', 'GM', 'PCS'])
  primaryUom?: string;

  @IsOptional()
  @IsString()
  caseLabelPrefix?: string;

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
  logoUrl?: string;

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
  invoiceNo?: string;

  @IsDateString()
  invoiceDate!: string;

  @IsUUID()
  warehouseId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gstPercent?: number;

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
}

export class CreateMfgSupplyBillDto {
  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsIn(['RETAIL', 'WHOLESALE', 'B2B', 'B2C'])
  saleChannel?: string;

  @IsIn(['CASH', 'CREDIT', 'UPI', 'BANK'])
  paymentMode!: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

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

  /** EXCLUSIVE = rate is before GST; INCLUSIVE = rate includes GST */
  @IsOptional()
  @IsIn(['INCLUSIVE', 'EXCLUSIVE'])
  gstTreatment?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MfgSupplyBillLineDto)
  lines!: MfgSupplyBillLineDto[];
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
  designation?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  roleCode?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyWage?: number;

  @IsOptional()
  @IsDateString()
  joinedAt?: string;
}

export class CreateMfgExpenseDto {
  @IsIn(['POWER', 'WAGES', 'RENT', 'TRANSPORT', 'RAW_MATERIAL', 'MAINTENANCE', 'PACKAGING', 'OTHER'])
  category!: string;

  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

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
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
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
  isDefault?: boolean;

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

export { ManufactureWorkOrderStatus, ManufactureProductKind };
