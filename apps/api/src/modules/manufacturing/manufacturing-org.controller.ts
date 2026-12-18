import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { lookupIndianPincode } from '../../common/india/pincode-lookup.util';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  RequireAnyPermissions,
  RequirePermissions,
} from '../../common/decorators/auth.decorator';
import { GetTenantContext } from '../../common/decorators/tenant-context.decorator';
import { GetUser } from '../../common/decorators/user.decorator';
import { AuthenticatedUser, TenantContext } from '@gumasta/types';
import { ManufacturingOrgService } from './manufacturing-org.service';
import { ManufacturingOrgFinanceService } from './manufacturing-org-finance.service';
import { ManufacturingInterCompanyService } from './manufacturing-inter-company.service';
import { ManufacturingOrgProvisionService } from './manufacturing-org-provision.service';
import { ManufacturingPartnerService } from './manufacturing-partner.service';
import { resolveLegalEntityScope } from './manufacturing-org-scope.util';
import {
  CreateBusinessUnitDto,
  CreateLegalEntityDto,
  PaginationQueryDto,
  UpdateLegalEntityDto,
} from '../tenant/dto/tenant.dto';
import {
  CreateTenantBrandDto,
  UpdateMfgOrgBranchDto,
  UpdateTenantBrandDto,
} from './dto/manufacturing.dto';

@ApiTags('Manufacturing — Organisation')
@ApiBearerAuth()
@Controller('manufacturing/org')
export class ManufacturingOrgController {
  constructor(
    private readonly org: ManufacturingOrgService,
    private readonly orgFinance: ManufacturingOrgFinanceService,
    private readonly interCompany: ManufacturingInterCompanyService,
    private readonly orgProvision: ManufacturingOrgProvisionService,
    private readonly partners: ManufacturingPartnerService,
  ) {}

  @Get('pincode/:pin')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read')
  @ApiOperation({ summary: 'India Post pincode lookup (city, district, state)' })
  lookupPincode(@Param('pin') pin: string) {
    return lookupIndianPincode(pin);
  }

  @Get('legal-entities')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read', 'manufacture.warehouse.read')
  @ApiOperation({ summary: 'List legal entities (state GST companies)' })
  listLegalEntities(@GetTenantContext() ctx: TenantContext) {
    return this.org.listLegalEntities(ctx.tenantId);
  }

  @Get('internal-sales/customers')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.sales.create', 'manufacture.sales.read')
  @ApiOperation({
    summary: 'Child GST companies as B2B customers (auto-created) — for internal group sales invoices',
  })
  async listInternalSalesCustomers(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
  ) {
    await this.orgProvision.ensureAllChildInternalCustomers(ctx.tenantId, user.id);
    return this.partners.listPartners(ctx.tenantId, {
      group: 'customers',
      groupInternal: true,
      activeOnly: true,
    });
  }

  @Post('legal-entities')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Create legal entity' })
  createLegalEntity(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateLegalEntityDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.org.createLegalEntity(ctx.tenantId, dto, user.id);
  }

  @Post('legal-entities/:id/complete-child-setup')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({
    summary: 'Retry child trading provision (brand, depot, B2B customer) after a partial save',
  })
  completeChildSetup(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.org.completeChildLegalEntitySetup(ctx.tenantId, id, user.id);
  }

  @Put('legal-entities/:id')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Update legal entity' })
  updateLegalEntity(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLegalEntityDto,
  ) {
    return this.org.updateLegalEntity(ctx.tenantId, id, dto);
  }

  @Delete('legal-entities/:id')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Remove GST company (no sales bills)' })
  deleteLegalEntity(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.org.deleteLegalEntity(ctx.tenantId, id);
  }

  @Get('business-units')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read')
  @ApiOperation({ summary: 'List business units (operating companies)' })
  listBusinessUnits(
    @GetTenantContext() ctx: TenantContext,
    @Query() query: PaginationQueryDto,
  ) {
    return this.org.listBusinessUnits(ctx.tenantId, query);
  }

  @Post('business-units')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Create business unit' })
  createBusinessUnit(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateBusinessUnitDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.org.createBusinessUnit(ctx.tenantId, dto, user.id);
  }

  @Put('business-units/:id')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Update business unit' })
  updateBusinessUnit(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBusinessUnitDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.org.updateBusinessUnit(ctx.tenantId, id, dto, user.id);
  }

  @Get('branches')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read', 'manufacture.warehouse.read')
  @ApiOperation({ summary: 'List identity branches with legal entity mapping' })
  listBranches(@GetTenantContext() ctx: TenantContext) {
    return this.org.listOrgBranches(ctx.tenantId);
  }

  @Put('branches/:id')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Map branch to legal entity / business unit' })
  updateBranch(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMfgOrgBranchDto,
    @GetUser() user: AuthenticatedUser,
  ) {
    return this.org.updateOrgBranch(ctx.tenantId, id, dto, user.id);
  }

  @Get('brands')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read', 'manufacture.warehouse.read')
  @ApiOperation({ summary: 'List brands per legal entity' })
  listBrands(
    @GetTenantContext() ctx: TenantContext,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    return this.org.listBrands(ctx.tenantId, legalEntityId);
  }

  @Post('brands')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Create brand under legal entity' })
  createBrand(
    @GetTenantContext() ctx: TenantContext,
    @Body() dto: CreateTenantBrandDto,
  ) {
    return this.org.createBrand(ctx.tenantId, dto);
  }

  @Put('brands/:id')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Update brand' })
  updateBrand(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTenantBrandDto,
  ) {
    return this.org.updateBrand(ctx.tenantId, id, dto);
  }

  @Delete('brands/:id')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Remove brand (soft delete when no products linked)' })
  deleteBrand(@GetTenantContext() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.org.deleteBrand(ctx.tenantId, id);
  }

  @Get('unit-finance')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read', 'manufacture.ledger')
  @ApiOperation({ summary: 'Per legal-entity finance, stock, transfers summary' })
  unitFinanceSummary(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('legalEntityId') legalEntityId?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.orgFinance.listUnitFinanceSummary(ctx.tenantId, scoped);
  }

  @Get('testing-guide')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.read')
  @ApiOperation({ summary: 'Step-by-step guide for 3-unit demo testing' })
  testingGuide() {
    return { guide: this.orgFinance.testingGuide() };
  }

  @Post('seed-demo-group')
  @RequirePermissions('manufacture.manage')
  @ApiOperation({ summary: 'Seed 3 demo legal entities + branches + warehouses for testing' })
  seedDemoGroup(@GetTenantContext() ctx: TenantContext, @GetUser() user: AuthenticatedUser) {
    return this.orgFinance.seedDemoGroup(ctx.tenantId, user.id);
  }

  @Get('inter-company/purchase-orders')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.po', 'manufacture.ledger', 'manufacture.read')
  @ApiOperation({ summary: 'List inter-company POs (child buys from manufacturing entity)' })
  listInterCompanyPurchaseOrders(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Query('role') role?: 'buyer' | 'seller' | 'all',
    @Query('legalEntityId') legalEntityId?: string,
    @Query('status') status?: string,
  ) {
    const scoped = resolveLegalEntityScope(user, legalEntityId);
    return this.interCompany.listPurchaseOrders(ctx.tenantId, {
      role: role ?? 'all',
      legalEntityId: scoped,
      status,
    });
  }

  @Get('inter-company/purchase-orders/:id')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.po', 'manufacture.ledger', 'manufacture.read')
  @ApiOperation({ summary: 'Get one inter-company PO (for plant desk prefill)' })
  getInterCompanyPurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.interCompany.getPurchaseOrder(ctx.tenantId, id);
  }

  @Post('inter-company/purchase-orders')
  @RequireAnyPermissions(
    'manufacture.manage',
    'manufacture.po',
    'manufacture.branch.manage',
    'manufacture.warehouse.transfer',
  )
  @ApiOperation({ summary: 'Child company raises PO to primary manufacturing entity' })
  createInterCompanyPurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Body()
    body: {
      buyerLegalEntityId: string;
      deliverWarehouseId: string;
      lines: Array<{ variantId: string; productName: string; quantity: number; rate?: number }>;
      notes?: string;
      autoApprove?: boolean;
    },
  ) {
    return this.interCompany.createPurchaseOrder(ctx.tenantId, body, user.id);
  }

  @Post('inter-company/purchase-orders/:id/fulfill')
  @RequireAnyPermissions('manufacture.manage', 'manufacture.warehouse.transfer')
  @ApiOperation({ summary: 'Manufacturing plant dispatches FG against inter-company PO' })
  fulfillInterCompanyPurchaseOrder(
    @GetTenantContext() ctx: TenantContext,
    @GetUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body?: { fromWarehouseId?: string; lineQty?: Array<{ lineId: string; quantity: number }> },
  ) {
    return this.interCompany.fulfillPurchaseOrder(ctx.tenantId, id, user.id, body);
  }
}
