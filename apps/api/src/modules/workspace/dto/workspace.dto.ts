import {
  IsString,
  IsOptional,
  IsBoolean,
  IsUUID,
  IsNumber,
  IsInt,
  IsEnum,
  IsArray,
  IsObject,
  Min,
  Matches,
  IsEmail,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  WorkspaceMaintenanceMode,
  WorkspacePowerBillingMode,
  WorkspaceRentBillingMode,
  WorkspaceUnitStatus,
  WorkspaceUnitType,
  WorkspaceFurnishing,
  WorkspaceLesseeType,
  WorkspaceLeaseDocType,
  WorkspacePaymentMethod,
  WorkspaceGstTreatment,
  WorkspaceBuildingOwnership,
  WorkspaceExpenseCategory,
} from '@prisma/client';

export class UpdateWorkspaceSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  propertyName?: string;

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

  @ApiPropertyOptional({
    description: 'Legal entity name on tax invoices (primary GSTIN)',
  })
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional({ description: 'Primary GST entity — signature image URL' })
  @IsOptional()
  @IsString()
  invoiceSignatureUrl?: string;

  @ApiPropertyOptional({ description: 'Primary GST entity — stamp image URL' })
  @IsOptional()
  @IsString()
  invoiceStampUrl?: string;

  @ApiPropertyOptional({ description: 'Name printed above authorised signatory' })
  @IsOptional()
  @IsString()
  authorizedSignatoryName?: string;

  @ApiPropertyOptional({
    description: 'State-wise GST — [{ state, legalName, gstin }]',
    type: 'array',
  })
  @IsOptional()
  @IsArray()
  gstRegistrations?: Array<{
    id?: string;
    state: string;
    gstin: string;
    legalName?: string;
    invoicePrefix?: string;
    bankName?: string;
    bankAccountNo?: string;
    bankIfsc?: string;
    bankBranch?: string;
    upiId?: string;
    signatureUrl?: string;
    stampUrl?: string;
    authorizedSignatoryName?: string;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  faviconUrl?: string;

  @ApiPropertyOptional({ type: [String], description: 'Public listing / hero gallery URLs' })
  @IsOptional()
  galleryImages?: string[];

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
  @IsString()
  invoicePrefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  invoiceDueDay?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsappNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsappPhoneNumberId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsappBusinessAccountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsappAccessToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsappApiVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  defaultBillFormat?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankAccountNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankIfsc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankBranch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  upiId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  invoiceFooterNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  invoiceTermsNote?: string;

  @ApiPropertyOptional({ example: 18, description: 'Default GST % for rent & CAM' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  defaultGstPercent?: number;

  @ApiPropertyOptional({ example: 18, description: 'Rent GST % — blank uses default' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  rentGstPercent?: number | null;

  @ApiPropertyOptional({ example: 18, description: 'CAM GST % — blank uses default' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maintenanceGstPercent?: number | null;

  @ApiPropertyOptional({ example: 0, description: 'Electricity GST % — usually 0' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  powerGstPercent?: number;

  @ApiPropertyOptional({ description: 'Meta Pixel ID for vacant unit ads' })
  @IsOptional()
  @IsString()
  metaPixelId?: string;

  @ApiPropertyOptional({ description: 'Google Ads conversion ID (AW-…)' })
  @IsOptional()
  @IsString()
  googleAdsId?: string;

  @ApiPropertyOptional({ description: 'Enable Meta/Google catalog feeds for vacant units' })
  @IsOptional()
  @IsBoolean()
  vacantAdsEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Lease agreement HTML template with {{variables}}' })
  @IsOptional()
  @IsString()
  leaseTemplateHtml?: string | null;

  @ApiPropertyOptional({ description: 'Enable invoice & reminder emails via SMTP' })
  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @ApiPropertyOptional({ example: 'smtpout.secureserver.net' })
  @IsOptional()
  @IsString()
  smtpHost?: string;

  @ApiPropertyOptional({ example: 465 })
  @IsOptional()
  @IsInt()
  @Min(1)
  smtpPort?: number;

  @ApiPropertyOptional({ description: 'true = SSL 465, false = STARTTLS 587' })
  @IsOptional()
  @IsBoolean()
  smtpSecure?: boolean;

  @ApiPropertyOptional({ example: 'billing@daxinspace.com' })
  @IsOptional()
  @IsString()
  smtpUser?: string;

  @ApiPropertyOptional({ description: 'GoDaddy mailbox password — only sent when changing' })
  @IsOptional()
  @IsString()
  smtpPassword?: string;

  @ApiPropertyOptional({ example: 'DaxinSpace Billing' })
  @IsOptional()
  @IsString()
  smtpFromName?: string;

  @ApiPropertyOptional({
    description: 'resend = HTTPS API (works on DigitalOcean). smtp = GoDaddy direct.',
    enum: ['resend', 'smtp'],
  })
  @IsOptional()
  @IsString()
  emailProvider?: string;

  @ApiPropertyOptional({ description: 'Resend.com API key — overrides server RESEND_API_KEY' })
  @IsOptional()
  @IsString()
  resendApiKey?: string;
}

export class WorkspaceBuildingDto {
  @ApiProperty()
  @IsString()
  name!: string;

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

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  floors?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ enum: WorkspaceBuildingOwnership, default: 'OWNED' })
  @IsOptional()
  @IsEnum(WorkspaceBuildingOwnership)
  ownershipType?: WorkspaceBuildingOwnership;

  @ApiPropertyOptional({ description: 'Landlord name when building is leased' })
  @IsOptional()
  @IsString()
  landlordName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  landlordGstin?: string;

  @ApiPropertyOptional({ description: 'Monthly rent payable to landlord (base)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  landlordMonthlyRent?: number;

  @ApiPropertyOptional({ default: 18 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  landlordGstPercent?: number;

  @ApiPropertyOptional({
    description: 'Landlord bills with GST — operator can claim ITC. If false, landlord pays GST.',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  landlordIssuesGstInvoice?: boolean;
}

export class UpdateWorkspaceBuildingDto extends PartialType(WorkspaceBuildingDto) {}

export class WorkspaceUnitDto {
  @ApiProperty()
  @IsUUID()
  buildingId!: string;

  @ApiProperty({ example: '101' })
  @IsString()
  unitNo!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  floor?: number;

  @ApiPropertyOptional({ enum: WorkspaceUnitType, default: 'CABIN' })
  @IsOptional()
  @IsEnum(WorkspaceUnitType)
  unitType?: WorkspaceUnitType;

  @ApiProperty({ example: 120 })
  @IsNumber()
  @Min(0)
  areaSft!: number;

  @ApiPropertyOptional({ enum: WorkspaceUnitStatus, default: 'VACANT' })
  @IsOptional()
  @IsEnum(WorkspaceUnitStatus)
  status?: WorkspaceUnitStatus;

  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  rentPerSft?: number;

  @ApiPropertyOptional({ enum: WorkspaceRentBillingMode, default: 'PER_SFT' })
  @IsOptional()
  @IsEnum(WorkspaceRentBillingMode)
  rentBillingMode?: WorkspaceRentBillingMode;

  @ApiPropertyOptional({ example: 25000, description: 'Monthly flat rent when rentBillingMode=MONTHLY_FLAT' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  rentMonthlyLumpsum?: number;

  @ApiPropertyOptional({ example: 18, description: 'Override GST % for this unit (all line types)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gstPercentOverride?: number | null;

  @ApiPropertyOptional({ description: 'Billing GSTIN for this unit (overrides state-wise lookup)' })
  @IsOptional()
  @IsString()
  billingGstin?: string | null;

  @ApiPropertyOptional({ enum: WorkspaceMaintenanceMode, default: 'PER_SFT' })
  @IsOptional()
  @IsEnum(WorkspaceMaintenanceMode)
  maintenanceMode?: WorkspaceMaintenanceMode;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maintenancePerSft?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maintenanceLumpsum?: number;

  @ApiPropertyOptional({ enum: WorkspacePowerBillingMode, default: 'PER_UNIT' })
  @IsOptional()
  @IsEnum(WorkspacePowerBillingMode)
  powerBillingMode?: WorkspacePowerBillingMode;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  powerUnitRate?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  powerMonthlyFlat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  meterNo?: string;

  @ApiPropertyOptional({ description: 'Current period opening meter reading (kWh)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  meterOpeningReading?: number | null;

  @ApiPropertyOptional({ description: 'Last billed closing reading — becomes next opening' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  meterLastClosingReading?: number | null;

  @ApiPropertyOptional({ enum: WorkspaceGstTreatment, default: 'EXCLUSIVE' })
  @IsOptional()
  @IsEnum(WorkspaceGstTreatment)
  rentGstTreatment?: WorkspaceGstTreatment;

  @ApiPropertyOptional({ enum: WorkspaceGstTreatment, default: 'EXCLUSIVE' })
  @IsOptional()
  @IsEnum(WorkspaceGstTreatment)
  maintenanceGstTreatment?: WorkspaceGstTreatment;

  @ApiPropertyOptional({ enum: WorkspaceFurnishing, default: 'UNFURNISHED' })
  @IsOptional()
  @IsEnum(WorkspaceFurnishing)
  furnishing?: WorkspaceFurnishing;

  @ApiPropertyOptional({ description: 'Seating capacity when furnished / semi-furnished' })
  @IsOptional()
  @IsInt()
  @Min(0)
  seatCount?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    description: 'Amenities & inclusions — parking, WiFi, meeting room hours, etc.',
    example: {
      car_parking: { enabled: true, quantity: 2, location: 'Basement B1' },
      bike_parking: { enabled: true, quantity: 4, location: 'Ground floor' },
      wifi: { enabled: true, notes: '1 Gbps dedicated' },
    },
  })
  @IsOptional()
  @IsObject()
  amenities?: Record<string, unknown>;

  @ApiPropertyOptional({ type: [String], description: 'Unit photo URLs (/uploads/...)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class UpdateWorkspaceUnitDto extends PartialType(WorkspaceUnitDto) {}

export class WorkspaceLoginDto {
  @ApiProperty({ example: '9876500006' })
  @IsString()
  @Matches(/^[6-9][0-9]{9}$/)
  mobile!: string;

  @ApiProperty({ example: '1947' })
  @Matches(/^\d{4,6}$/, { message: 'MPIN must be 4 to 6 digits' })
  mpin!: string;
}

export class CreateWorkspaceLesseeDto {
  @ApiProperty({ enum: WorkspaceLesseeType, default: 'B2B' })
  @IsEnum(WorkspaceLesseeType)
  lesseeType!: WorkspaceLesseeType;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiProperty()
  @IsString()
  @Matches(/^[6-9][0-9]{9}$/)
  mobile!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billingAddress?: string;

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
  notes?: string;
}

export class UpdateWorkspaceLesseeDto extends PartialType(CreateWorkspaceLesseeDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class DraftWorkspaceLeaseDto {
  @ApiProperty()
  @IsUUID()
  lesseeId!: string;

  @ApiProperty()
  @IsUUID()
  unitId!: string;

  @ApiProperty({ example: '2026-04-01' })
  @IsString()
  startDate!: string;

  @ApiPropertyOptional({ example: '2027-03-31' })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({ example: 50000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  securityDeposit?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  escalationPct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateWorkspaceLeaseDto extends DraftWorkspaceLeaseDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  activateImmediately?: boolean;
}

export class UpdateWorkspaceLeaseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endDate?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  rentPerSft?: number;

  @ApiPropertyOptional({ enum: WorkspaceRentBillingMode })
  @IsOptional()
  @IsEnum(WorkspaceRentBillingMode)
  rentBillingMode?: WorkspaceRentBillingMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  rentMonthlyLumpsum?: number;

  @ApiPropertyOptional({ enum: WorkspaceMaintenanceMode })
  @IsOptional()
  @IsEnum(WorkspaceMaintenanceMode)
  maintenanceMode?: WorkspaceMaintenanceMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maintenancePerSft?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maintenanceLumpsum?: number;

  @ApiPropertyOptional({ enum: WorkspacePowerBillingMode })
  @IsOptional()
  @IsEnum(WorkspacePowerBillingMode)
  powerBillingMode?: WorkspacePowerBillingMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  powerUnitRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  powerMonthlyFlat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  securityDeposit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  escalationPct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  termsHtml?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  signedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UploadLeaseDocumentDto {
  @ApiPropertyOptional({ enum: WorkspaceLeaseDocType, default: 'AGREEMENT' })
  @IsOptional()
  @IsEnum(WorkspaceLeaseDocType)
  docType?: WorkspaceLeaseDocType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class PowerReadingDto {
  @ApiProperty()
  @IsUUID()
  leaseId!: string;

  @ApiPropertyOptional({ example: 450, description: 'Units consumed (kWh) — or use opening/closing' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  units?: number;

  @ApiPropertyOptional({ example: 1200.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  openingReading?: number;

  @ApiPropertyOptional({ example: 1450.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  closingReading?: number;
}

export class GenerateMonthlyInvoicesDto {
  @ApiProperty({ example: '2026-04' })
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  billingMonth!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  issueImmediately?: boolean;

  @ApiPropertyOptional({ type: [PowerReadingDto] })
  @IsOptional()
  powerReadings?: PowerReadingDto[];

  @ApiPropertyOptional()
  @IsOptional()
  leaseIds?: string[];
}

export class GeneratePowerInvoicesDto {
  @ApiProperty({ example: '2026-04' })
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  billingMonth!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  issueImmediately?: boolean;

  @ApiPropertyOptional({ type: [PowerReadingDto] })
  @IsOptional()
  powerReadings?: PowerReadingDto[];

  @ApiPropertyOptional()
  @IsOptional()
  leaseIds?: string[];
}

export class AddPowerReadingDto {
  @ApiProperty({ example: 1200 })
  @IsNumber()
  @Min(0)
  openingReading!: number;

  @ApiProperty({ example: 1450.5 })
  @IsNumber()
  @Min(0)
  closingReading!: number;
}

export class CreateManualInvoiceDto {
  @ApiProperty()
  @IsUUID()
  leaseId!: string;

  @ApiProperty({ example: '2026-07', description: 'Month the pending due belongs to' })
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  billingMonth!: string;

  @ApiProperty({ example: 'Pending rent — July 2026 (opening balance)' })
  @IsString()
  description!: string;

  @ApiProperty({ description: 'Taxable amount before GST' })
  @IsNumber()
  @Min(0.01)
  taxableAmount!: number;

  @ApiPropertyOptional({ default: 18 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gstPercent?: number;

  @ApiPropertyOptional({ description: 'ISO date; past dates show as overdue after issue' })
  @IsOptional()
  @IsString()
  dueDate?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  issueImmediately?: boolean;
}

export class RecordWorkspacePaymentDto {
  @ApiProperty({ example: 50000 })
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @ApiProperty({ enum: WorkspacePaymentMethod })
  @IsEnum(WorkspacePaymentMethod)
  method!: WorkspacePaymentMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paidAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateWorkspaceInvoiceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lesseeMobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lesseeAddress?: string;
}

export class RegenerateWorkspaceInvoiceDto {
  @ApiPropertyOptional({ description: 'Meter units for POWER invoice regenerate' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  powerUnits?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  openingReading?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  closingReading?: number;
}

export class InviteWorkspaceAccountantDto {
  @ApiProperty()
  @IsString()
  email!: string;

  @ApiProperty()
  @IsString()
  mobile!: string;

  @ApiProperty()
  @IsString()
  password!: string;

  @ApiPropertyOptional({ description: 'Defaults to last 4 digits of mobile' })
  @IsOptional()
  @IsString()
  mpin?: string;

  @ApiProperty()
  @IsString()
  firstName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;
}

export class InviteWorkspaceStaffDto {
  @ApiProperty({ example: 'TENANT_ADMIN' })
  @IsString()
  roleCode!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  mobile!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty()
  @IsString()
  @Matches(/^\d{4,6}$/)
  mpin!: string;

  @ApiProperty()
  @IsString()
  firstName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;
}

export class SendWorkspaceInvoiceWhatsAppDto {
  @ApiPropertyOptional({ description: 'Override lessee mobile' })
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiPropertyOptional({
    enum: ['template', 'message', 'pdf', 'both'],
    description: 'template = Meta template; message = free text; pdf = invoice link; both = template + link',
  })
  @IsOptional()
  @IsString()
  mode?: 'template' | 'message' | 'pdf' | 'both';

  @ApiPropertyOptional({ description: 'Custom message (message/both modes)' })
  @IsOptional()
  @IsString()
  message?: string;
}

export class SendWorkspaceInvoiceEmailDto {
  @ApiPropertyOptional({ description: 'Override tenant email' })
  @IsOptional()
  @IsString()
  email?: string;
}

export class SendWorkspaceTestEmailDto {
  @ApiPropertyOptional({ description: 'Defaults to property billing email' })
  @IsOptional()
  @IsString()
  to?: string;
}

export class WorkspaceExpenseDto {
  @ApiProperty({ enum: WorkspaceExpenseCategory })
  @IsEnum(WorkspaceExpenseCategory)
  category!: WorkspaceExpenseCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  buildingId?: string;

  @ApiProperty()
  @IsString()
  description!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendorName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendorGstin?: string;

  @ApiProperty({ description: 'Amount before GST' })
  @IsNumber()
  @Min(0)
  taxableAmount!: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cgstAmount?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  sgstAmount?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  igstAmount?: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  total!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiProperty({ description: 'YYYY-MM-DD' })
  @IsString()
  expenseDate!: string;

  @ApiPropertyOptional({ description: 'YYYY-MM' })
  @IsOptional()
  @IsString()
  billingMonth?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateWorkspaceExpenseDto extends PartialType(WorkspaceExpenseDto) {}

export class UpdateWorkspaceTeamUserDto {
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
  @IsString()
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(4)
  mpin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @ApiPropertyOptional({ description: 'Replace primary workspace role' })
  @IsOptional()
  @IsString()
  roleCode?: string;
}

export class WorkspaceLandlordDto {
  @ApiProperty()
  @IsString()
  companyName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyRent?: number;

  @ApiPropertyOptional({ default: 18 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gstPercent?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  issuesGstInvoice?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Building IDs to link' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  buildingIds?: string[];
}

export class UpdateWorkspaceLandlordDto extends PartialType(WorkspaceLandlordDto) {}
