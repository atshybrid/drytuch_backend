import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { RequirePermissions } from '../../common/decorators/auth.decorator';
import {
  ProvisionSalonDto,
  SalonPlatformService,
  UpdateSalonPlatformDto,
} from './salon-platform.service';

class ProvisionSalonBody implements ProvisionSalonDto {
  @ApiPropertyOptional({ example: 'glow-spa' })
  @IsOptional()
  @Matches(/^[a-z0-9-]+$/)
  slug?: string;

  @ApiProperty({ example: '9876543210' })
  @IsString()
  @Matches(/^[6-9][0-9]{9}$/)
  adminMobile!: string;

  @ApiProperty({ example: '2468', minLength: 4, maxLength: 6 })
  @IsString()
  @MinLength(4)
  @MaxLength(6)
  adminMpin!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminFirstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminLastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminEmail?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  seedStarterMenu?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  bookingEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customDomain?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;
}

class UpdateSalonPlatformBody implements UpdateSalonPlatformDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  salonName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z0-9-]+$/)
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customDomain?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  bookingEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsappNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  openTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  closeTime?: string;
}

@ApiTags('Platform — Spa & Salon')
@ApiBearerAuth()
@Controller('api/platform/salons')
export class SalonPlatformController {
  constructor(private readonly platform: SalonPlatformService) {}

  @Get()
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List all provisioned salons (SuperAdmin)' })
  list() {
    return this.platform.listSalons();
  }

  @Get(':tenantId')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Get salon provisioning status & stats' })
  get(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    return this.platform.getSalon(tenantId);
  }

  @Post(':tenantId/provision')
  @RequirePermissions('tenant.update')
  @ApiOperation({
    summary: 'Provision salon — admin user, settings, optional starter menu',
  })
  provision(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: ProvisionSalonBody,
  ) {
    return this.platform.provisionSalon(tenantId, dto);
  }

  @Put(':tenantId')
  @RequirePermissions('tenant.update')
  @ApiOperation({ summary: 'Update salon slug, domain, branding, booking' })
  update(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: UpdateSalonPlatformBody,
  ) {
    return this.platform.updateSalon(tenantId, dto);
  }
}
