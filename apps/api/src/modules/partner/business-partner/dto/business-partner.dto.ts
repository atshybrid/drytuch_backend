import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsEnum,
  IsUUID,
  IsArray,
  ValidateNested,
  IsNumber,
  Min,
  IsEmail,
  Matches,
  IsInt,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  RegistrationType,
  BusinessType,
  PartnerRole,
  AddressType,
  CustomerClass,
  CustomerStatus,
} from '@gumasta/database';

export class PartnerAddressDto {
  @ApiProperty({ enum: AddressType })
  @IsEnum(AddressType)
  addressType!: AddressType;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  addressLine1!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressLine2?: string;

  @ApiPropertyOptional({ default: 'India' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  district?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mandal?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  village?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class PartnerContactDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class PartnerTerritoryDto {
  @ApiProperty()
  @IsUUID()
  stateId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  districtId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  mandalId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  routeId?: string;
}

export class BoutiqueMeasurementsDto {
  @ApiPropertyOptional({ example: 38, description: 'Chest in inches' })
  @IsOptional()
  @IsNumber()
  chest?: number;

  @ApiPropertyOptional({ example: 32 })
  @IsOptional()
  @IsNumber()
  waist?: number;

  @ApiPropertyOptional({ example: 36 })
  @IsOptional()
  @IsNumber()
  hip?: number;

  @ApiPropertyOptional({ example: 16 })
  @IsOptional()
  @IsNumber()
  shoulder?: number;

  @ApiPropertyOptional({ example: 14 })
  @IsOptional()
  @IsNumber()
  neck?: number;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @IsNumber()
  sleeve?: number;
}

export class PartnerCustomProfileDto {
  @ApiPropertyOptional({
    type: BoutiqueMeasurementsDto,
    description: 'Boutique customer body measurements (stored on customer, not item)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => BoutiqueMeasurementsDto)
  measurements?: BoutiqueMeasurementsDto;
}

export class CreateBusinessPartnerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ example: 'Sri Lakshmi Agencies' })
  @IsString()
  @IsNotEmpty()
  legalName!: string;

  @ApiProperty({ example: 'Sri Lakshmi Agencies' })
  @IsString()
  @IsNotEmpty()
  displayName!: string;

  @ApiProperty({ example: '9876543210' })
  @IsString()
  @IsNotEmpty()
  mobile!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  alternateMobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/)
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/)
  pan?: string;

  @ApiPropertyOptional({ enum: RegistrationType })
  @IsOptional()
  @IsEnum(RegistrationType)
  registrationType?: RegistrationType;

  @ApiPropertyOptional({ enum: BusinessType })
  @IsOptional()
  @IsEnum(BusinessType)
  businessType?: BusinessType;

  @ApiPropertyOptional({ enum: CustomerClass })
  @IsOptional()
  @IsEnum(CustomerClass)
  customerClass?: CustomerClass;

  @ApiPropertyOptional({ enum: CustomerStatus })
  @IsOptional()
  @IsEnum(CustomerStatus)
  customerStatus?: CustomerStatus;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimit?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiProperty({
    type: [String],
    enum: PartnerRole,
    example: ['VENDOR'],
    description: 'CUSTOMER | VENDOR | CUSTOMER_VENDOR | TRANSPORTER | AGENT | EMPLOYEE',
  })
  @IsArray()
  @IsEnum(PartnerRole, { each: true })
  roles!: PartnerRole[];

  @ApiPropertyOptional({ type: [PartnerAddressDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartnerAddressDto)
  addresses?: PartnerAddressDto[];

  @ApiPropertyOptional({ type: [PartnerContactDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartnerContactDto)
  contacts?: PartnerContactDto[];

  @ApiPropertyOptional({ type: [PartnerTerritoryDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartnerTerritoryDto)
  territories?: PartnerTerritoryDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  tagIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  salesmanUserIds?: string[];

  @ApiPropertyOptional({
    type: PartnerCustomProfileDto,
    description: 'Industry-specific profile (e.g. boutique measurements)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerCustomProfileDto)
  customProfile?: PartnerCustomProfileDto;
}

export class UpdateBusinessPartnerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  alternateMobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional()
  @IsOptional()
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  pan?: string;

  @ApiPropertyOptional({ enum: RegistrationType })
  @IsOptional()
  @IsEnum(RegistrationType)
  registrationType?: RegistrationType;

  @ApiPropertyOptional({ enum: BusinessType })
  @IsOptional()
  @IsEnum(BusinessType)
  businessType?: BusinessType;

  @ApiPropertyOptional({ enum: CustomerClass })
  @IsOptional()
  @IsEnum(CustomerClass)
  customerClass?: CustomerClass;

  @ApiPropertyOptional({ enum: CustomerStatus })
  @IsOptional()
  @IsEnum(CustomerStatus)
  customerStatus?: CustomerStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({
    type: PartnerCustomProfileDto,
    description: 'Industry-specific profile (e.g. boutique measurements)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerCustomProfileDto)
  customProfile?: PartnerCustomProfileDto;
}

export class PartnerSearchQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  limit?: number;

  @ApiPropertyOptional({ description: 'Search display name, legal name, mobile, GSTIN, PAN, code' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: PartnerRole, description: 'Filter by partner role' })
  @IsOptional()
  @IsEnum(PartnerRole)
  role?: PartnerRole;

  @ApiPropertyOptional({
    enum: PartnerRole,
    description: 'Mobile alias for role — e.g. type=CUSTOMER for voice bill customer picker',
  })
  @IsOptional()
  @IsEnum(PartnerRole)
  type?: PartnerRole;

  @ApiPropertyOptional({
    description: 'When true, returns lightweight { id, name, mobile, routeName } rows',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  picker?: boolean;

  @ApiPropertyOptional({
    enum: [
      'customers',
      'vendors',
      'transporters',
      'agents',
      'registered',
      'unregistered',
      'over_credit',
      'inactive',
      'blocked',
    ],
  })
  @IsOptional()
  @IsString()
  filter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  routeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tagId?: string;

  @ApiPropertyOptional({ enum: CustomerStatus })
  @IsOptional()
  @IsEnum(CustomerStatus)
  customerStatus?: CustomerStatus;

  @ApiPropertyOptional({ enum: CustomerClass })
  @IsOptional()
  @IsEnum(CustomerClass)
  customerClass?: CustomerClass;
}

export class AssignRolesDto {
  @ApiProperty({ type: [String], enum: PartnerRole })
  @IsArray()
  @IsEnum(PartnerRole, { each: true })
  roles!: PartnerRole[];
}

export class UpdateCreditDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  creditLimit!: number;
}

export class AssignSalesmanDto {
  @ApiProperty()
  @IsUUID()
  salesmanUserId!: string;
}

export class AssignTagsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  tagIds!: string[];
}
