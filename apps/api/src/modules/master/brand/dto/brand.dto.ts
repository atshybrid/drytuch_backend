import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationQueryDto } from '../../../../common/dto/pagination.dto';

export class CreateBrandDto {
  @ApiProperty({ example: 'TATA' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Tata' })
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

  @ApiPropertyOptional({
    description: 'Link brand to this industry on create (platform SuperAdmin)',
  })
  @IsOptional()
  @IsUUID()
  industryId?: string;
}

export class UpdateBrandDto {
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

export class BrandQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter brands linked to an industry',
    example: 'DISTRIBUTOR',
  })
  @IsOptional()
  @IsString()
  industryCode?: string;
}

export class LinkBrandIndustryDto {
  @ApiProperty()
  @IsUUID()
  industryId!: string;
}
