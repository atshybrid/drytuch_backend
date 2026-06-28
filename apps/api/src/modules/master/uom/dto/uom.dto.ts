import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsEnum,
  IsUUID,
  IsNumber,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UomType } from '@gumasta/database';

export class CreateUomDto {
  @ApiProperty({ example: 'KG' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Kilogram' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'kg' })
  @IsString()
  @IsNotEmpty()
  symbol!: string;

  @ApiProperty({ enum: UomType })
  @IsEnum(UomType)
  type!: UomType;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateUomDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  symbol?: string;

  @ApiPropertyOptional({ enum: UomType })
  @IsOptional()
  @IsEnum(UomType)
  type?: UomType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateUomConversionDto {
  @ApiProperty()
  @IsUUID()
  fromUomId!: string;

  @ApiProperty()
  @IsUUID()
  toUomId!: string;

  @ApiProperty({ example: 1000, description: '1 fromUom = factor × toUom' })
  @IsNumber()
  @Min(0.000001)
  factor!: number;
}
