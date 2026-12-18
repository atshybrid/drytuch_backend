import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class SubmitFieldCashHandoverDto {
  @IsDateString()
  businessDate!: string;

  @IsNumber()
  @Min(0.01)
  amountInr!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RejectFieldCashHandoverDto {
  @IsString()
  reason!: string;
}

export class AssignFleetVehicleDto {
  @IsUUID()
  employeeId!: string;

  @IsUUID()
  vehicleId!: string;

  @IsOptional()
  @IsDateString()
  activeFrom?: string;

  @IsOptional()
  @IsDateString()
  activeTo?: string;
}

export class FieldVanLoadLineDto {
  @IsUUID()
  tenantProductVariantId!: string;

  @IsNumber()
  @Min(0.001)
  quantity!: number;
}

export class SubmitFieldVanLoadRequestDto {
  @IsOptional()
  @IsUUID()
  fromWarehouseId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldVanLoadLineDto)
  lines!: FieldVanLoadLineDto[];

  @IsOptional()
  @IsString()
  notes?: string;
}
