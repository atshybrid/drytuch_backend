import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Email + password login (web / admin) */
export class LoginDto {
  @ApiProperty({ example: 'admin@gumasta.com', description: 'Email login' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'SuperAdmin@123', minLength: 8 })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  password!: string;
}

/** Mobile + MPIN login (React Native / field staff) */
export class MobileLoginDto {
  @ApiProperty({ example: '8282868389', description: '10-digit Indian mobile number' })
  @Matches(/^[6-9]\d{9}$/, { message: 'Mobile must be a valid 10-digit Indian number' })
  mobile!: string;

  @ApiProperty({ example: '1947', description: '4–6 digit MPIN' })
  @Matches(/^\d{4,6}$/, { message: 'MPIN must be 4 to 6 digits' })
  mpin!: string;

  @ApiPropertyOptional({
    example: 'MANUFACTURING',
    description:
      'Required when the same mobile exists in multiple industries. Use tenant industry code.',
  })
  @IsOptional()
  @IsString()
  industryCode?: string;

  @ApiPropertyOptional({ description: 'Disambiguate when multiple tenants share an industry' })
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}

export class RegisterUserDto {
  @ApiProperty({ example: 'staff@gumasta.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Staff@12345', minLength: 8, description: 'Web/email login password' })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ example: 'Ravi' })
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty({ example: 'Kumar' })
  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @ApiProperty({ example: '9876501234', description: 'Required for mobile + MPIN login' })
  @Matches(/^[6-9]\d{9}$/, { message: 'Mobile must be a valid 10-digit Indian number' })
  mobile!: string;

  @ApiProperty({ example: '1234', description: '4–6 digit MPIN for mobile app login' })
  @Matches(/^\d{4,6}$/, { message: 'MPIN must be 4 to 6 digits' })
  mpin!: string;

  @ApiPropertyOptional({ description: 'Platform staff: omit. Tenant staff: tenant UUID' })
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @ApiPropertyOptional({ description: 'Role UUID from GET /rbac/roles' })
  @IsOptional()
  @IsUUID()
  roleId?: string;

  @ApiPropertyOptional({ description: 'Tenant staff branch scope' })
  @IsOptional()
  @IsUUID()
  businessUnitId?: string;

  @ApiPropertyOptional({ description: 'Tenant staff branch scope' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class CheckMobileDto {
  @ApiProperty({ example: '9876543299' })
  @Matches(/^[6-9]\d{9}$/, { message: 'Mobile must be a valid 10-digit Indian number' })
  mobile!: string;

  @ApiPropertyOptional({ example: 'MANUFACTURING' })
  @IsOptional()
  @IsString()
  industryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

export class RequestMobileOtpDto {
  @ApiProperty({ example: '9502337775' })
  @Matches(/^[6-9]\d{9}$/, { message: 'Mobile must be a valid 10-digit Indian number' })
  mobile!: string;
}

export class VerifyMobileOtpDto {
  @ApiProperty({ example: '9502337775' })
  @Matches(/^[6-9]\d{9}$/)
  mobile!: string;

  @ApiProperty({ example: '4829' })
  @Matches(/^\d{4}$/)
  otp!: string;
}

export class OtpMpinDto extends VerifyMobileOtpDto {
  @ApiProperty({ example: '8899' })
  @Matches(/^\d{4,6}$/)
  mpin!: string;
}

/** Re-verify MPIN for a sensitive in-app action (session already valid). */
export class VerifyMpinDto {
  @ApiProperty({ example: '3299' })
  @Matches(/^\d{4,6}$/, { message: 'MPIN must be 4 to 6 digits' })
  mpin!: string;
}

/** Set or reset MPIN for logged-in user */
export class SetMpinDto {
  @ApiProperty({ example: '1234' })
  @Matches(/^\d{4,6}$/, { message: 'MPIN must be 4 to 6 digits' })
  mpin!: string;

  @ApiPropertyOptional({ description: 'Required when changing existing MPIN' })
  @ValidateIf((o) => o.currentMpin !== undefined)
  @Matches(/^\d{4,6}$/)
  currentMpin?: string;
}

/** Mobile app language preference */
export class UpdateMobilePreferencesDto {
  @ApiProperty({ example: 'te', enum: ['te', 'hi', 'en'] })
  @Matches(/^(te|hi|en)$/, { message: 'preferredLanguage must be te, hi, or en' })
  preferredLanguage!: 'te' | 'hi' | 'en';
}
