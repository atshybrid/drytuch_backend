import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiOkResponse,
  ApiCreatedResponse,
} from '@nestjs/swagger';
import { TenantProductService } from './tenant-product.service';
import {
  CreateTenantProductDto,
  UpdateTenantProductDto,
  ImportTenantProductDto,
  TenantProductVariantDto,
  UpdateTenantProductVariantDto,
  TenantProductSearchQueryDto,
  BillingIndexQueryDto,
  UpdateTenantProductAliasesDto,
} from './dto/tenant-product.dto';
import { RequirePermissions } from '../../../common/decorators/auth.decorator';
import { GetUser } from '../../../common/decorators/user.decorator';
import { GetTenantContext } from '../../../common/decorators/tenant-context.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ApiCommonErrors, ApiTenantAuth } from '../../../common/decorators/swagger.decorator';

@ApiTags('Tenant Catalog')
@ApiTenantAuth()
@ApiCommonErrors()
@Controller('tenant-catalog/items')
export class TenantProductController {
  constructor(private readonly tenantProductService: TenantProductService) {}

  @Post()
  @RequirePermissions('catalog.tenant-product.create')
  @ApiOperation({
    summary: 'Create tenant item',
    description:
      'Manual item create with optional variants. Supports unit barcode, carton barcode, and unitsPerCarton (e.g. 1 carton = 100 PCS). **Permission:** `catalog.tenant-product.create`',
  })
  @ApiCreatedResponse({ description: 'Tenant product with variants' })
  create(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateTenantProductDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantProductService.create(ctx, dto, user.id);
  }

  @Post('import')
  @RequirePermissions('catalog.tenant-product.import')
  @ApiOperation({
    summary: 'Import from global catalog',
    description:
      'Copy approved global product + selected variants into tenant catalog. Barcode and carton fields are copied. **Permission:** `catalog.tenant-product.import`',
  })
  @ApiCreatedResponse({ description: 'Imported tenant product' })
  importFromGlobal(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: ImportTenantProductDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantProductService.importFromGlobal(ctx, dto, user.id);
  }

  @Get('barcode/:barcode')
  @RequirePermissions('catalog.tenant-product.read')
  @ApiOperation({
    summary: 'Barcode lookup',
    description:
      'Scan unit or carton barcode. Returns `scannedAsCarton` and `effectiveQuantityMultiplier` for billing/stock.',
  })
  @ApiParam({ name: 'barcode', example: '8901030865099' })
  @ApiOkResponse({ description: 'Variant + tenant product + scan context' })
  findByBarcode(
    @GetTenantContext() ctx: TenantContext,
    @Param('barcode') barcode: string,
  ) {
    return this.tenantProductService.findByBarcode(ctx, barcode);
  }

  @Get('lookups')
  @RequirePermissions('catalog.tenant-product.read')
  @ApiOperation({
    summary: 'Master dropdowns for item create',
    description:
      'Single call for RN first-time item create: brands, GST rates, base UOMs, and industry category tree. Requires master.*.read permissions (included in TENANT_ADMIN).',
  })
  @ApiOkResponse({
    description: '{ brands, gstRates, uoms, categories }',
  })
  getLookups(@GetUser() user: AuthenticatedUser) {
    return this.tenantProductService.getLookups(user);
  }

  @Get('billing-index')
  @RequirePermissions('catalog.tenant-product.read')
  @ApiOperation({
    summary: 'Lightweight billing catalog for offline mobile sync',
    description:
      'Compressed variant list with barcodes, prices, and aliases. Pass ?since=ISO timestamp for delta sync.',
  })
  @ApiOkResponse({
    description: '{ syncedAt, version, variants[] }',
  })
  getBillingIndex(
    @GetTenantContext() ctx: TenantContext,
    @Query() query: BillingIndexQueryDto,
  ) {
    return this.tenantProductService.getBillingIndex(ctx, query.since);
  }

  @Get()
  @RequirePermissions('catalog.tenant-product.read')
  @ApiOperation({ summary: 'List tenant catalog items' })
  @ApiOkResponse({ description: 'Paginated tenant products with variants' })
  findAll(@GetTenantContext() ctx: TenantContext, @Query() query: TenantProductSearchQueryDto) {
    return this.tenantProductService.findAll(ctx, query);
  }

  @Get(':id')
  @RequirePermissions('catalog.tenant-product.read')
  @ApiOperation({ summary: 'Get tenant item by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  findOne(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.tenantProductService.findOne(ctx, id);
  }

  @Put(':id')
  @RequirePermissions('catalog.tenant-product.update')
  @ApiOperation({ summary: 'Update tenant item (product level only)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  update(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTenantProductDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantProductService.update(ctx, id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('catalog.tenant-product.delete')
  @ApiOperation({ summary: 'Soft-delete tenant item' })
  @ApiParam({ name: 'id', format: 'uuid' })
  remove(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantProductService.remove(ctx, id, user.id);
  }

  @Post(':id/variants')
  @RequirePermissions('catalog.tenant-product.update')
  @ApiOperation({
    summary: 'Add variation',
    description: 'Add pack size with barcode and optional carton packing to existing item.',
  })
  @ApiParam({ name: 'id', description: 'Tenant product ID', format: 'uuid' })
  addVariant(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TenantProductVariantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantProductService.addVariant(ctx, id, dto, user.id);
  }

  @Put(':id/variants/:variantId')
  @RequirePermissions('catalog.tenant-product.update')
  @ApiOperation({
    summary: 'Update variant MRP / selling price',
    description: 'Update MRP, sellingPrice, barcode, or active status for a pack size.',
  })
  @ApiParam({ name: 'id', description: 'Tenant product ID', format: 'uuid' })
  @ApiParam({ name: 'variantId', description: 'Variant ID', format: 'uuid' })
  updateVariant(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: UpdateTenantProductVariantDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantProductService.updateVariant(ctx, id, variantId, dto, user.id);
  }

  @Put(':id/aliases')
  @RequirePermissions('catalog.tenant-product.update')
  @ApiOperation({
    summary: 'Update shop nicknames / voice search aliases',
    description: 'Manage searchAliases used by billing search and AI voice matching.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  updateAliases(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTenantProductAliasesDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.tenantProductService.updateAliases(ctx, id, dto.searchAliases, user.id);
  }
}
