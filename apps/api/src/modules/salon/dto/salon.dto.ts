import {
  IsString,
  IsOptional,
  IsBoolean,
  IsUUID,
  IsNumber,
  IsInt,
  IsArray,
  IsEnum,
  IsDateString,
  IsEmail,
  Min,
  MinLength,
  ValidateNested,
  Matches,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export class UpdateSalonSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  salonName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  coverUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  bookingEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  taxInclusive?: boolean;

  @ApiPropertyOptional({ example: '10:00' })
  @IsOptional()
  @IsString()
  openTime?: string;

  @ApiPropertyOptional({ example: '20:00' })
  @IsOptional()
  @IsString()
  closeTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(15)
  slotMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  advanceDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsappNumber?: string;

  @ApiPropertyOptional({ description: 'Enable WhatsApp Cloud API for invoice delivery' })
  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;

  @ApiPropertyOptional({ example: 'META_CLOUD' })
  @IsOptional()
  @IsString()
  whatsappProvider?: string;

  @ApiPropertyOptional({ description: 'Meta WhatsApp Phone Number ID' })
  @IsOptional()
  @IsString()
  whatsappPhoneNumberId?: string;

  @ApiPropertyOptional({ description: 'Meta WhatsApp Business Account ID' })
  @IsOptional()
  @IsString()
  whatsappBusinessAccountId?: string;

  @ApiPropertyOptional({ description: 'Permanent access token from Meta developer console' })
  @IsOptional()
  @IsString()
  whatsappAccessToken?: string;

  @ApiPropertyOptional({ example: 'v21.0' })
  @IsOptional()
  @IsString()
  whatsappApiVersion?: string;

  @ApiPropertyOptional({
    description:
      'Invoice message template. Placeholders: {{clientName}}, {{salonName}}, {{invoiceNo}}, {{date}}, {{total}}, {{cgst}}, {{sgst}}, {{lines}}, {{paymentMethod}}',
  })
  @IsOptional()
  @IsString()
  whatsappInvoiceTemplate?: string;

  @ApiPropertyOptional({ enum: ['THERMAL', 'A4', 'A5'] })
  @IsOptional()
  @IsEnum(['THERMAL', 'A4', 'A5'] as const)
  defaultBillFormat?: 'THERMAL' | 'A4' | 'A5';

  @ApiPropertyOptional({ description: 'Auto-open print dialog after billing' })
  @IsOptional()
  @IsBoolean()
  autoPrintAfterBill?: boolean;

  @ApiPropertyOptional({ description: 'Auto-send WhatsApp after billing' })
  @IsOptional()
  @IsBoolean()
  autoWhatsAppAfterBill?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customDomain?: string;
}

export class SalonCategoryDto {
  @ApiProperty({ example: 'Hair' })
  @IsString()
  name!: string;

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
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSalonCategoryDto extends PartialType(SalonCategoryDto) {}

export class SalonServiceDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    description: 'What is included — e.g. head massage, shampoo (one item per line in UI)',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  inclusions?: string[];

  @ApiProperty({ example: 45 })
  @IsInt()
  @Min(5)
  durationMins!: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  bufferMins?: number;

  @ApiProperty({ example: 799 })
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiProperty()
  @IsUUID()
  gstRateId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sacId?: string;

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

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}

export class UpdateSalonServiceDto extends PartialType(SalonServiceDto) {}

export enum SalonStaffRoleDto {
  STYLIST = 'STYLIST',
  THERAPIST = 'THERAPIST',
  NAIL_TECH = 'NAIL_TECH',
  RECEPTION = 'RECEPTION',
  MANAGER = 'MANAGER',
}

export class SalonStaffDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[6-9]\d{9}$/)
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ enum: SalonStaffRoleDto })
  @IsOptional()
  @IsEnum(SalonStaffRoleDto)
  role?: SalonStaffRoleDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  specialties?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  commissionPct?: number;

  @ApiPropertyOptional({ description: 'Monthly base salary reference' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseSalary?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  serviceIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSalonStaffDto extends PartialType(SalonStaffDto) {}

export class SalonClientDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty({ example: '9876543210' })
  @Matches(/^[6-9]\d{9}$/)
  mobile!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dob?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  allergies?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateSalonClientDto extends PartialType(SalonClientDto) {}

export class SalonPackageItemDto {
  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiProperty({ example: 4 })
  @IsInt()
  @Min(1)
  qty!: number;
}

export class SalonPackageDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiPropertyOptional({ example: 90 })
  @IsOptional()
  @IsInt()
  @Min(1)
  validityDays?: number;

  @ApiProperty({ type: [SalonPackageItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SalonPackageItemDto)
  items!: SalonPackageItemDto[];

  @ApiProperty()
  @IsUUID()
  gstRateId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sacId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSalonPackageDto extends PartialType(SalonPackageDto) {}

export class SalonMembershipDto {
  @ApiProperty()
  @IsUUID()
  clientId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  packageId?: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  balanceSessions?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  prepaidBalance?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class SalonAppointmentDto {
  @ApiProperty()
  @IsUUID()
  clientId!: string;

  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  staffId?: string;

  @ApiProperty({ example: '2026-07-21T11:00:00.000Z' })
  @IsDateString()
  startAt!: string;

  @ApiPropertyOptional({ enum: ['WALK_IN', 'ONLINE', 'PHONE', 'APP'] })
  @IsOptional()
  @IsEnum(['WALK_IN', 'ONLINE', 'PHONE', 'APP'] as const)
  source?: 'WALK_IN' | 'ONLINE' | 'PHONE' | 'APP';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateSalonAppointmentStatusDto {
  @ApiProperty({
    enum: [
      'BOOKED',
      'CONFIRMED',
      'CHECKED_IN',
      'IN_PROGRESS',
      'COMPLETED',
      'CANCELLED',
      'NO_SHOW',
    ],
  })
  @IsEnum([
    'BOOKED',
    'CONFIRMED',
    'CHECKED_IN',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'NO_SHOW',
  ] as const)
  status!:
    | 'BOOKED'
    | 'CONFIRMED'
    | 'CHECKED_IN'
    | 'IN_PROGRESS'
    | 'COMPLETED'
    | 'CANCELLED'
    | 'NO_SHOW';
}

export class SalonInvoiceLineDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  staffId?: string;

  @ApiProperty()
  @IsString()
  description!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sacCode?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @ApiProperty({ example: 18 })
  @IsNumber()
  @Min(0)
  gstPercent!: number;
}

export class CreateSalonInvoiceDto {
  @ApiProperty()
  @IsUUID()
  clientId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  appointmentId?: string;

  @ApiProperty({ type: [SalonInvoiceLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SalonInvoiceLineDto)
  lines!: SalonInvoiceLineDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional({ enum: ['CASH', 'UPI', 'CARD', 'MEMBERSHIP', 'MIXED'] })
  @IsOptional()
  @IsEnum(['CASH', 'UPI', 'CARD', 'MEMBERSHIP', 'MIXED'] as const)
  paymentMethod?: 'CASH' | 'UPI' | 'CARD' | 'MEMBERSHIP' | 'MIXED';

  @ApiPropertyOptional({ description: 'Mark as paid immediately' })
  @IsOptional()
  @IsBoolean()
  markPaid?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  placeOfSupply?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    description: 'If true, split GST as IGST; else CGST+SGST',
  })
  @IsOptional()
  @IsBoolean()
  interState?: boolean;

  @ApiPropertyOptional({ description: 'Link to active spa visit / room session' })
  @IsOptional()
  @IsUUID()
  visitId?: string;

  @ApiPropertyOptional({ description: 'Redeem prepaid membership wallet' })
  @IsOptional()
  @IsUUID()
  membershipId?: string;

  @ApiPropertyOptional({ description: 'Promo code (flat or % off subtotal)' })
  @IsOptional()
  @IsString()
  couponCode?: string;

  @ApiPropertyOptional({ description: 'Gratuity / tip (added to bill total)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  tipAmount?: number;

  @ApiPropertyOptional({
    description: 'Split tip among therapists [{ staffId, amount }]',
    type: 'array',
  })
  @IsOptional()
  @IsArray()
  staffTips?: Array<{ staffId: string; amount: number }>;
}

export class SellSalonPackageDto {
  @ApiProperty()
  @IsUUID()
  clientId!: string;

  @ApiProperty()
  @IsUUID()
  packageId!: string;

  @ApiPropertyOptional({ enum: ['CASH', 'UPI', 'CARD', 'MIXED'] })
  @IsOptional()
  @IsEnum(['CASH', 'UPI', 'CARD', 'MIXED'] as const)
  paymentMethod?: 'CASH' | 'UPI' | 'CARD' | 'MIXED';
}

export class SellSalonPackageBodyDto {
  @ApiProperty()
  @IsUUID()
  clientId!: string;

  @ApiPropertyOptional({ enum: ['CASH', 'UPI', 'CARD', 'MIXED'] })
  @IsOptional()
  @IsEnum(['CASH', 'UPI', 'CARD', 'MIXED'] as const)
  paymentMethod?: 'CASH' | 'UPI' | 'CARD' | 'MIXED';
}

export class SalonRoomDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsString()
  code!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class UpdateSalonRoomDto extends PartialType(SalonRoomDto) {
  @ApiPropertyOptional({ enum: ['AVAILABLE', 'OCCUPIED', 'CLEANING'] })
  @IsOptional()
  @IsEnum(['AVAILABLE', 'OCCUPIED', 'CLEANING'] as const)
  status?: 'AVAILABLE' | 'OCCUPIED' | 'CLEANING';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class StartSalonVisitDto {
  @ApiProperty()
  @IsUUID()
  clientId!: string;

  @ApiProperty()
  @IsUUID()
  roomId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AddSalonVisitServiceDto {
  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  staffId?: string;
}

export class BulkAddSalonVisitServicesDto {
  @ApiProperty({ type: [AddSalonVisitServiceDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AddSalonVisitServiceDto)
  services!: AddSalonVisitServiceDto[];
}

export class SalonCouponDto {
  @ApiProperty()
  @IsString()
  code!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty({ enum: ['FLAT', 'PERCENT'] })
  @IsEnum(['FLAT', 'PERCENT'] as const)
  type!: 'FLAT' | 'PERCENT';

  @ApiProperty()
  @IsNumber()
  @Min(0)
  value!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  minBill?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxDiscount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  validTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  usageLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSalonCouponDto extends PartialType(SalonCouponDto) {}

export class ValidateSalonCouponDto {
  @ApiProperty()
  @IsString()
  code!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  subtotal!: number;
}

export class SalonPayrollPeriodDto {
  @ApiProperty({ example: '2026-07-01' })
  @IsDateString()
  from!: string;

  @ApiProperty({ example: '2026-07-31' })
  @IsDateString()
  to!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class SalonAttendanceDto {
  @ApiProperty()
  @IsUUID()
  staffId!: string;

  @ApiProperty({ example: '2026-07-20' })
  @IsDateString()
  date!: string;

  @ApiProperty({ enum: ['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE'] })
  @IsEnum(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE'] as const)
  status!: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class SalonGstReportQueryDto {
  @ApiPropertyOptional({ example: '2026-07-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-07-31' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class SendSalonInvoiceWhatsAppDto {
  @ApiPropertyOptional({
    description: 'Override client mobile (10-digit). Defaults to invoice client.',
  })
  @IsOptional()
  @Matches(/^[6-9]\d{9}$/)
  mobile?: string;
}

export class PublicBookDto {
  @ApiProperty()
  @IsString()
  clientName!: string;

  @ApiProperty()
  @Matches(/^[6-9]\d{9}$/)
  clientMobile!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clientEmail?: string;

  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  staffId?: string;

  @ApiProperty()
  @IsDateString()
  startAt!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class SalonLoginDto {
  @ApiProperty({ example: '9000012345' })
  @Matches(/^[6-9]\d{9}$/)
  mobile!: string;

  @ApiProperty({ example: '1234' })
  @Matches(/^\d{4,6}$/, { message: 'MPIN must be 4 to 6 digits' })
  mpin!: string;
}

export class InviteSalonAccountantDto {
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

  @ApiPropertyOptional({ example: 'Sharma' })
  @IsOptional()
  @IsString()
  lastName?: string;
}
