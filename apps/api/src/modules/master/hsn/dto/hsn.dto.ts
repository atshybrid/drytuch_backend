import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateHsnCodeDto {
  @ApiProperty({ example: '25010010' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Common salt (including iodised salt)' })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiProperty()
  @IsUUID()
  gstRateId!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateHsnCodeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gstRateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
