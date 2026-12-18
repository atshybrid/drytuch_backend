import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEmail,
  IsUUID,
  IsEnum,
  IsBoolean,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EntityStatus } from '@gumasta/database';

/** Treat blank / literal "null" from clients as omitted (optional fields). */
const optionalString = ({ value }: { value: unknown }) => {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '' || trimmed.toLowerCase() === 'null') return undefined;
  }
  return value;
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export class CreateTenantDto {
  @ApiProperty()
  @IsUUID()
  industryId!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  businessName!: string;

  @ApiProperty({
    example: false,
    description:
      'true = GST registered (gstin mandatory). false = small/unregistered business (no GSTIN).',
  })
  @IsBoolean()
  hasGst!: boolean;

  @ApiPropertyOptional({
    description: 'Required when hasGst is true.',
    example: '37AABCR1234A1Z5',
  })
  @ValidateIf((dto: CreateTenantDto) => dto.hasGst === true)
  @IsNotEmpty({ message: 'GSTIN is required when hasGst is true' })
  @Matches(GSTIN_REGEX, { message: 'Invalid GSTIN format' })
  gstin?: string;

  @ApiPropertyOptional({
    description: 'Optional. Omit if PAN is not available.',
    example: 'AABCR1234A',
  })
  @IsOptional()
  @Transform(optionalString)
  @ValidateIf((_, value) => value !== undefined)
  @Matches(PAN_REGEX, { message: 'Invalid PAN format' })
  pan?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  mobile!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;
}

export class UpdateTenantDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  industryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  businessName?: string;

  @ApiPropertyOptional({
    description: 'Update GST registration flag. When false, gstin is cleared.',
  })
  @IsOptional()
  @IsBoolean()
  hasGst?: boolean;

  @ApiPropertyOptional({ description: 'Required when hasGst is true.' })
  @ValidateIf((dto: UpdateTenantDto) => dto.hasGst === true)
  @IsNotEmpty({ message: 'GSTIN is required when hasGst is true' })
  @Matches(GSTIN_REGEX, { message: 'Invalid GSTIN format' })
  gstin?: string;

  @ApiPropertyOptional({ description: 'Optional. Omit if PAN is not available.' })
  @IsOptional()
  @Transform(optionalString)
  @ValidateIf((_, value) => value !== undefined)
  @Matches(PAN_REGEX, { message: 'Invalid PAN format' })
  pan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ enum: EntityStatus })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class CreateBusinessUnitDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  code!: string;
}

export class CreateLegalEntityDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  legalName!: string;

  @ApiPropertyOptional({
    default: true,
    description: 'true = GST registered (gstin required). false = unregistered small business.',
  })
  @IsOptional()
  @IsBoolean()
  isGstRegistered?: boolean;

  @ApiPropertyOptional({ example: '37AABCR1234A1Z5' })
  @ValidateIf((dto: CreateLegalEntityDto) => dto.isGstRegistered !== false)
  @IsNotEmpty({ message: 'GSTIN is required for GST registered entities' })
  @Transform(optionalString)
  @Matches(GSTIN_REGEX, { message: 'Invalid GSTIN format' })
  gstin?: string;

  @ApiPropertyOptional({ example: 'AABCR1234A' })
  @IsOptional()
  @Transform(optionalString)
  @ValidateIf((_, value) => value !== undefined)
  @Matches(PAN_REGEX, { message: 'Invalid PAN format' })
  pan?: string;

  @ApiPropertyOptional({ description: '2-digit state code from GSTIN' })
  @IsOptional()
  @IsString()
  stateCode?: string;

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
  district?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class UpdateLegalEntityDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isGstRegistered?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((dto: UpdateLegalEntityDto) => dto.isGstRegistered === true)
  @IsNotEmpty({ message: 'GSTIN is required when GST registered' })
  @Transform(optionalString)
  @ValidateIf((_, value) => value !== undefined)
  @Matches(GSTIN_REGEX, { message: 'Invalid GSTIN format' })
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(optionalString)
  @ValidateIf((_, value) => value !== undefined)
  @Matches(PAN_REGEX, { message: 'Invalid PAN format' })
  pan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stateCode?: string;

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
  district?: string;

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
  @IsBoolean()
  isPrimary?: boolean;

  @ApiPropertyOptional({ enum: EntityStatus })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class CreateBranchDto {
  @ApiProperty()
  @IsUUID()
  businessUnitId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  code!: string;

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
}

export class CreateWarehouseDto {
  @ApiProperty()
  @IsUUID()
  businessUnitId!: string;

  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;
}

export class PaginationQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}
