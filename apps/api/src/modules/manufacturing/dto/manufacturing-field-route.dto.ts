import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class FieldRouteStopDto {
  @IsUUID()
  workSiteId!: string;

  @IsInt()
  @Min(0)
  sortOrder!: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;
}

export class CreateFieldRouteDto {
  @IsString()
  @MaxLength(30)
  code!: string;

  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldRouteStopDto)
  stops!: FieldRouteStopDto[];
}

export class UpdateFieldRouteDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldRouteStopDto)
  stops?: FieldRouteStopDto[];
}

export class AssignFieldRouteDto {
  @IsUUID()
  employeeId!: string;

  @IsOptional()
  @IsDateString()
  activeFrom?: string;

  @IsOptional()
  @IsDateString()
  activeTo?: string;

  /** Comma days: MON,TUE,WED — empty = every day */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  scheduleDays?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}
