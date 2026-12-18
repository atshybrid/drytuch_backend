import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CreateMfgTreasuryBankAccountDto {
  @ApiPropertyOptional({ description: 'GST legal entity that owns this account' })
  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @ApiProperty({ description: 'Short label e.g. HDFC Current' })
  @IsString()
  @MinLength(2)
  label!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  bankName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ifsc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountHolder?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  upiId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Retail branch IDs that may use this account' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  linkedRetailBranchIds?: string[];
}

export class UpdateMfgTreasuryBankAccountDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ifsc?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountHolder?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  upiId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  linkedRetailBranchIds?: string[];
}
