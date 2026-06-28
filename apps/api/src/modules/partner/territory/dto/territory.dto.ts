import { IsString, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateStateDto {
  @ApiProperty({ example: 'AP' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Andhra Pradesh' })
  @IsString()
  @IsNotEmpty()
  name!: string;
}

export class CreateDistrictDto {
  @ApiProperty()
  @IsUUID()
  stateId!: string;

  @ApiProperty({ example: 'KADAPA' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Kadapa' })
  @IsString()
  @IsNotEmpty()
  name!: string;
}

export class CreateMandalDto {
  @ApiProperty()
  @IsUUID()
  districtId!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;
}

export class TerritoryQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  stateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  districtId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}
