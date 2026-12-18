import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsUUID,
  IsInt,
  IsEnum,
  IsArray,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IndustryFieldType } from '@gumasta/database';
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

export class CreateCategoryAttributeFieldDto {
  @ApiProperty({ example: 'technicalName' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Technical Name' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ enum: IndustryFieldType, example: 'TEXT' })
  @IsEnum(IndustryFieldType)
  fieldType!: IndustryFieldType;

  @ApiPropertyOptional({
    description: 'SELECT options — e.g. technical name dictionary for billing',
    example: ['Chlorantraniliprole 18.5% SC', 'Imidacloprid 17.8% SL'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateCategoryAttributeFieldDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: IndustryFieldType })
  @IsOptional()
  @IsEnum(IndustryFieldType)
  fieldType?: IndustryFieldType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
