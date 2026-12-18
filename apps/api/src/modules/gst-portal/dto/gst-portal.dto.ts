import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

export class GstPortalOtpRequestDto {
  @ApiProperty({ description: 'GST portal username (primary signatory login)' })
  @IsString()
  @IsNotEmpty()
  username!: string;
}

export class GstPortalOtpVerifyDto {
  @ApiProperty({ description: '6-digit OTP sent to registered mobile/email' })
  @IsString()
  @Matches(/^\d{4,8}$/, { message: 'OTP must be 4–8 digits' })
  otp!: string;
}

export class GstPortalGstr1SaveDto {
  @ApiPropertyOptional({ example: '2026-04' })
  @IsOptional()
  @IsString()
  retPeriod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to?: string;
}
