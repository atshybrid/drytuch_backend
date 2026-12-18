import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSacCodeDto {
  @ApiProperty({ example: '999723' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Beauty and physical well-being services' })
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

export class UpdateSacCodeDto {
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
