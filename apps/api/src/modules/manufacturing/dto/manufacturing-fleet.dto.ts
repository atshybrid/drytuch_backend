import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export enum FleetVehicleTypeDto {
  BIKE = 'BIKE',
  CAR = 'CAR',
  VAN = 'VAN',
  TRUCK = 'TRUCK',
  OTHER = 'OTHER',
}

export enum FleetFuelTypeDto {
  PETROL = 'PETROL',
  DIESEL = 'DIESEL',
  CNG = 'CNG',
  EV = 'EV',
  OTHER = 'OTHER',
}

export enum FleetVehicleStatusDto {
  ACTIVE = 'ACTIVE',
  IN_SERVICE = 'IN_SERVICE',
  RETIRED = 'RETIRED',
}

export enum FleetOdometerReadingTypeDto {
  DAY_START = 'DAY_START',
  DAY_END = 'DAY_END',
  TRIP_START = 'TRIP_START',
  TRIP_END = 'TRIP_END',
  MAINTENANCE = 'MAINTENANCE',
}

export class CreateMfgFleetVehicleDto {
  @IsString()
  @IsNotEmpty()
  registrationNo!: string;

  @IsOptional()
  @IsString()
  nickname?: string;

  @IsOptional()
  @IsEnum(FleetVehicleTypeDto)
  vehicleType?: FleetVehicleTypeDto;

  @IsOptional()
  @IsEnum(FleetFuelTypeDto)
  fuelType?: FleetFuelTypeDto;

  @IsOptional()
  @IsUUID()
  primaryRetailBranchId?: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(5000)
  maxDailyKm?: number;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(200000)
  serviceIntervalKm?: number;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  retailBranchIds?: string[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;
}

export class UpdateMfgFleetVehicleDto {
  @IsOptional()
  @IsString()
  registrationNo?: string;

  @IsOptional()
  @IsString()
  nickname?: string;

  @IsOptional()
  @IsEnum(FleetVehicleTypeDto)
  vehicleType?: FleetVehicleTypeDto;

  @IsOptional()
  @IsEnum(FleetFuelTypeDto)
  fuelType?: FleetFuelTypeDto;

  @IsOptional()
  @IsEnum(FleetVehicleStatusDto)
  status?: FleetVehicleStatusDto;

  @IsOptional()
  @IsUUID()
  primaryRetailBranchId?: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string;

  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(5000)
  maxDailyKm?: number;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(200000)
  serviceIntervalKm?: number;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  retailBranchIds?: string[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string | null;
}

export class SubmitFleetOdometerLogDto {
  @IsUUID()
  vehicleId!: string;

  @IsUUID()
  retailBranchId!: string;

  @IsDateString()
  logDate!: string;

  @IsEnum(FleetOdometerReadingTypeDto)
  readingType!: FleetOdometerReadingTypeDto;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  captureLat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  captureLng?: number;

  @IsOptional()
  @IsDateString()
  captureAt?: string;

  @IsOptional()
  @IsUUID()
  stockTransferId?: string;

  /** ML Kit / on-device OCR text from mobile (used when cloud OCR empty). */
  @IsOptional()
  @IsString()
  clientOcrText?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9_999_999)
  deviceSuggestedKm?: number;

  /** When mobile already ran preview OCR — skip slow server Gemini on save. */
  @IsOptional()
  @IsString()
  skipServerOcr?: string;

  /** If set with scan upload, confirm km in same request (one round-trip). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9_999_999)
  confirmOdometerKm?: number;
}

export class FleetOdometerOcrPreviewDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9_999_999)
  lastKnownKm?: number;
}

export class ConfirmFleetOdometerLogDto {
  @IsInt()
  @Min(0)
  @Max(9_999_999)
  odometerKm!: number;
}

export class ReviewFleetOdometerLogDto {
  @IsString()
  @IsNotEmpty()
  action!: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  reviewNote?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  correctedOdometerKm?: number;
}

export class CreateFleetMaintenanceDto {
  @IsUUID()
  vehicleId!: string;

  @IsDateString()
  serviceDate!: string;

  @IsInt()
  @Min(0)
  odometerKm!: number;

  @IsOptional()
  @IsString()
  vendorName?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amountInr?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  nextDueKm?: number;

  @IsOptional()
  @IsDateString()
  nextDueDate?: string;

  @IsOptional()
  @IsString()
  invoiceDocUrl?: string;
}

export class LinkStockTransferFleetDto {
  @IsUUID()
  fleetVehicleId!: string;
}

export enum FleetVehicleDocumentTypeDto {
  RC = 'RC',
  INSURANCE = 'INSURANCE',
  PUCC = 'PUCC',
  PERMIT = 'PERMIT',
  FITNESS = 'FITNESS',
  OTHER = 'OTHER',
}

export class UpsertFleetVehicleDocumentDto {
  @IsEnum(FleetVehicleDocumentTypeDto)
  docType!: FleetVehicleDocumentTypeDto;

  @IsOptional()
  @IsString()
  documentNo?: string;

  @IsOptional()
  @IsDateString()
  issuedOn?: string;

  @IsOptional()
  @IsDateString()
  expiresOn?: string;

  @IsOptional()
  @IsString()
  fileUrl?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
