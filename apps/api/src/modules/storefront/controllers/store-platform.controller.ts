import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
  MinLength,
} from 'class-validator';
import { Request } from 'express';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import {
  PlatformStoreDomainDto,
  ProvisionStoreAdminDto,
  StorePlatformService,
} from '../services/store-platform.service';
import { StoreUploadService } from '../services/store-upload.service';

class PlatformStoreDomainBody implements PlatformStoreDomainDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  storeName?: string;

  @ApiPropertyOptional({ example: 'drytuch' })
  @IsOptional()
  @Matches(/^[a-z0-9-]+$/)
  storeSlug?: string;

  @ApiPropertyOptional({ example: 'shop.drytuch.com' })
  @IsOptional()
  @IsString()
  customDomain?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  faviconUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  primaryColor?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  secondaryColor?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isLive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supportEmail?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supportPhone?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  freeShippingMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingFee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaTitle?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaDescription?: string | null;

  @ApiPropertyOptional({ enum: ['PHYSICAL', 'ECOMMERCE', 'HYBRID'] })
  @IsOptional()
  @IsString()
  salesChannel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ecommerceWarehouseId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  brandName?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  googleShoppingEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  googleMerchantId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  googleSiteVerification?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  googleAnalyticsId?: string | null;

  @ApiPropertyOptional({
    description: 'Google OAuth Web Client ID for customer Gmail login',
  })
  @IsOptional()
  @IsString()
  googleClientId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  digitalMarketingEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  metaCatalogEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaPixelId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  metaCatalogId?: string | null;

  @ApiPropertyOptional({ description: 'Meta Marketing / Catalog access token' })
  @IsOptional()
  @IsString()
  metaAccessToken?: string | null;

  @ApiPropertyOptional({ description: 'Google Content API / Merchant API key' })
  @IsOptional()
  @IsString()
  googleContentApiKey?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  codEnabled?: boolean;
}

class ProvisionStoreAdminBody implements ProvisionStoreAdminDto {
  @ApiProperty({ example: '9000012345' })
  @Matches(/^[6-9]\d{9}$/)
  adminMobile!: string;

  @ApiProperty({ example: '2468' })
  @Matches(/^\d{4,6}$/)
  adminMpin!: string;

  @ApiPropertyOptional({ example: 'admin@shop.com' })
  @IsOptional()
  @IsEmail()
  adminEmail?: string;

  @ApiPropertyOptional({ example: 'Store@2468', minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  adminPassword?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminFirstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  adminLastName?: string;
}

@ApiTags('Platform — Ecommerce stores')
@ApiBearerAuth()
@Controller('api/platform/stores')
export class StorePlatformController {
  constructor(
    private readonly platform: StorePlatformService,
    private readonly uploads: StoreUploadService,
  ) {}

  @Get()
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List all ecommerce storefronts (SuperAdmin)' })
  list() {
    return this.platform.listStores();
  }

  @Get(':tenantId')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'Get store domain/branding for a tenant' })
  get(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    return this.platform.getStore(tenantId);
  }

  @Get(':tenantId/admin')
  @RequirePermissions('tenant.read')
  @ApiOperation({ summary: 'List tenant admin login status (no secrets)' })
  adminStatus(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    return this.platform.getAdminStatus(tenantId);
  }

  @Post(':tenantId/provision-admin')
  @RequirePermissions('tenant.update')
  @ApiOperation({
    summary: 'Create/reset tenant admin (mobile+MPIN and email+password)',
  })
  provisionAdmin(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: ProvisionStoreAdminBody,
  ) {
    return this.platform.provisionStoreAdmin(tenantId, dto);
  }

  @Put(':tenantId')
  @RequirePermissions('tenant.update')
  @ApiOperation({
    summary: 'Update tenant storefront: domain, Google Shopping, SEO, ecommerce warehouse',
  })
  update(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: PlatformStoreDomainBody,
  ) {
    return this.platform.updateStoreDomain(tenantId, dto);
  }

  @Post(':tenantId/uploads')
  @RequirePermissions('tenant.update')
  @UseInterceptors(
    FilesInterceptor('files', 8, { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
    },
  })
  @ApiOperation({ summary: 'Upload logo/images for a tenant store (SuperAdmin)' })
  upload(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req: Request,
  ) {
    const proto =
      (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() ||
      req.protocol;
    const host = req.get('host') || 'localhost:3000';
    const base =
      process.env.PUBLIC_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      `${proto}://${host}`;
    return this.uploads.saveImages(files, base, tenantId);
  }
}
