import { IsString, IsNotEmpty, IsOptional, IsUUID, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRouteDto {
  @ApiProperty({ example: 'RJP-ROUTE-A' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Rajampet Route A' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsUUID()
  stateId!: string;

  @ApiProperty()
  @IsUUID()
  districtId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  mandalId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedSalesmanId?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateRouteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedSalesmanId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class RouteQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  districtId?: string;
}
