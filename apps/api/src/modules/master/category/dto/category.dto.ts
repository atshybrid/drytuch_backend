import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class CreateCategoryDto {
  @ApiPropertyOptional({ description: 'Industry id (platform admin). Tenant users: auto from tenant.' })
  @IsOptional()
  @IsUUID()
  industryId?: string;

  @ApiPropertyOptional({ description: 'Parent category ID for subcategories' })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiProperty({ example: 'SEEDS' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Seeds' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CategoryQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by industry. Tenant users: auto-applied from login industry.',
    enum: ['DISTRIBUTOR', 'TRADER', 'AGRICULTURAL_INPUTS', 'HARDWARE_SANITARY', 'ECOMMERCE'],
    example: 'DISTRIBUTOR',
  })
  @IsOptional()
  @IsString()
  industryCode?: string;

  @ApiPropertyOptional({ description: 'Use "root" for top-level categories only' })
  @IsOptional()
  @IsString()
  parentId?: string;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
