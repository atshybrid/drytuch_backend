import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class UpdateEwayBillSettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  sandbox?: boolean;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  password?: string;
}

export class TestEwayBillAuthDto {
  @IsOptional()
  @IsString()
  gstStateCode?: string;

  @IsOptional()
  @IsString()
  gstin?: string;
}

export class GenerateSupplyBillEwayDto {
  @IsOptional()
  @IsString()
  vehicleNo?: string;

  @IsOptional()
  @IsBoolean()
  allowMockOnFailure?: boolean;
}

export class SandboxGenerateEwayBillDto {
  @IsOptional()
  @IsString()
  gstStateCode?: string;

  @IsOptional()
  @IsString()
  vehicleNo?: string;

  @IsOptional()
  @IsString()
  docNo?: string;

  @IsOptional()
  @IsBoolean()
  isInterState?: boolean;

  @IsOptional()
  @IsBoolean()
  allowMockOnFailure?: boolean;
}
