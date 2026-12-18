import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CafeMenuItemAliasStatus } from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateCafeMenuItemAliasDto {
  @ApiProperty({ example: 'పనీర్ దోస' })
  @IsString()
  @MinLength(1)
  alias!: string;

  @ApiPropertyOptional({ enum: ['en', 'te', 'te-en'] })
  @IsOptional()
  @IsIn(['en', 'te', 'te-en'])
  language?: string;
}

export class UpdateCafeMenuItemAliasDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  alias?: string;

  @ApiPropertyOptional({ enum: ['en', 'te', 'te-en'] })
  @IsOptional()
  @IsIn(['en', 'te', 'te-en'])
  language?: string;

  @ApiPropertyOptional({ enum: CafeMenuItemAliasStatus })
  @IsOptional()
  @IsEnum(CafeMenuItemAliasStatus)
  status?: CafeMenuItemAliasStatus;
}
