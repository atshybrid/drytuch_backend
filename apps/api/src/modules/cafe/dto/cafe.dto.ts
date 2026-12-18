import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CafeBillingMode,
  CafeDeliveryStatus,
  CafeOrderType,
  CafePassPlanType,
  CafePassRuleMode,
  CafePaymentMethod,
  CafePrintStyle,
  CafeOrderWorkflow,
  CafeStockMovementType,
  CafeWageType,
} from '@prisma/client';
import { IsEmail, Matches, MinLength } from 'class-validator';

export class CafeLoginDto {
  @ApiProperty({ example: '9100100007' })
  @Matches(/^[6-9]\d{9}$/, { message: 'Mobile must be a valid 10-digit Indian number' })
  mobile!: string;

  @ApiProperty({ example: '1357' })
  @Matches(/^\d{4,6}$/, { message: 'MPIN must be 4 to 6 digits' })
  mpin!: string;
}

export class CafeMenuCategoryDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mealSlot?: string;
}

export class UpdateCafeMenuCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mealSlot?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class CafeMenuItemDto {
  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isVeg?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kotStation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  passEligible?: boolean;

  @ApiPropertyOptional({ description: 'Group for pass pick-one rules (e.g. breakfast-plate)' })
  @IsOptional()
  @IsString()
  passGroup?: string;

  @ApiPropertyOptional({ enum: ['MINI', 'FULL'] })
  @IsOptional()
  @IsString()
  mealSize?: string;

  @ApiPropertyOptional({ description: 'Auto-generate food photo via Gemini (needs GEMINI_API_KEY)' })
  @IsOptional()
  @IsBoolean()
  autoGenerateImage?: boolean;
}

export class UpdateCafeMenuItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isVeg?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kotStation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  passEligible?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  passGroup?: string;

  @ApiPropertyOptional({ enum: ['MINI', 'FULL'] })
  @IsOptional()
  @IsString()
  mealSize?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Manual image URL or from upload endpoint' })
  @IsOptional()
  @IsString()
  imageUrl?: string;
}

export class CafeMenuItemAvailabilityDto {
  @ApiProperty({ description: 'true = available to sell, false = sold out' })
  @IsBoolean()
  available!: boolean;
}

export class CafeOrderLineDto {
  @ApiProperty()
  @IsUUID()
  menuItemId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateCafeOrderDto {
  @ApiProperty({ enum: CafeOrderType })
  @IsEnum(CafeOrderType)
  orderType!: CafeOrderType;

  @ApiProperty({ type: [CafeOrderLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CafeOrderLineDto)
  lines!: CafeOrderLineDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tableId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  passId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  passOtp?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  deliveryLocationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class SettleCafeOrderDto {
  @ApiProperty({ enum: CafePaymentMethod })
  @IsEnum(CafePaymentMethod)
  method!: CafePaymentMethod;

  @ApiPropertyOptional({
    description: 'Client idempotency key — retries return the same bill without double payment',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  settleCommandId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;
}

export class CafeTableDto {
  @ApiProperty()
  @IsString()
  tableNo!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  seats?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  zone?: string;
}

export class CafeCustomerDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsString()
  mobile!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  companyName?: string;
}

export class UpdateCafeSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cafeName?: string;

  @ApiPropertyOptional({ description: 'Public desk host e.g. cafe.amoghnya.in or own domain' })
  @IsOptional()
  @IsString()
  customDomain?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  useTables?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoKotOnOrder?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoPrintKot?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoBillOnSettle?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoPrintBill?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoCutBill?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kotPrinterUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billPrinterUrl?: string;

  @ApiPropertyOptional({ enum: CafeBillingMode })
  @IsOptional()
  @IsEnum(CafeBillingMode)
  billingMode?: CafeBillingMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  passOtpRequired?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  deliveryEnabled?: boolean;

  @ApiPropertyOptional({ enum: CafePrintStyle })
  @IsOptional()
  @IsEnum(CafePrintStyle)
  printStyle?: CafePrintStyle;

  @ApiPropertyOptional({
    enum: CafeOrderWorkflow,
    description:
      'STANDARD = bill → kitchen phases → serve. SIMPLE = place order → KOT print → mark ready → complete.',
  })
  @IsOptional()
  @IsEnum(CafeOrderWorkflow)
  orderWorkflow?: CafeOrderWorkflow;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional({ description: 'FSSAI / food licence number' })
  @IsOptional()
  @IsString()
  fssaiNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional({ description: 'Company / cafe logo URL (or use POST /cafe/settings/logo)' })
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional({ enum: ['CAFE', 'HOTEL', 'TIFFIN_CENTER'] })
  @IsOptional()
  @IsString()
  venueType?: 'CAFE' | 'HOTEL' | 'TIFFIN_CENTER';

  @ApiPropertyOptional({ enum: ['SMALL', 'MEDIUM', 'LARGE'] })
  @IsOptional()
  @IsString()
  venueScale?: 'SMALL' | 'MEDIUM' | 'LARGE';

  @ApiPropertyOptional({
    description: 'When true with venueType/venueScale, applies recommended feature toggles',
  })
  @IsOptional()
  @IsBoolean()
  applyVenueProfile?: boolean;
}

export class CafePassEntitlementDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  key?: string;

  @ApiProperty()
  @IsString()
  label!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mealSlot?: string;

  @ApiPropertyOptional({ enum: ['MINI', 'FULL'] })
  @IsOptional()
  @IsString()
  mealSize?: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  qtyPerDay!: number;

  @ApiProperty({ enum: ['ONE_FROM_GROUP', 'ANY_IN_SLOT', 'SPECIFIC_ITEMS'] })
  @IsString()
  pickMode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  passGroup?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  itemIds?: string[];
}

export class CreateCafePassPlanDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty({ enum: CafePassPlanType })
  @IsEnum(CafePassPlanType)
  planType!: CafePassPlanType;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  priceMonthly!: number;

  @ApiPropertyOptional({ enum: CafePassRuleMode })
  @IsOptional()
  @IsEnum(CafePassRuleMode)
  ruleMode?: CafePassRuleMode;

  @ApiPropertyOptional({ description: 'Legacy — meal slots' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categories?: string[];

  @ApiPropertyOptional({ type: [CafePassEntitlementDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CafePassEntitlementDto)
  entitlements?: CafePassEntitlementDto[];
}

export class AssignCafePassDto {
  @ApiProperty()
  @IsUUID()
  planId!: string;

  @ApiProperty()
  @IsString()
  customerName!: string;

  @ApiProperty()
  @IsString()
  mobile!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiProperty()
  @IsString()
  validFrom!: string;

  @ApiProperty()
  @IsString()
  validTo!: string;
}

export class UpdateCafePassDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  validFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  validTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CafeDeliveryLocationDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  building?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  floor?: string;
}

export class UpdateCafeDeliveryStatusDto {
  @ApiProperty({ enum: CafeDeliveryStatus })
  @IsEnum(CafeDeliveryStatus)
  status!: CafeDeliveryStatus;
}

export class CafeRawMaterialDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty({ example: 'kg' })
  @IsString()
  unit!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  reorderLevel?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  openingStock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CafeStockMovementDto {
  @ApiProperty()
  @IsUUID()
  materialId!: string;

  @ApiProperty({ enum: CafeStockMovementType })
  @IsEnum(CafeStockMovementType)
  movementType!: CafeStockMovementType;

  @ApiProperty()
  @IsNumber()
  @Min(0.001)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  unitCost?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  movementDate?: string;
}

export class CafeStaffDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiPropertyOptional({ example: 'CASHIER' })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({ enum: CafeWageType })
  @IsOptional()
  @IsEnum(CafeWageType)
  wageType?: CafeWageType;

  @ApiPropertyOptional({ description: 'Monthly salary (when wageType=MONTHLY)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseSalary?: number;

  @ApiPropertyOptional({ description: 'Per-day wage (when wageType=DAILY)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyWage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CafePayrollPeriodDto {
  @ApiProperty()
  @IsString()
  from!: string;

  @ApiProperty()
  @IsString()
  to!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CafeStaffAttendanceDto {
  @ApiProperty()
  @IsUUID()
  staffId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  checkIn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  checkOut?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class InviteCafeStaffDto {
  @ApiProperty({ example: 'counter@office.in' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '9100100008' })
  @Matches(/^[6-9]\d{9}$/)
  mobile!: string;

  @ApiProperty({ example: 'Ravi' })
  @IsString()
  firstName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiProperty({ example: '1357' })
  @Matches(/^\d{4,6}$/)
  mpin!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @ApiProperty({
    enum: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER', 'CAFE_KITCHEN', 'ACCOUNTANT'],
  })
  @IsString()
  roleCode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  linkStaffRecord?: boolean;
}

export class UpdateCafeTeamUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[6-9]\d{9}$/)
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4,6}$/)
  mpin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @ApiPropertyOptional({
    enum: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER', 'CAFE_KITCHEN', 'ACCOUNTANT'],
  })
  @IsOptional()
  @IsString()
  roleCode?: string;
}

export class InviteCafeAccountantDto {
  @ApiProperty({ example: 'ca@firm.in' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '9876543210' })
  @Matches(/^[6-9]\d{9}$/)
  mobile!: string;

  @ApiProperty({ example: 'CaSecure@123' })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ example: '1947' })
  @Matches(/^\d{4,6}$/)
  mpin!: string;

  @ApiProperty({ example: 'Ravi' })
  @IsString()
  firstName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;
}

export class CafeTvSlideDto {
  @ApiProperty()
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
